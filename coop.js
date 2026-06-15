// coop.js - WebRTC PeerJS Cooperative Editor for Scratch Builder

// Advanced WebRTC Coop & Multiplay variables
let peer = null;
let peerConnections = {}; // peerId: DataConnection
let peerCalls = {}; // peerId: MediaConnection
let remoteAudioElements = {}; // peerId: HTMLAudioElement
let discoveryInterval = null;

let coopChannel = null;
let myId = 'user_' + Math.random().toString(36).substr(2, 9);
let myUsername = (window.Auth ? Auth.getCurrentUser() : '') || 'ゲスト';
let myColor = ['#ff4c4c', '#4c97ff', '#0fbd8c', '#ffab19', '#855cd6'][Math.floor(Math.random() * 5)];
let peers = {}; // ID: { name, color, isTalking, lastSeen, isBot }
let remoteCursors = {}; // ID: DOMElement
let remoteSprites = {}; // ID: DOMElement

let micEnabled = false;
let speakerEnabled = false;
let audioContext = null;
let analyser = null;
let microphoneStream = null;
let micCheckInterval = null;
let isTalking = false;

let isApplyingRemoteSync = false;

let lastCursorSendTime = 0;
let lastSpriteSyncTime = 0;
let lastDragSendTime = 0;
let roomName = '';
let hostUserId = '';

// blockTemplates のフラット化初期化
let blockTemplates = [];
if (typeof BLOCK_PALETTE_DEFINITIONS !== 'undefined') {
    BLOCK_PALETTE_DEFINITIONS.forEach(cat => {
        if (cat.blocks) {
            cat.blocks.forEach(b => {
                blockTemplates.push({ ...b, category: cat.cat || cat.category });
            });
        }
    });
}

// 全接続ピアに対してメッセージを送信するヘルパー
function broadcastMessage(msg) {
    for (let peerId in peerConnections) {
        const conn = peerConnections[peerId];
        if (conn && conn.open) {
            conn.send(msg);
        }
    }
}

// Global hooks for external functions
window.broadcastSpriteState = function() {
    if (!coopMode) return;
    const now = Date.now();
    if (now - lastSpriteSyncTime < 50) return;
    lastSpriteSyncTime = now;
    
    const bubble = document.getElementById('stage-speech-bubble');
    const text = (bubble && bubble.style.opacity !== '0') ? bubble.textContent : '';

    broadcastMessage({
        type: 'SPRITE_SYNC',
        senderId: myId,
        senderName: myUsername,
        senderColor: myColor,
        data: {
            x: spriteState.x,
            y: spriteState.y,
            direction: spriteState.direction,
            size: spriteState.size,
            visible: spriteState.visible,
            costume: spriteState.costume,
            rotationStyle: spriteState.rotationStyle,
            effects: spriteState.effects,
            speechBubbleText: text,
            zIndex: spriteState.layerIndex
        }
    });
};

window.throttleDragSend = function(blockId, cmd, x, y) {
    const now = Date.now();
    if (now - lastDragSendTime < 50) return;
    lastDragSendTime = now;
    
    if (coopMode) {
        broadcastMessage({
            type: 'BLOCK_DRAG',
            senderId: myId,
            senderName: myUsername,
            data: { blockId, cmd, x, y }
        });
    }
};

window.broadcastDragEnd = function(blockId) {
    if (coopMode) {
        broadcastMessage({
            type: 'BLOCK_DRAG_END',
            senderId: myId,
            data: { blockId }
        });
    }
};

window.broadcastBlocksSync = function() {
    if (coopMode && !isApplyingRemoteSync) {
        broadcastMessage({
            type: 'BLOCK_SYNC',
            senderId: myId,
            senderName: myUsername,
            data: {
                state: {
                    blocks: blocksWorkspace,
                    comments: commentsWorkspace
                }
            }
        });
    }
};

function handleCoopMessage(msg) {
    if (!coopMode || msg.senderId === myId) return;
    
    // Ignore any message from bots (prevents pollution from legacy tabs)
    if (msg.senderId && msg.senderId.startsWith('bot_')) return;
    
    if (msg.senderId) {
        if (!peers[msg.senderId]) {
            peers[msg.senderId] = {
                name: msg.senderName || 'ゲスト',
                color: msg.senderColor || '#855cd6',
                isTalking: false,
                lastSeen: Date.now(),
                isBot: msg.senderId.startsWith('bot_')
            };
            showCoopToast(`${msg.senderName} が参加しました。`);
            updateVCUserList();
        } else {
            peers[msg.senderId].lastSeen = Date.now();
        }
    }
    
    switch (msg.type) {
        case 'PEER_LIST':
            if (msg.data && msg.data.peers) {
                console.log('ホストからピアリストを受信:', msg.data.peers);
                msg.data.peers.forEach(id => {
                    if (id !== peer.id && !peerConnections[id]) {
                        console.log('ピアリストから新規ピアへ接続:', id);
                        const conn = peer.connect(id);
                        setupDataConnection(conn);
                        
                        const call = peer.call(id, microphoneStream || new MediaStream());
                        setupMediaCall(call);
                    }
                });
            }
            break;
            
        case 'HELLO':
            // 接続を確立した相手に、現在の自分のワークスペース状態を同期する
            broadcastMessage({
                type: 'HELLO_ACK',
                senderId: myId,
                senderName: myUsername,
                senderColor: myColor,
                data: {
                    state: {
                        blocks: blocksWorkspace,
                        comments: commentsWorkspace
                    }
                }
            });
            break;
            
        case 'HELLO_ACK':
            if (blocksWorkspace.length === 0 && msg.data && msg.data.state) {
                isApplyingRemoteSync = true;
                try {
                    restoreState(JSON.stringify(msg.data.state));
                } catch (e) { console.error(e); }
                isApplyingRemoteSync = false;
            }
            break;
            
        case 'BYE':
            if (peers[msg.senderId]) {
                showCoopToast(`${peers[msg.senderId].name} が退出しました。`);
                delete peers[msg.senderId];
                updateVCUserList();
            }
            removeRemoteCursor(msg.senderId);
            removeRemoteSprite(msg.senderId);
            document.querySelectorAll(`[id^="remote-ghost-${msg.senderId}-"]`).forEach(el => el.remove());
            break;
            
        case 'CURSOR':
            if (msg.data) {
                updateRemoteCursor(msg.senderId, peers[msg.senderId].name, peers[msg.senderId].color, msg.data.x, msg.data.y);
            }
            break;
            
        case 'BLOCK_DRAG':
            if (msg.data) {
                updateRemoteGhostBlock(msg.senderId, msg.data.blockId, msg.data.cmd, msg.data.x, msg.data.y);
            }
            break;
            
        case 'BLOCK_DRAG_END':
            if (msg.data) {
                removeRemoteGhostBlock(msg.senderId, msg.data.blockId);
            }
            break;
            
        case 'BLOCK_SYNC':
            if (msg.data && msg.data.state) {
                isApplyingRemoteSync = true;
                try {
                    restoreState(JSON.stringify(msg.data.state));
                } catch (e) { console.error(e); }
                isApplyingRemoteSync = false;
            }
            break;
            
        case 'CHAT':
            if (msg.data && msg.data.text) {
                addChatMessage(msg.senderName, msg.data.text, msg.senderColor);
                if (speakerEnabled) {
                    const ut = new SpeechSynthesisUtterance(msg.data.text);
                    ut.lang = 'ja-JP';
                    speechSynthesis.speak(ut);
                }
            }
            break;
            
        case 'VC_STATE':
            if (msg.data) {
                const peer = peers[msg.senderId];
                if (peer) {
                    peer.isTalking = msg.data.talking;
                    updateVCUserTalkingUI(msg.senderId, peer.isTalking);
                }
            }
            break;
            
        case 'RUN':
            if (msg.data && msg.data.triggerType) {
                if (!isRunning) {
                    executeScratchProgram(msg.data.triggerType);
                }
            }
            break;
            
        case 'STOP':
            stopProgramVM();
            break;
            
        case 'SPRITE_SYNC':
            if (msg.data) {
                updateRemoteSprite(msg.senderId, msg.senderName, msg.senderColor, msg.data);
            }
            break;
    }
}

function throttleCursorSend(x, y) {
    const now = Date.now();
    if (now - lastCursorSendTime < 40) return;
    lastCursorSendTime = now;
    
    if (coopMode) {
        broadcastMessage({
            type: 'CURSOR',
            senderId: myId,
            senderName: myUsername,
            senderColor: myColor,
            data: { x, y }
        });
    }
}

function updateRemoteCursor(peerId, name, color, x, y) {
    let cursorEl = document.getElementById(`remote-cursor-${peerId}`);
    if (!cursorEl) {
        cursorEl = document.createElement('div');
        cursorEl.id = `remote-cursor-${peerId}`;
        cursorEl.className = 'remote-cursor';
        cursorEl.innerHTML = `
            <div class="remote-cursor-pointer" style="border-top-color: ${color};"></div>
            <div class="remote-cursor-label" style="background-color: ${color};">${name}</div>
        `;
        const container = document.getElementById('workspace-blocks-container') || document.body;
        container.appendChild(cursorEl);
        remoteCursors[peerId] = cursorEl;
    }
    cursorEl.style.left = `${x}px`;
    cursorEl.style.top = `${y}px`;
}

function removeRemoteCursor(peerId) {
    const cursorEl = document.getElementById(`remote-cursor-${peerId}`);
    if (cursorEl) cursorEl.remove();
    delete remoteCursors[peerId];
}

function updateRemoteGhostBlock(peerId, blockId, cmd, x, y) {
    let ghostEl = document.getElementById(`remote-ghost-${peerId}-${blockId}`);
    if (!ghostEl) {
        ghostEl = document.createElement('div');
        ghostEl.id = `remote-ghost-${peerId}-${blockId}`;
        ghostEl.className = 'block-element scratch-block';
        ghostEl.style.position = 'absolute';
        ghostEl.style.opacity = '0.5';
        ghostEl.style.pointerEvents = 'none';
        ghostEl.style.zIndex = '999';
        
        const tpl = blockTemplates.find(t => t.cmd === cmd);
        if (tpl) {
            ghostEl.innerHTML = getBlockInnerHtml(tpl, false);
            ghostEl.classList.add(`cat-${tpl.category}`);
        } else {
            ghostEl.style.width = '100px';
            ghostEl.style.height = '40px';
            ghostEl.style.background = '#ccc';
            ghostEl.style.borderRadius = '4px';
        }
        
        const container = document.getElementById('workspace-blocks-container') || document.body;
        container.appendChild(ghostEl);
    }
    ghostEl.style.left = `${x}px`;
    ghostEl.style.top = `${y}px`;
}

function removeRemoteGhostBlock(peerId, blockId) {
    const ghostEl = document.getElementById(`remote-ghost-${peerId}-${blockId}`);
    if (ghostEl) ghostEl.remove();
}

function updateRemoteSprite(peerId, name, color, data) {
    const stageViewport = document.getElementById('stage-viewport');
    if (!stageViewport) return;
    
    let spriteEl = document.getElementById(`stage-sprite-card-remote-${peerId}`);
    if (!spriteEl) {
        const original = document.getElementById('stage-sprite-card');
        if (!original) return;
        
        spriteEl = original.cloneNode(true);
        spriteEl.id = `stage-sprite-card-remote-${peerId}`;
        spriteEl.style.position = 'absolute';
        
        const speechBubble = spriteEl.querySelector('.stage-speech-bubble');
        if (speechBubble) {
            speechBubble.id = `stage-speech-bubble-remote-${peerId}`;
            speechBubble.style.opacity = '0';
        }
        
        const nametag = document.createElement('div');
        nametag.className = 'sprite-nametag';
        nametag.style.cssText = `
            position: absolute;
            top: -24px;
            left: 50%;
            transform: translateX(-50%);
            background: ${color};
            color: #fff;
            font-size: 10px;
            font-weight: bold;
            padding: 2px 6px;
            border-radius: 4px;
            white-space: nowrap;
            pointer-events: none;
            box-shadow: 0 1px 3px rgba(0,0,0,0.2);
            z-index: 100;
        `;
        nametag.textContent = name;
        spriteEl.appendChild(nametag);
        
        stageViewport.appendChild(spriteEl);
        remoteSprites[peerId] = spriteEl;
    }
    
    const centerX = stageViewport.clientWidth / 2;
    const centerY = stageViewport.clientHeight / 2;
    
    const left = centerX + data.x - (spriteEl.offsetWidth / 2);
    const top = centerY - data.y - (spriteEl.offsetHeight / 2);
    
    spriteEl.style.left = `${left}px`;
    spriteEl.style.top = `${top}px`;
    spriteEl.style.display = data.visible ? 'flex' : 'none';
    spriteEl.style.zIndex = data.zIndex || 90;
    
    const scale = data.size / 100;
    const rotation = data.direction - 90;
    let transformStr = `scale(${scale})`;
    
    if (data.rotationStyle === 'left-right') {
        let normDir = data.direction % 360;
        if (normDir > 180) normDir -= 360;
        if (normDir < -180) normDir += 360;
        const isLeft = (normDir < 0);
        transformStr += isLeft ? ` scaleX(-1)` : ` scaleX(1)`;
    } else if (data.rotationStyle === 'all') {
        transformStr += ` rotate(${rotation}deg)`;
    }
    spriteEl.style.transform = transformStr;
    
    if (data.effects) {
        spriteEl.style.filter = `hue-rotate(${data.effects.color}deg) brightness(${data.effects.brightness}%)`;
    }
    
    const bubble = spriteEl.querySelector(`.stage-speech-bubble`);
    if (bubble) {
        if (data.speechBubbleText) {
            bubble.textContent = data.speechBubbleText;
            bubble.style.opacity = '1';
            bubble.style.display = 'block';
        } else {
            bubble.style.opacity = '0';
            bubble.style.display = 'none';
        }
    }
    
    const wrapper = spriteEl.querySelector('#sprite-appearance-wrapper');
    if (wrapper && data.costume) {
        if (data.costume === 'preset_custom') {
            wrapper.innerHTML = presetsSVG['preset_robot'] || '';
        } else {
            wrapper.innerHTML = presetsSVG[data.costume] || '';
        }
    }
}

function removeRemoteSprite(peerId) {
    const spriteEl = document.getElementById(`stage-sprite-card-remote-${peerId}`);
    if (spriteEl) spriteEl.remove();
    delete remoteSprites[peerId];
}

function addChatMessage(sender, text, color) {
    const chatLogs = document.getElementById('coop-chat-messages');
    if (!chatLogs) return;
    
    const isSelf = sender === myUsername;
    
    const msg = document.createElement('div');
    msg.className = `chat-msg ${isSelf ? 'self' : 'other'}`;
    msg.style.cssText = 'margin-bottom: 6px; padding: 6px 10px; border-radius: 8px; font-size: 0.75rem; display: flex; flex-direction: column; width: 85%;';
    if (isSelf) {
        msg.style.background = '#e9f2ff';
        msg.style.alignSelf = 'flex-end';
    } else {
        msg.style.background = '#f1f1f1';
        msg.style.alignSelf = 'flex-start';
    }
    
    const headerDiv = document.createElement('div');
    headerDiv.style.cssText = 'display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;';
    
    const senderSpan = document.createElement('span');
    senderSpan.className = 'chat-sender';
    senderSpan.style.cssText = `font-weight: bold; color: ${color}; font-size: 0.7rem;`;
    senderSpan.textContent = sender;
    
    const timeSpan = document.createElement('span');
    timeSpan.style.cssText = 'color: #999; font-size: 0.6rem; margin-left: 8px;';
    const now = new Date();
    timeSpan.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    
    headerDiv.appendChild(senderSpan);
    headerDiv.appendChild(timeSpan);
    
    const textSpan = document.createElement('span');
    textSpan.style.cssText = 'word-break: break-all; font-weight: 500;';
    textSpan.textContent = text;
    
    msg.appendChild(headerDiv);
    msg.appendChild(textSpan);
    
    chatLogs.appendChild(msg);
    chatLogs.scrollTop = chatLogs.scrollHeight;
}

function updateVCUserList() {
    const listEl = document.getElementById('coop-vc-list');
    if (!listEl) return;
    listEl.innerHTML = '';
    
    const selfEl = document.createElement('div');
    selfEl.className = `vc-user ${isTalking ? 'talking' : ''}`;
    selfEl.id = 'vc-user-self';
    const myInitial = myUsername.charAt(0).toUpperCase();
    
    selfEl.innerHTML = `
        <div class="vc-avatar-wrapper" style="background-color: ${myColor};">${myInitial}</div>
        <div class="vc-indicator ${micEnabled ? '' : 'muted'}" id="vc-mic-indicator-self">${micEnabled ? '🎤' : '🔇'}</div>
        <div class="vc-username" id="vc-username-self">あなた</div>
    `;
    listEl.appendChild(selfEl);
    
    for (let peerId in peers) {
        const peer = peers[peerId];
        const peerInitial = peer.name.charAt(0).toUpperCase();
        
        const peerEl = document.createElement('div');
        peerEl.className = `vc-user ${peer.isTalking ? 'talking' : ''}`;
        peerEl.id = `vc-user-${peerId}`;
        
        const isPeerMuted = !peer.isTalking;
        
        peerEl.innerHTML = `
            <div class="vc-avatar-wrapper" style="background-color: ${peer.color};">${peerInitial}</div>
            <div class="vc-indicator ${isPeerMuted ? 'muted' : ''}" id="vc-mic-indicator-${peerId}">🎤</div>
            <div class="vc-username" id="vc-username-${peerId}">${peer.name}</div>
        `;
        listEl.appendChild(peerEl);
    }
}

function updateSelfTalkingUI(talking) {
    const selfEl = document.getElementById('vc-user-self');
    if (selfEl) {
        if (talking) selfEl.classList.add('talking');
        else selfEl.classList.remove('talking');
    }
}

function updateVCUserTalkingUI(peerId, talking) {
    const peerEl = document.getElementById(`vc-user-${peerId}`);
    if (peerEl) {
        if (talking) {
            peerEl.classList.add('talking');
            const mic = document.getElementById(`vc-mic-indicator-${peerId}`);
            if (mic) mic.classList.remove('muted');
        } else {
            peerEl.classList.remove('talking');
            const mic = document.getElementById(`vc-mic-indicator-${peerId}`);
            if (mic) mic.classList.add('muted');
        }
    }
}

function broadcastVCState(talking) {
    if (coopMode) {
        broadcastMessage({
            type: 'VC_STATE',
            senderId: myId,
            data: { talking }
        });
    }
}

async function toggleMic() {
    micEnabled = !micEnabled;
    const btn = document.getElementById('vc-mic-btn');
    if (!btn) return;
    
    if (micEnabled) {
        btn.innerHTML = '<span>🎙️</span>マイク: ON';
        btn.style.background = '#0fbd8c';
        btn.style.color = '#fff';
        
        try {
            microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // 既存の接続中ピアすべてにマイクストリームを発信
            for (let connId in peerConnections) {
                if (!peerCalls[connId]) {
                    console.log('ピアへ音声コール発信:', connId);
                    const call = peer.call(connId, microphoneStream);
                    setupMediaCall(call);
                }
            }

            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const source = audioContext.createMediaStreamSource(microphoneStream);
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            
            const bufferLength = analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);
            
            micCheckInterval = setInterval(() => {
                if (!analyser) return;
                analyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < bufferLength; i++) {
                    sum += dataArray[i];
                }
                const average = sum / bufferLength;
                const level = average / 255.0;
                
                const isCurrentlyTalking = level > 0.05;
                if (isCurrentlyTalking !== isTalking) {
                    isTalking = isCurrentlyTalking;
                    broadcastVCState(isTalking);
                    updateSelfTalkingUI(isTalking);
                }
            }, 100);
        } catch (err) {
            console.error('マイクの取得に失敗しました:', err);
            btn.innerHTML = '<span>🎙️</span>マイク: OFF';
            btn.style.background = '';
            btn.style.color = '';
            micEnabled = false;
        }
    } else {
        btn.innerHTML = '<span>🎙️</span>マイク: OFF';
        btn.style.background = '';
        btn.style.color = '';
        if (micCheckInterval) clearInterval(micCheckInterval);
        if (microphoneStream) {
            microphoneStream.getTracks().forEach(track => track.stop());
            microphoneStream = null;
        }
        if (audioContext) {
            audioContext.close();
            audioContext = null;
        }
        analyser = null;
        
        // 音声コールの終了
        for (let peerId in peerCalls) {
            if (peerCalls[peerId]) {
                peerCalls[peerId].close();
                delete peerCalls[peerId];
            }
        }
        
        if (isTalking) {
            isTalking = false;
            broadcastVCState(false);
            updateSelfTalkingUI(false);
        }
    }
    updateVCUserList();
}

async function toggleSpeaker() {
    speakerEnabled = !speakerEnabled;
    const btn = document.getElementById('vc-speaker-btn');
    if (!btn) return;
    
    if (speakerEnabled) {
        btn.innerHTML = '<span>🔊</span>音声: ON';
        btn.style.background = '#855cd6';
        btn.style.color = '#fff';
    } else {
        btn.innerHTML = '<span>🔊</span>音声: OFF';
        btn.style.background = '';
        btn.style.color = '';
    }
}

function sendChatMessage() {
    const input = document.getElementById('coop-chat-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) return;
    
    addChatMessage(myUsername, text, myColor);
    input.value = '';
    
    if (coopMode) {
        broadcastMessage({
            type: 'CHAT',
            senderId: myId,
            senderName: myUsername,
            senderColor: myColor,
            data: { text }
        });
    }
}

function setupCoopEventListeners() {
    const sendBtn = document.getElementById('coop-chat-send');
    if (sendBtn) sendBtn.onclick = sendChatMessage;
    
    const input = document.getElementById('coop-chat-input');
    if (input) input.onkeydown = (e) => { if (e.key === 'Enter') sendChatMessage(); };
    
    const micBtn = document.getElementById('vc-mic-btn');
    if (micBtn) micBtn.onclick = toggleMic;
    
    const speakerBtn = document.getElementById('vc-speaker-btn');
    if (speakerBtn) speakerBtn.onclick = toggleSpeaker;

    const container = document.getElementById('workspace-blocks-container') || workspace;
    if (container) {
        container.addEventListener('pointermove', (e) => {
            if (!coopMode) return;
            const rect = container.getBoundingClientRect();
            const z = workspaceZoom || 1.0;
            const x = (e.clientX - rect.left + workspace.scrollLeft) / z;
            const y = (e.clientY - rect.top + workspace.scrollTop) / z;
            throttleCursorSend(x, y);
        });
    }
}

function initP2P() {
    const hash = window.location.hash.substring(1);
    let rName = hash;
    hostUserId = '';
    
    if (hash.includes('?')) {
        const parts = hash.split('?');
        rName = parts[0];
        const params = new URLSearchParams(parts[1]);
        hostUserId = params.get('host') || '';
    }
    
    roomName = rName;
    if (!roomName) {
        roomName = 'room_' + Math.floor(1000 + Math.random() * 9000);
        window.location.hash = roomName;
    }
    
    document.getElementById('coop-room-id-display').textContent = roomName;
    
    // 招待リンクコピーボタン (ホストパラメータ myId を付与)
    document.getElementById('coop-copy-url-btn').onclick = () => {
        const baseUrl = window.location.href.split('#')[0];
        const inviteUrl = `${baseUrl}#${roomName}?host=${myId}`;
        
        navigator.clipboard.writeText(inviteUrl).then(() => {
            showCoopToast('招待リンクをクリップボードにコピーしました！');
        }).catch(err => {
            console.error('リンクコピー失敗:', err);
        });
    };
    
    const myPeerId = `scratch_coop_${roomName}_${myId}`;
    
    // PeerJS の初期化 (パブリックサーバー 0.peerjs.com を利用)
    peer = new Peer(myPeerId, {
        debug: 1
    });
    
    peer.on('open', (id) => {
        console.log('PeerJS 接続成功. ID:', id);
        document.getElementById('coop-status-badge').textContent = '接続完了';
        document.getElementById('coop-status-badge').style.background = '#0fbd8c';
        
        // ゲストとして参加し、ホスト情報がある場合はホストに直接接続を試みる
        if (hostUserId && hostUserId !== myId) {
            const hostPeerId = `scratch_coop_${roomName}_${hostUserId}`;
            console.log('ホストへ直接P2P接続を試みます:', hostPeerId);
            
            // データチャネルの接続
            const conn = peer.connect(hostPeerId);
            setupDataConnection(conn);
            
            // 音声コールの接続
            const call = peer.call(hostPeerId, microphoneStream || new MediaStream());
            setupMediaCall(call);
        }
    });
    
    peer.on('error', (err) => {
        console.error('PeerJS エラー:', err);
        document.getElementById('coop-status-badge').textContent = 'エラー';
        document.getElementById('coop-status-badge').style.background = '#ff4c4c';
    });
    
    // リモートからのデータ接続要求
    peer.on('connection', (conn) => {
        setupDataConnection(conn);
    });
    
    // リモートからの音声コール受信
    peer.on('call', (call) => {
        console.log('リモートからのボイスチャットコールを受信');
        call.answer(microphoneStream || new MediaStream());
        setupMediaCall(call);
    });
}

function setupDataConnection(conn) {
    const peerId = conn.peer;
    peerConnections[peerId] = conn;
    
    conn.on('open', () => {
        console.log('データチャネル接続確立:', peerId);
        conn.send({
            type: 'HELLO',
            senderId: myId,
            senderName: myUsername,
            senderColor: myColor
        });
        
        // 自分がホスト（またはホストIDがない＝自分が起点）の場合、現在接続中の全ピアIDのリストを相手に送信する
        const isHost = !hostUserId || hostUserId === myId;
        if (isHost) {
            const connectedPeerIds = Object.keys(peerConnections);
            conn.send({
                type: 'PEER_LIST',
                senderId: myId,
                data: { peers: connectedPeerIds }
            });
        }
    });
    
    conn.on('data', (data) => {
        handleCoopMessage(data);
    });
    
    conn.on('close', () => {
        console.log('データチャネル切断:', peerId);
        handlePeerDisconnect(peerId);
    });
    
    conn.on('error', (err) => {
        console.error('DataConnection エラー:', err);
        handlePeerDisconnect(peerId);
    });
}

function setupMediaCall(call) {
    const peerId = call.peer;
    peerCalls[peerId] = call;
    
    call.on('stream', (remoteStream) => {
        console.log('リモートの音声ストリームを受信:', peerId);
        playRemoteAudioStream(peerId, remoteStream);
    });
    
    call.on('close', () => {
        console.log('音声コール終了:', peerId);
        stopRemoteAudioStream(peerId);
    });
    
    call.on('error', (err) => {
        console.error('MediaCall エラー:', err);
        stopRemoteAudioStream(peerId);
    });
}

function playRemoteAudioStream(peerId, stream) {
    stopRemoteAudioStream(peerId);
    
    const audio = document.createElement('audio');
    audio.srcObject = stream;
    audio.autoplay = true;
    audio.style.display = 'none';
    document.body.appendChild(audio);
    remoteAudioElements[peerId] = audio;
}

function stopRemoteAudioStream(peerId) {
    const audio = remoteAudioElements[peerId];
    if (audio) {
        audio.pause();
        audio.remove();
        delete remoteAudioElements[peerId];
    }
}

function handlePeerDisconnect(peerId) {
    const senderId = peerId.split('_').pop();
    
    if (peers[senderId]) {
        showCoopToast(`${peers[senderId].name} が退出しました。`);
        delete peers[senderId];
        updateVCUserList();
    }
    
    removeRemoteCursor(senderId);
    removeRemoteSprite(senderId);
    document.querySelectorAll(`[id^="remote-ghost-${senderId}-"]`).forEach(el => el.remove());
    
    stopRemoteAudioStream(peerId);
    
    if (peerConnections[peerId]) {
        peerConnections[peerId].close();
        delete peerConnections[peerId];
    }
    if (peerCalls[peerId]) {
        peerCalls[peerId].close();
        delete peerCalls[peerId];
    }
}

window.toggleCoopMode = function() {
    const btn = document.getElementById('coop-mode-btn');
    const sidebar = document.getElementById('coop-sidebar-panel');
    coopMode = !coopMode;
    
    if (coopMode) {
        btn.innerHTML = '共同編集: ON';
        btn.style.color = '#0fbd8c';
        if (sidebar) sidebar.style.display = 'flex';
        
        // WebRTC 接続の開始
        initP2P();
        setupCoopEventListeners();
        
        
        showCoopToast('共同編集セッションを開始しました。');
        
        window.spriteSyncTimer = setInterval(() => {
            if (window.broadcastSpriteState) window.broadcastSpriteState();
        }, 200);
        
    } else {
        btn.innerHTML = '共同編集: OFF';
        btn.style.color = '';
        if (sidebar) sidebar.style.display = 'none';
        
        // 退出メッセージのブロードキャスト
        broadcastMessage({
            type: 'BYE',
            senderId: myId
        });
        
        // WebRTC コネクションの破棄とクリーンアップ
        if (discoveryInterval) clearInterval(discoveryInterval);
        
        for (let peerId in peerConnections) {
            if (peerConnections[peerId]) peerConnections[peerId].close();
        }
        for (let peerId in peerCalls) {
            if (peerCalls[peerId]) peerCalls[peerId].close();
        }
        for (let peerId in remoteAudioElements) {
            stopRemoteAudioStream(peerId);
        }
        
        if (peer) {
            peer.destroy();
            peer = null;
        }
        
        if (window.spriteSyncTimer) clearInterval(window.spriteSyncTimer);
        
        document.querySelectorAll('.remote-cursor').forEach(el => el.remove());
        document.querySelectorAll('[id^="remote-ghost-"]').forEach(el => el.remove());
        document.querySelectorAll('[id^="stage-sprite-card-remote-"]').forEach(el => el.remove());
        
        if (micCheckInterval) clearInterval(micCheckInterval);
        if (microphoneStream) {
            microphoneStream.getTracks().forEach(track => track.stop());
            microphoneStream = null;
        }
        if (audioContext) {
            audioContext.close();
            audioContext = null;
        }
        
        micEnabled = false;
        speakerEnabled = false;
        isTalking = false;
        
        const micBtn = document.getElementById('vc-mic-btn');
        if (micBtn) {
            micBtn.innerHTML = '<span>🎙️</span>マイク: OFF';
            micBtn.style.background = '';
            micBtn.style.color = '';
        }
        const speakerBtn = document.getElementById('vc-speaker-btn');
        if (speakerBtn) {
            speakerBtn.innerHTML = '<span>🔊</span>音声: OFF';
            speakerBtn.style.background = '';
            speakerBtn.style.color = '';
        }
        
        peers = {};
        remoteCursors = {};
        remoteSprites = {};
        peerConnections = {};
        peerCalls = {};
        remoteAudioElements = {};
        
        showCoopToast('共同編集セッションを終了しました。');
    }
};

// Toast notification function
function showCoopToast(msg) {
    let container = document.getElementById('coop-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'coop-toast-container';
        container.style.cssText = 'position: fixed; top: 60px; right: 20px; z-index: 100000; display: flex; flex-direction: column; gap: 8px; pointer-events: none;';
        document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.style.cssText = 'background: rgba(30,30,40,0.85); color: #fff; padding: 0.6rem 1.2rem; border-radius: 8px; font-size: 0.8rem; font-weight: bold; border-left: 4px solid #0fbd8c; backdrop-filter: blur(5px); box-shadow: 0 4px 12px rgba(0,0,0,0.2); animation: slideIn 0.3s ease, fadeOut 0.3s ease 4.7s forwards; min-width: 200px;';
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 5000);
}

// Add CSS Animation for coop toast
const coopStyle = document.createElement('style');
coopStyle.textContent = `
    @keyframes slideIn {
        from { transform: translateX(120%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes fadeOut {
        to { opacity: 0; transform: translateY(-10px); }
    }
`;
document.head.appendChild(coopStyle);


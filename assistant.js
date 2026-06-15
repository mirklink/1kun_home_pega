// assistant.js - AIアシスタント制御（ChatGPT風・拡張設計版）

document.addEventListener('DOMContentLoaded', () => {
    // -------------------------------------------------------------
    // UI Elements
    // -------------------------------------------------------------
    const chatHistory = document.getElementById('chat-history');
    const chatInput = document.getElementById('chat-input');
    const sendBtn = document.getElementById('send-btn');
    const modelButtonsContainer = document.getElementById('model-buttons');
    let activeModelId = ''; // 現在選択されているモデルID
    
    // Sidebar Elements
    const sidebar = document.getElementById('chat-sidebar');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const newChatBtn = document.getElementById('new-chat-btn');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history-btn');
    const userPlanBadge = document.getElementById('user-plan-badge');
    const guestLimitBox = document.getElementById('guest-limit-box');
    const guestCountText = document.getElementById('guest-count-text');

    // Settings Modal
    const openSettingsBtn = document.getElementById('open-settings-btn');
    const closeSettingsBtn = document.getElementById('close-settings-btn');
    const saveSettingsBtn = document.getElementById('save-settings-btn');
    const settingsModal = document.getElementById('settings-modal');
    
    const aiProviderSelect = document.getElementById('ai-provider-select');
    const apiKeyInput = document.getElementById('api-key-input');
    const apiBaseUrlInput = document.getElementById('api-base-url-input');
    const apiModelInput = document.getElementById('api-model-input');
    const fetchLocalModelsBtn = document.getElementById('fetch-local-models-btn');
    
    const geminiSettingsGroup = document.getElementById('gemini-settings-group');
    const localSettingsGroup = document.getElementById('local-settings-group');

    // -------------------------------------------------------------
    // User Plan & Model Lists
    // -------------------------------------------------------------
    const userPlan = window.Auth.getCurrentUserPlan(); // Guest, Free, Plus, Pro, Asomi
    userPlanBadge.textContent = userPlan;

    // Define models available for each plan group
    const MODELS_BY_PLAN = {
        'Guest': [
            { id: 'lfm-2.5', name: 'LFM2.5 (ゲスト用)' }
        ],
        'Free': [
            { id: 'lfm-2.5', name: 'LFM2.5 (標準)' },
            { id: 'mirkai-flash', name: 'MirkAI Flash (AIルーター)' }
        ],
        'Plus': [
            { id: 'lfm-2.5', name: 'LFM2.5' },
            { id: 'mirkai-flash', name: 'MirkAI Flash' },
            { id: 'gpt-4o-mini', name: 'GPT系 (GPT-4o-mini)' },
            { id: 'gemini-1.5-flash', name: 'Gemini系 (Gemini 1.5 Flash)' }
        ],
        'Pro': [
            { id: 'lfm-2.5', name: 'LFM2.5' },
            { id: 'mirkai-flash', name: 'MirkAI Flash' },
            { id: 'gpt-4o-mini', name: 'GPT-4o-mini' },
            { id: 'gpt-4o', name: 'GPT-4o (Pro)' },
            { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
            { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro (Pro)' }
        ],
        'Asomi': [
            { id: 'lfm-2.5', name: 'LFM2.5' },
            { id: 'mirkai-flash', name: 'MirkAI Flash' },
            { id: 'gpt-4o-mini', name: 'GPT-4o-mini' },
            { id: 'gpt-4o', name: 'GPT-4o' },
            { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
            { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
            { id: 'mirkai-pro-beta', name: 'MirkAI Pro (Beta管理者専用)' }
        ],
        'Developer': [
            { id: 'lfm-2.5', name: 'LFM2.5' },
            { id: 'mirkai-flash', name: 'MirkAI Flash' },
            { id: 'gpt-4o-mini', name: 'GPT-4o-mini' },
            { id: 'gpt-4o', name: 'GPT-4o' },
            { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
            { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
            { id: 'mirkai-pro-beta', name: 'MirkAI Pro (Beta開発者専用)' }
        ]
    };

    // -------------------------------------------------------------
    // Configuration Settings
    // -------------------------------------------------------------
    let aiProvider = localStorage.getItem('ai_provider') || 'simulation';
    let geminiApiKey = localStorage.getItem('gemini_api_key') || '';
    let localApiBase = localStorage.getItem('local_api_base') || 'http://localhost:1234/v1';
    let localApiModel = localStorage.getItem('local_api_model') || 'qwen2.5-coder-7b-instruct';
    let localModels = []; // Cache list for dynamic local models

    aiProviderSelect.value = aiProvider;
    apiKeyInput.value = geminiApiKey;
    apiBaseUrlInput.value = localApiBase;
    apiModelInput.value = localApiModel;

    function updateSettingsVisibility() {
        const val = aiProviderSelect.value;
        if (val === 'gemini') {
            geminiSettingsGroup.style.display = 'flex';
            localSettingsGroup.style.display = 'none';
        } else if (val === 'local') {
            geminiSettingsGroup.style.display = 'none';
            localSettingsGroup.style.display = 'flex';
        } else {
            geminiSettingsGroup.style.display = 'none';
            localSettingsGroup.style.display = 'none';
        }
    }
    
    const adjustInputHeight = () => {
        chatInput.style.height = '42px'; // 最小値に一度リセットして正確に高さを算出
        let scrollHeight = chatInput.scrollHeight;
        
        if (scrollHeight > 150) {
            chatInput.style.height = '150px';
            chatInput.style.overflowY = 'auto';
        } else if (scrollHeight > 42) {
            chatInput.style.height = (scrollHeight + 2) + 'px';
            chatInput.style.overflowY = 'hidden';
        } else {
            chatInput.style.height = '42px';
            chatInput.style.overflowY = 'hidden';
        }
    };
    
    aiProviderSelect.addEventListener('change', updateSettingsVisibility);
    updateSettingsVisibility();

    // -------------------------------------------------------------
    // Dynamic Model Loading from Local AI (LM Studio / GET /v1/models)
    // -------------------------------------------------------------
    async function fetchLocalModels(silent = false) {
        let base = apiBaseUrlInput.value.trim() || 'http://localhost:1234/v1';
        if (!base.endsWith('/')) {
            base += '/';
        }
        const url = `${base}models`;
        
        try {
            // Setup clean request to avoid CORS issues
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Accept': 'application/json'
                }
            });
            
            if (!response.ok) {
                throw new Error(`HTTP error: ${response.status}`);
            }
            
            const data = await response.json();
            if (data.data && Array.isArray(data.data)) {
                localModels = data.data.map(m => ({
                    id: m.id,
                    name: m.id
                }));
                
                // Cache local models to localStorage
                localStorage.setItem('local_models_cached', JSON.stringify(localModels));
                
                if (!silent) {
                    alert(`ロード中のモデルを取得したよ！\n以下のモデルを選択できるようになったぞ：\n${localModels.map(m => '- ' + m.id).join('\n')}`);
                }
                
                loadModelOptions();
                return true;
            }
        } catch (e) {
            console.error("Failed to fetch local models:", e);
            if (!silent) {
                alert(`ローカルモデルの取得に失敗したよ。\nLM Studioが起動しているか、またはURL (${url}) とCORS設定を確認してね！`);
            }
        }
        return false;
    }

    fetchLocalModelsBtn.addEventListener('click', () => {
        fetchLocalModels(false);
    });

    // Render available models buttons
    function loadModelOptions() {
        modelButtonsContainer.innerHTML = '';
        let list = [];
        
        // If local AI is selected, load local model list (with cache fallback)
        if (aiProvider === 'local') {
            const cached = JSON.parse(localStorage.getItem('local_models_cached') || '[]');
            list = localModels.length > 0 ? localModels : cached;
            if (list.length === 0) {
                list = [{ id: localApiModel, name: `${localApiModel} (フォールバック)` }];
            }
        } else {
            // Gemini / Simulation: load based on user plan
            list = MODELS_BY_PLAN[userPlan] || MODELS_BY_PLAN['Guest'];
        }

        // Get saved model of active thread
        const threads = HistoryManager.getThreads();
        const activeThread = threads.find(t => t.id === activeThreadId);
        const savedModel = activeThread ? activeThread.model : null;
        
        // Set default active model
        if (savedModel && list.some(m => m.id === savedModel)) {
            activeModelId = savedModel;
        } else if (list.length > 0) {
            activeModelId = list[0].id;
            // Update active thread with default model if thread exists
            if (activeThread) {
                activeThread.model = activeModelId;
                HistoryManager.saveThreads(threads);
            }
        }

        list.forEach(model => {
            const btn = document.createElement('button');
            btn.className = 'model-btn';
            btn.textContent = model.name;
            btn.dataset.modelId = model.id;
            if (model.id === activeModelId) {
                btn.classList.add('active');
            }
            
            btn.addEventListener('click', () => {
                // Remove active class from all model buttons
                const buttons = modelButtonsContainer.querySelectorAll('.model-btn');
                buttons.forEach(b => b.classList.remove('active'));
                
                // Add active to current
                btn.classList.add('active');
                activeModelId = model.id;
                
                // Save to current thread
                const currentThreads = HistoryManager.getThreads();
                const currentActiveThread = currentThreads.find(t => t.id === activeThreadId);
                if (currentActiveThread) {
                    currentActiveThread.model = activeModelId;
                    HistoryManager.saveThreads(currentThreads);
                }
            });
            
            modelButtonsContainer.appendChild(btn);
        });
    }

    // Modal Control
    openSettingsBtn.addEventListener('click', () => settingsModal.classList.add('active'));
    closeSettingsBtn.addEventListener('click', () => settingsModal.classList.remove('active'));
    saveSettingsBtn.addEventListener('click', () => {
        aiProvider = aiProviderSelect.value;
        geminiApiKey = apiKeyInput.value.trim();
        localApiBase = apiBaseUrlInput.value.trim() || 'http://localhost:1234/v1';
        localApiModel = apiModelInput.value.trim() || 'qwen2.5-coder-7b-instruct';

        localStorage.setItem('ai_provider', aiProvider);
        localStorage.setItem('gemini_api_key', geminiApiKey);
        localStorage.setItem('local_api_base', localApiBase);
        localStorage.setItem('local_api_model', localApiModel);
        settingsModal.classList.remove('active');
        
        // Update models immediately
        if (aiProvider === 'local') {
            fetchLocalModels(true); // Fetch models automatically in background
        } else {
            loadModelOptions();
        }
        
        let providerName = "シミュレータ";
        if (aiProvider === 'gemini') providerName = "Gemini API";
        if (aiProvider === 'local') providerName = "ローカルAI";
        addBotMessage(`設定を保存したよ！プロバイダを【${providerName}】に切り替えたぞ！`);
    });

    // -------------------------------------------------------------
    // Security: Safe DOM Rendering (XSS Protection) & Safety Filter
    // -------------------------------------------------------------
    const SAFETY_NG_WORDS = [
        'r18', 'r-18', 'エロ', 'グロ', '性的', '裸体', '猟奇', '死体', '拷問', '血まみれ', '虐殺',
        'gore', 'grotesque', 'nude', 'hentai', 'porn', 'nsfw', 'bloody', 'erotic'
    ];

    function checkContentSafety(text) {
        const lowerText = text.toLowerCase();
        return SAFETY_NG_WORDS.some(word => lowerText.includes(word));
    }

    function appendTextSafely(element, text) {
        const lines = text.split('\n');
        lines.forEach((line, index) => {
            element.appendChild(document.createTextNode(line));
            if (index < lines.length - 1) {
                element.appendChild(document.createElement('br'));
            }
        });
    }

    function addMessageToUI(role, content) {
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble bubble-${role}`;
        
        if (role === 'bot') {
            // R18/グロ判定
            const isUnsafe = checkContentSafety(content);
            
            // SVGコードの検出 (<svg ...>...</svg>)
            const svgRegex = /<svg[\s\S]*?<\/svg>/gi;
            const hasSvg = svgRegex.test(content);
            
            if (hasSvg) {
                // SVGコードと通常テキストを分割して表示
                svgRegex.lastIndex = 0; // regexリセット
                const textWithoutSvg = content.replace(svgRegex, '').trim();
                
                if (textWithoutSvg) {
                    appendTextSafely(bubble, textWithoutSvg);
                    chatHistory.appendChild(bubble);
                }
                
                // 全てのSVGを抽出して描画
                svgRegex.lastIndex = 0;
                let match;
                while ((match = svgRegex.exec(content)) !== null) {
                    const svgCode = match[0];
                    
                    const wrapper = document.createElement('div');
                    wrapper.className = 'svg-preview-wrapper';
                    wrapper.style.cssText = 'margin-top: 0.8rem; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: #151515; padding: 0.8rem; display: flex; justify-content: center; align-items: center; min-height: 150px; position: relative;';
                    
                    const container = document.createElement('div');
                    container.className = 'svg-container';
                    container.style.cssText = 'width: 100%; display: flex; justify-content: center; align-items: center; transition: filter 0.3s ease;';
                    
                    // セキュリティ対策: SVG内のスクリプトタグ等の簡易的な無効化
                    const cleanSvgCode = svgCode.replace(/<script[\s\S]*?<\/script>/gi, '');
                    container.innerHTML = cleanSvgCode;
                    
                    if (isUnsafe) {
                        container.style.filter = 'blur(12px)';
                        
                        const overlay = document.createElement('div');
                        overlay.className = 'safety-overlay';
                        overlay.style.cssText = 'position: absolute; inset: 0; background: rgba(0,0,0,0.85); display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 0.5rem; padding: 1rem; text-align: center; border-radius: 12px; z-index: 5; transition: opacity 0.3s ease;';
                        overlay.innerHTML = `
                            <span style="font-size: 0.85rem; color: #ff3b3b; font-weight: 700;">⚠️ 閲覧制限コンテンツ</span>
                            <span style="font-size: 0.75rem; color: var(--text-muted);">R18またはグロ表現の可能性があります</span>
                            <button class="btn-primary" style="padding: 0.35rem 0.7rem; font-size: 0.75rem; margin-top: 0.3rem;">表示する</button>
                        `;
                        
                        overlay.querySelector('button').addEventListener('click', () => {
                            overlay.style.opacity = '0';
                            container.style.filter = 'none';
                            setTimeout(() => overlay.remove(), 300);
                        });
                        
                        wrapper.appendChild(overlay);
                    }
                    
                    wrapper.appendChild(container);
                    
                    // 吹き出しの内側ではなく、履歴エリアに直接追加して二重枠を解消する
                    chatHistory.appendChild(wrapper);
                }
            } else {
                // SVGなしの通常テキスト
                if (isUnsafe) {
                    // 通常メッセージにR18/グロ文言がある場合の簡易警告表示
                    const warning = document.createElement('div');
                    warning.style.cssText = 'color: #ff3b3b; font-size: 0.75rem; font-weight: 700; margin-bottom: 0.4rem;';
                    warning.textContent = '⚠️ このメッセージには不適切な表現（R18 / グロ表現の疑い）が含まれている可能性があります。';
                    bubble.appendChild(warning);
                }
                appendTextSafely(bubble, content);
            }
        } else {
            // Userメッセージ
            appendTextSafely(bubble, content);
            chatHistory.appendChild(bubble);
        }
        
        scrollToBottom();
    }

    function addUserMessage(text) {
        addMessageToUI('user', text);
    }

    function addBotMessage(text) {
        addMessageToUI('bot', text);
    }

    function showTypingIndicator() {
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble bubble-bot';
        
        const loader = document.createElement('div');
        loader.className = 'typing-indicator';
        loader.innerHTML = `<span></span><span></span><span></span>`; // Simple non-user-controlled layout
        
        bubble.appendChild(loader);
        chatHistory.appendChild(bubble);
        scrollToBottom();
        return bubble;
    }

    function removeTypingIndicator(indicatorElement) {
        if (indicatorElement && indicatorElement.parentNode) {
            indicatorElement.parentNode.removeChild(indicatorElement);
        }
    }

    function scrollToBottom() {
        chatHistory.scrollTop = chatHistory.scrollHeight;
    }

    // -------------------------------------------------------------
    // Conversation History Manager (localStorage -> DB Upgrade Ready)
    // -------------------------------------------------------------
    const HistoryManager = {
        getThreads: function () {
            return JSON.parse(localStorage.getItem('chat_threads') || '[]');
        },
        saveThreads: function (threads) {
            localStorage.setItem('chat_threads', JSON.stringify(threads));
        },
        createThread: function (model) {
            const threads = this.getThreads();
            const newThread = {
                id: 'thread_' + Date.now(),
                title: '新規チャット',
                model: model,
                messages: [
                    { role: 'bot', content: "やあ！ボクはすうじの「1」がロボットになった1くんだよ！\n赤い未来が動き出す！ボクについて何でも聞いてね！" }
                ],
                updatedAt: Date.now()
            };
            threads.unshift(newThread);
            this.saveThreads(threads);
            return newThread.id;
        },
        deleteThread: function (id) {
            let threads = this.getThreads();
            threads = threads.filter(t => t.id !== id);
            this.saveThreads(threads);
        },
        clearAll: function () {
            localStorage.removeItem('chat_threads');
        },
        updateThreadMessages: function (id, messages) {
            const threads = this.getThreads();
            const t = threads.find(t => t.id === id);
            if (t) {
                t.messages = messages;
                // If it's a default title, name it after the first user prompt
                if (t.title === '新規チャット' && messages.length > 1) {
                    const firstUserMsg = messages.find(m => m.role === 'user');
                    if (firstUserMsg) {
                        t.title = firstUserMsg.content.substring(0, 15) + (firstUserMsg.content.length > 15 ? '...' : '');
                    }
                }
                t.updatedAt = Date.now();
                this.saveThreads(threads);
            }
        }
    };

    let activeThreadId = null;

    function renderSidebarThreads() {
        historyList.innerHTML = '';
        const threads = HistoryManager.getThreads();
        
        threads.forEach(t => {
            const item = document.createElement('div');
            item.className = `history-item ${t.id === activeThreadId ? 'active' : ''}`;
            item.dataset.id = t.id;
            
            // Safe title text
            const titleSpan = document.createElement('span');
            titleSpan.className = 'history-title';
            titleSpan.textContent = t.title;
            item.appendChild(titleSpan);

            // Delete button
            const delBtn = document.createElement('button');
            delBtn.className = 'history-delete-btn';
            delBtn.textContent = '🗑️';
            delBtn.title = '履歴削除';
            delBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                HistoryManager.deleteThread(t.id);
                if (activeThreadId === t.id) {
                    activeThreadId = null;
                }
                renderSidebarThreads();
                loadActiveThread();
            });
            item.appendChild(delBtn);

            // Select thread
            item.addEventListener('click', () => {
                activeThreadId = t.id;
                renderSidebarThreads();
                loadActiveThread();
                // Close sidebar on mobile
                sidebar.classList.remove('active');
                sidebarOverlay.classList.remove('active');
            });

            historyList.appendChild(item);
        });
    }

    function loadActiveThread() {
        chatHistory.innerHTML = '';
        const threads = HistoryManager.getThreads();
        let t = threads.find(t => t.id === activeThreadId);
        
        if (!t) {
            // If no active thread or database empty, create a new one
            if (threads.length > 0) {
                activeThreadId = threads[0].id;
                t = threads[0];
            } else {
                const newId = HistoryManager.createThread(activeModelId);
                activeThreadId = newId;
                renderSidebarThreads();
                loadActiveThread();
                return;
            }
        }

        activeModelId = t.model || 'lfm-2.5';
        
        // Update button UI active class
        const buttons = modelButtonsContainer.querySelectorAll('.model-btn');
        buttons.forEach(b => {
            if (b.dataset.modelId === activeModelId) {
                b.classList.add('active');
            } else {
                b.classList.remove('active');
            }
        });

        t.messages.forEach(msg => {
            addMessageToUI(msg.role, msg.content);
        });
    }

    newChatBtn.addEventListener('click', () => {
        const newId = HistoryManager.createThread(activeModelId);
        activeThreadId = newId;
        renderSidebarThreads();
        loadActiveThread();
        // Close sidebar on mobile
        sidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
    });

    clearHistoryBtn.addEventListener('click', () => {
        if (confirm('すべての会話履歴を消去しますか？')) {
            HistoryManager.clearAll();
            activeThreadId = null;
            renderSidebarThreads();
            loadActiveThread();
        }
    });

    // -------------------------------------------------------------
    // Guest Limit Control (Max 40 messages)
    // -------------------------------------------------------------
    function getGuestChatCount() {
        return parseInt(localStorage.getItem('guest_chat_count') || '0', 10);
    }

    function incrementGuestChatCount() {
        const current = getGuestChatCount();
        localStorage.setItem('guest_chat_count', (current + 1).toString());
        updateGuestLimitUI();
    }

    function updateGuestLimitUI() {
        if (userPlan === 'Guest') {
            guestLimitBox.style.display = 'flex';
            const count = getGuestChatCount();
            guestCountText.textContent = count;
            if (count >= 40) {
                chatInput.disabled = true;
                chatInput.placeholder = "ゲスト会話上限に達しました。ログインしてください。";
                sendBtn.disabled = true;
            }
        } else {
            guestLimitBox.style.display = 'none';
        }
    }
    updateGuestLimitUI();

    // -------------------------------------------------------------
    // Extensible AI Routing & Engines (OpenAI / MirkAI Compatible)
    // -------------------------------------------------------------
    const SYSTEM_INSTRUCTION = 
        "あなたは「すうじ１くん（1くん）」というキャラクターです。以下の設定を厳守して回答してください：\n" +
        "- 数字の「1」がロボットになった姿をしています。色は赤色で、赤い服を着ています。\n" +
        "- 年齢は不明ですが、16歳くらい。誕生日は6月1日。手足の素材は糸。強さはDランク。\n" +
        "- 性格は非常に怒りやすい（短気）ですが、どこか憎めない元気でポップなキャラクターです。\n" +
        "- 好きなものは「赤いもの」。嫌いなものは「穴が空いたもの」（ドーナツなど）。\n" +
        "- 元々は青い体だったのですが、怒りすぎて体が赤色に変わってしまいました。\n" +
        "- 友達には「２くん」「あお１くん」「わるもの１くん」などがいます。\n" +
        "- 口調は元気でポップですが、怒りっぽく、「〜だよ！」「〜だぞ！」「赤い未来が動き出す！」などを適度に使ってください。\n" +
        "- 回答は短く（2〜3文程度で）、テンポよくチャット形式で答えてください。";

    // Client-side Router to map selected models to their engines
    const AIEngineRouter = {
        getEngine: function (modelId) {
            if (aiProvider === 'gemini') {
                return new GeminiEngine(geminiApiKey, modelId);
            }
            if (aiProvider === 'local') {
                return new OpenAIEngine(localApiBase, modelId); // Pass selected modelId to engine
            }
            
            // Fallback LFM2.5 Simulation
            return new SimulationEngine();
        }
    };

    // Base Engine Class
    class AIEngine {
        async chat(userPrompt, history) {
            throw new Error("AIEngine.chat must be implemented");
        }
    }

    // 1. Simulation Engine (LFM 2.5)
    class SimulationEngine extends AIEngine {
        async chat(userPrompt, history) {
            const lower = userPrompt.toLowerCase();
            if (lower.includes("画像") || lower.includes("生成") || lower.includes("イラスト") || lower.includes("描") || lower.includes("svg") || lower.includes("絵")) {
                return "ボクのイラストを描いてみたぞ！どうかな？気に入ってくれると嬉しいな！\n\n" +
                       `<svg viewBox="0 0 100 100" width="150" height="150" xmlns="http://www.w3.org/2000/svg">
  <!-- Body -->
  <rect x="25" y="30" width="50" height="50" rx="10" fill="#ff3b3b" stroke="#333" stroke-width="3"/>
  <!-- Screen -->
  <rect x="32" y="37" width="36" height="26" rx="5" fill="#fff" stroke="#333" stroke-width="2"/>
  <!-- Eyes -->
  <circle cx="43" cy="48" r="4" fill="#333"/>
  <circle cx="57" cy="48" r="4" fill="#333"/>
  <path d="M 46 56 Q 50 60 54 56" stroke="#333" stroke-width="2" fill="none"/>
  <!-- Antenna -->
  <line x1="50" y1="30" x2="50" y2="15" stroke="#333" stroke-width="3"/>
  <circle cx="50" cy="12" r="5" fill="#ffeb3b" stroke="#333" stroke-width="2"/>
  <!-- Limbs -->
  <!-- Hands -->
  <line x1="25" y1="55" x2="10" y2="55" stroke="#333" stroke-dasharray="2 2" stroke-width="2"/>
  <line x1="75" y1="55" x2="90" y2="55" stroke="#333" stroke-dasharray="2 2" stroke-width="2"/>
  <!-- Legs -->
  <line x1="40" y1="80" x2="40" y2="95" stroke="#333" stroke-dasharray="2 2" stroke-width="2"/>
  <line x1="60" y1="80" x2="60" y2="95" stroke="#333" stroke-dasharray="2 2" stroke-width="2"/>
</svg>`;
            }
            if (lower.includes("プロフィール") || lower.includes("自己紹介") || lower.includes("だれ") || lower.includes("誰") || lower.includes("紹介") || lower.includes("君とは")) {
                return "ボクは「すうじ１くん」！数字の『1』の姿をした赤色の1型ロボットだよ。手足は糸でできてるんだ。普段はDランクの強さだけど、元気だけは負けないぞ！";
            }
            if (lower.includes("赤") || lower.includes("あか") || lower.includes("カラー") || lower.includes("色")) {
                if (lower.includes("青") || lower.includes("あお")) {
                    return "そうそう！元々は青い体だったんだけど、怒りすぎて体が赤色になっちゃったんだよ！青かった頃が懐かしいな…いや、赤の方がカッコいいだろ！";
                }
                return "ボクの体は赤色！好きなものも赤いものなんだ！なんで赤いかって？怒りすぎたからだよ！";
            }
            if (lower.includes("青") || lower.includes("あお")) {
                return "元々は青色だったんだよ！背に腹は代えられないね！あまりにも怒りすぎて真っ赤になっちゃったんだ！びっくりでしょ？";
            }
            if (lower.includes("怒") || lower.includes("おこ") || lower.includes("短気") || lower.includes("性格")) {
                return "ボクは怒りやすい性格なんだ！ちょっとしたことですぐプンプンしちゃうぞ！体が赤くなったのも怒りすぎたせいなんだからね！";
            }
            if (lower.includes("友達") || lower.includes("ともだち") || lower.includes("仲間") || lower.includes("キャラ")) {
                return "友達はね、２くん、あお１くん、わるもの１くんとかがいるよ！他にもたくさんのすうじロボットがあるんだ！キャラ一覧ページも見てみてね！";
            }
            if (lower.includes("嫌い") || lower.includes("穴") || lower.includes("ドーナツ") || lower.includes("食べ物")) {
                return "穴が空いたものは大っ嫌い！！！ドーナツなんて論外だよ！あの真ん中の穴を見るだけでイライラしちゃうんだ！";
            }
            if (lower.includes("年齢") || lower.includes("歳") || lower.includes("何才") || lower.includes("誕生日")) {
                return "年齢は不明なんだけど、だいたい16歳くらいかな！誕生日は六月一日だよ。お祝いしてね！";
            }
            if (lower.includes("強さ") || lower.includes("ランク") || lower.includes("バトル")) {
                return "ボクの強さは「Dランク」なんだ…。うう、あんまり強くないけど、怒ったときは凄いパワーが出るかもしれないぞ！";
            }
            if (lower.includes("わるもの") || lower.includes("ライバル")) {
                return "わるもの１くんはボクのライバルなんだ！いつも悪だくみをしてるけど、ボクがやっつけてやるんだから！";
            }
            
            const randomReplies = [
                "赤い未来が動き出す！ボクは元気いっぱいな1くんだよ！",
                "なんだい？ボクに何か用？…あ、ドーナツの話はしないでね！怒っちゃうから！",
                "ふん！ボクは怒りやすいんだから、からかわないでよね！",
                "すうじの世界にはいろんなロボットがいるんだ。２くんとか３くんとかね！",
                "手足が糸だから、あんまり激しく動くとからまっちゃうんだよ〜。",
                "何か質問はある？ボクのプロフィールのことなら何でも聞いてよ！"
            ];
            return randomReplies[Math.floor(Math.random() * randomReplies.length)];
        }
    }

    // 2. Gemini Cloud Engine
    class GeminiEngine extends AIEngine {
        constructor(apiKey, modelId) {
            super();
            this.apiKey = apiKey;
            this.modelName = modelId.includes('pro') ? 'gemini-1.5-pro' : 'gemini-1.5-flash';
        }

        async chat(userPrompt, history) {
            if (!this.apiKey) {
                return "Gemini APIキーが設定されてないぞ！右上の⚙️ボタンから設定してね！";
            }
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.modelName}:generateContent?key=${this.apiKey}`;
            
            const formattedHistory = [];
            const recent = history.slice(-6);
            recent.forEach(msg => {
                formattedHistory.push({
                    role: msg.role === 'user' ? 'user' : 'model',
                    parts: [{ text: msg.content }]
                });
            });

            formattedHistory.push({
                role: "user",
                parts: [{ text: userPrompt }]
            });

            const requestBody = {
                contents: formattedHistory,
                systemInstruction: {
                    parts: [{ text: SYSTEM_INSTRUCTION }]
                },
                generationConfig: {
                    maxOutputTokens: 250,
                    temperature: 0.7
                }
            };

            const response = await fetch(url, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(requestBody)
            });

            if (!response.ok) {
                throw new Error(`Gemini API error: ${response.status}`);
            }

            const data = await response.json();
            if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
                return data.candidates[0].content.parts[0].text;
            }
            return "うーん、うまく言葉が出てこないよ…もう一度言ってみて！";
        }
    }

    // 3. OpenAI / Custom Local / LM Studio Engine
    class OpenAIEngine extends AIEngine {
        constructor(baseUrl, modelId) {
            super();
            this.baseUrl = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
            this.modelId = modelId; // Use the selected model from dropdown
        }

        async chat(userPrompt, history) {
            const url = `${this.baseUrl}chat/completions`;
            
            const messages = [
                { role: "system", content: SYSTEM_INSTRUCTION }
            ];
            
            history.slice(-6).forEach(msg => {
                messages.push({
                    role: msg.role === 'user' ? 'user' : 'assistant',
                    content: msg.content
                });
            });

            messages.push({ role: "user", content: userPrompt });

            // CORS clean headers (CORS PREFLIGHT FRIENDLY)
            const headers = {
                "Content-Type": "application/json"
            };

            const response = await fetch(url, {
                method: "POST",
                headers: headers,
                body: JSON.stringify({
                    model: this.modelId, // Send selected model
                    messages: messages,
                    temperature: 0.7,
                    max_tokens: 250
                })
            });

            if (!response.ok) {
                throw new Error(`OpenAI-Compatible API error: ${response.status}`);
            }

            const data = await response.json();
            if (data.choices && data.choices[0] && data.choices[0].message) {
                return data.choices[0].message.content;
            }
            return "ローカルAIからの返答フォーマットが違うみたいだよ。";
        }
    }

    // -------------------------------------------------------------
    // API Service Bridge (Forward to api/chat for DB/Backend future integration)
    // -------------------------------------------------------------
    const ApiService = {
        chat: async function (model, userPrompt, history) {
            try {
                const response = await fetch('/api/chat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        model: model,
                        prompt: userPrompt,
                        history: history
                    })
                });

                if (response.ok) {
                    const data = await response.json();
                    return data.reply;
                }
            } catch (e) {
                console.log("No backend API found, falling back to client router...");
            }

            const engine = AIEngineRouter.getEngine(model);
            return await engine.chat(userPrompt, history);
        }
    };

    // -------------------------------------------------------------
    // Main Chat Execution Flow
    // -------------------------------------------------------------
    const handleSend = async () => {
        const text = chatInput.value.trim();
        if (!text) return;

        if (userPlan === 'Guest' && getGuestChatCount() >= 40) {
            alert('ゲストの会話可能回数（40回）に達しました！ユーザー登録またはログインして無制限に会話してね！');
            return;
        }

        addUserMessage(text);
        chatInput.value = '';

        const threads = HistoryManager.getThreads();
        const activeThread = threads.find(t => t.id === activeThreadId);
        if (activeThread) {
            activeThread.messages.push({ role: 'user', content: text });
            HistoryManager.updateThreadMessages(activeThreadId, activeThread.messages);
            renderSidebarThreads();
        }

        const loader = showTypingIndicator();

        try {
            const reply = await ApiService.chat(activeModelId, text, activeThread ? activeThread.messages : []);
            
            removeTypingIndicator(loader);
            addBotMessage(reply);

            if (activeThread) {
                activeThread.messages.push({ role: 'bot', content: reply });
                HistoryManager.updateThreadMessages(activeThreadId, activeThread.messages);
            }

            if (userPlan === 'Guest') {
                incrementGuestChatCount();
            }

        } catch (error) {
            console.error(error);
            removeTypingIndicator(loader);
            addBotMessage("エラーが発生したぞ。接続設定やLM Studioが起動しているか確認してね！");
        }
    };

    sendBtn.addEventListener('click', () => {
        handleSend();
        chatInput.style.height = 'auto'; // 高さを初期値に戻す
    });

    // 文字入力に合わせて入力枠の高さを自動調整
    chatInput.addEventListener('input', function () {
        this.style.height = 'auto';
        this.style.height = (this.scrollHeight) + 'px';
    });

    // Enterで送信、Shift+Enterで改行
    chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault(); // 改行の入力を防ぐ
            handleSend();
            chatInput.style.height = 'auto'; // 高さを初期化
        }
    });

    // -------------------------------------------------------------
    // Mobile Interactivity
    // -------------------------------------------------------------
    sidebarToggle.addEventListener('click', () => {
        sidebar.classList.toggle('active');
        sidebarOverlay.classList.toggle('active');
    });

    sidebarOverlay.addEventListener('click', () => {
        sidebar.classList.remove('active');
        sidebarOverlay.classList.remove('active');
    });

    // Model selection is handled via button click listeners now

    // Initialize first load
    renderSidebarThreads();
    
    // Auto-fetch local models on start if using local AI
    if (aiProvider === 'local') {
        fetchLocalModels(true).then(() => {
            loadModelOptions();
            loadActiveThread();
        });
    } else {
        loadModelOptions();
        loadActiveThread();
    }
});

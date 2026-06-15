// script.js - 作品一覧・キャラクター一覧の動的管理＆互換関数

function login() {
    var result = confirm('ログインしますか？');
    if( result ) {
        console.log('ログインしました');
    }
    else {
        console.log('ログインできませんでした');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const userPlan = window.Auth ? window.Auth.getCurrentUserPlan() : 'Guest';
    
    // 開発者（Developer）のみ管理ツールを有効化
    if (userPlan !== 'Developer') return;

    const panelContainer = document.getElementById('developer-panel-container');
    if (!panelContainer) return;

    // 現在のHTMLファイルを判定
    const path = window.location.pathname;
    const isProductsPage = path.includes('sakuhinn.html');
    const isCharaPage = path.includes('Chara.html');

    if (isProductsPage) {
        setupProductsManager(panelContainer);
    } else if (isCharaPage) {
        setupCharaManager(panelContainer);
    }
});

// -------------------------------------------------------------
// 1. 作品一覧 (sakuhinn.html) 管理ロジック
// -------------------------------------------------------------
function setupProductsManager(container) {
    const grid = document.getElementById('product-grid');
    if (!grid) return;

    // パネルUIの生成
    container.innerHTML = `
        <div class="dev-panel">
            <h3>⚙️ 開発者専用ツール: 作品の追加</h3>
            <div style="display:flex; gap:0.6rem; align-items:center; margin-bottom: 0.5rem;">
                <a href="builder.html?context=sakuhinn" style="text-decoration:none;"><button class="btn-primary" style="padding:0.5rem 1rem; font-size:0.8rem;">🎨 ビジュアルスタジオを開いて追加する</button></a>
                <span style="font-size:0.75rem; color:var(--text-muted);">または以下の簡易フォームで追加</span>
            </div>
            <div class="dev-form-grid">
                <div class="dev-form-group">
                    <label>章 (例: Chapter 3)</label>
                    <input type="text" id="new-prod-chapter" class="dev-input" placeholder="Chapter 3">
                </div>
                <div class="dev-form-group">
                    <label>作品タイトル</label>
                    <input type="text" id="new-prod-title" class="dev-input" placeholder="タイトルを入力">
                </div>
            </div>
            <div class="dev-form-group">
                <label>作品説明</label>
                <input type="text" id="new-prod-desc" class="dev-input" placeholder="説明を入力">
            </div>
            <button id="add-prod-btn" class="btn-secondary" style="margin-top:0.4rem; padding:0.4rem 0.8rem; font-size:0.8rem;">簡易追加する</button>
        </div>
    `;

    const getCustomProducts = () => JSON.parse(localStorage.getItem('custom_products') || '[]');
    const saveCustomProducts = (prods) => localStorage.setItem('custom_products', JSON.stringify(prods));

    const render = () => {
        // カスタム要素を一旦クリアして再描画
        const customs = grid.querySelectorAll('.custom-card');
        customs.forEach(c => c.remove());

        const prods = getCustomProducts();
        prods.forEach((prod, index) => {
            let card;
            
            // ビジュアルスタジオで作成されたカードか判定
            if (prod.studioCard) {
                card = buildStudioCardHTML(prod, 'sakuhinn', index, () => {
                    if (confirm(`「${prod.title}」を削除しますか？`)) {
                        const current = getCustomProducts();
                        current.splice(index, 1);
                        saveCustomProducts(current);
                        render();
                    }
                });
            } else {
                // 従来の簡易カード
                card = document.createElement('div');
                card.className = 'custom-card';
                card.style.cssText = "background: rgba(255,59,59,0.02); border: 1px dashed rgba(255, 59, 59, 0.3); padding: 1.5rem; border-radius: 16px; position: relative; display: flex; flex-direction: column;";
                
                card.innerHTML = `
                    <button class="dev-delete-btn" title="削除" style="position: absolute; right: 1rem; top: 1rem;">🗑️</button>
                    <span style="font-size: 0.8rem; text-transform: uppercase; color: var(--main-red); font-weight: 700;">${escapeHTML(prod.chapter)}</span>
                    <h3 style="margin: 0.5rem 0; font-size: 1.15rem; color:#fff;">${escapeHTML(prod.title)}</h3>
                    <p style="font-size: 0.85rem; color:var(--text-muted); flex: 1; margin-bottom: 0.5rem;">${escapeHTML(prod.desc)}</p>
                    <button class="btn-secondary dl-prod-btn" style="margin-top: 0.8rem; font-size: 0.75rem; padding: 0.35rem 0.7rem;" data-chapter="${escapeHTML(prod.chapter)}" data-title="${escapeHTML(prod.title)}" data-desc="${escapeHTML(prod.desc)}">📥 ダウンロード</button>
                `;

                card.querySelector('.dev-delete-btn').addEventListener('click', () => {
                    if (confirm(`「${prod.title}」を削除しますか？`)) {
                        const current = getCustomProducts();
                        current.splice(index, 1);
                        saveCustomProducts(current);
                        render();
                    }
                });
            }

            grid.appendChild(card);
        });
    };

    document.getElementById('add-prod-btn').addEventListener('click', () => {
        const chapter = document.getElementById('new-prod-chapter').value.trim();
        const title = document.getElementById('new-prod-title').value.trim();
        const desc = document.getElementById('new-prod-desc').value.trim();

        if (!title || !desc) {
            alert('作品タイトルと説明を入力してください！');
            return;
        }

        const prods = getCustomProducts();
        prods.push({
            chapter: chapter || 'NEW CHAPTER',
            title: title,
            desc: desc
        });
        saveCustomProducts(prods);

        // クリア
        document.getElementById('new-prod-chapter').value = '';
        document.getElementById('new-prod-title').value = '';
        document.getElementById('new-prod-desc').value = '';

        render();
    });

    render();
}

// -------------------------------------------------------------
// 2. キャラ一覧 (Chara.html) 管理ロジック
// -------------------------------------------------------------
function setupCharaManager(container) {
    const grid = document.getElementById('chara-grid');
    if (!grid) return;

    // パネルUIの生成
    container.innerHTML = `
        <div class="dev-panel">
            <h3>⚙️ 開発者専用ツール: キャラクターの追加</h3>
            <div style="display:flex; gap:0.6rem; align-items:center; margin-bottom: 0.5rem;">
                <a href="builder.html?context=Chara" style="text-decoration:none;"><button class="btn-primary" style="padding:0.5rem 1rem; font-size:0.8rem;">🎨 ビジュアルスタジオを開いて追加する</button></a>
                <span style="font-size:0.75rem; color:var(--text-muted);">または以下の簡易フォームで追加</span>
            </div>
            <div class="dev-form-grid">
                <div class="dev-form-group" style="grid-column: span 1;">
                    <label>キャラクター名</label>
                    <input type="text" id="new-char-name" class="dev-input" placeholder="名前を入力">
                </div>
                <div class="dev-form-group" style="grid-column: span 1;">
                    <label>詳細リンク先（HTMLファイル名等 / 任意）</label>
                    <input type="text" id="new-char-url" class="dev-input" placeholder="example.html">
                </div>
            </div>
            <button id="add-char-btn" class="btn-secondary" style="margin-top:0.4rem; padding:0.4rem 0.8rem; font-size:0.8rem;">簡易追加する</button>
        </div>
    `;

    const getCustomCharas = () => JSON.parse(localStorage.getItem('custom_characters') || '[]');
    const saveCustomCharas = (chars) => localStorage.setItem('custom_characters', JSON.stringify(chars));

    const render = () => {
        // カスタム要素を一旦クリアして再描画
        const customs = grid.querySelectorAll('.custom-li');
        customs.forEach(c => c.remove());

        const chars = getCustomCharas();
        chars.forEach((char, index) => {
            let li;

            if (char.studioCard) {
                li = buildStudioCardHTML(char, 'Chara', index, () => {
                    if (confirm(`「${char.name}」を削除しますか？`)) {
                        const current = getCustomCharas();
                        current.splice(index, 1);
                        saveCustomCharas(current);
                        render();
                    }
                });
                li.className = 'custom-li studio-rendered-card';
            } else {
                // 従来の簡易キャラ
                li = document.createElement('li');
                li.className = 'custom-li';
                li.style.cssText = "padding: 0; position: relative;";

                const wrapper = document.createElement('div');
                wrapper.style.cssText = "display: flex; align-items: center; justify-content: space-between; padding: 0.9rem; width: 100%; height: 100%; box-sizing: border-box;";

                const link = document.createElement('a');
                link.href = char.url ? char.url : '#';
                link.textContent = char.name;
                link.style.cssText = "text-decoration: none; color: inherit; flex: 1;";
                if (!char.url) {
                    link.addEventListener('click', (e) => e.preventDefault());
                }

                const delBtn = document.createElement('button');
                delBtn.className = 'dev-delete-btn';
                delBtn.textContent = '🗑️';
                delBtn.title = '削除';
                delBtn.style.cssText = "margin-left: 0.5rem; opacity: 0.6; cursor: pointer;";
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (confirm(`「${char.name}」を削除しますか？`)) {
                        const current = getCustomCharas();
                        current.splice(index, 1);
                        saveCustomCharas(current);
                        render();
                    }
                });

                wrapper.appendChild(link);
                wrapper.appendChild(delBtn);
                li.appendChild(wrapper);
            }
            grid.appendChild(li);
        });
    };

    document.getElementById('add-char-btn').addEventListener('click', () => {
        const name = document.getElementById('new-char-name').value.trim();
        let url = document.getElementById('new-char-url').value.trim();

        if (!name) {
            alert('キャラクター名を入力してください！');
            return;
        }

        const chars = getCustomCharas();
        chars.push({
            name: name,
            url: url || ''
        });
        saveCustomCharas(chars);

        // クリア
        document.getElementById('new-char-name').value = '';
        document.getElementById('new-char-url').value = '';

        render();
    });

    render();
}

// -------------------------------------------------------------
// 3. ビジュアルスタジオカード描画 ＆ ブロックプログラム実行エンジン
// -------------------------------------------------------------
function buildStudioCardHTML(item, type, index, deleteCallback) {
    const design = item.studioCard.design;
    const program = item.studioCard.program;
    
    // 背景スタイル
    const bgStyle = design.bgType === 'color' ? design.color1 : `linear-gradient(135deg, ${design.color1}, ${design.color2})`;
    
    // 枠線と丸みと影
    const borderStyle = `${design.border}px solid ${design.borderColor}`;
    const radiusStyle = `${design.radius}px`;
    const shadowStyle = `0 ${design.shadow}px ${design.shadow * 2}px rgba(0,0,0,0.3)`;
    
    const card = document.createElement(type === 'sakuhinn' ? 'div' : 'li');
    card.className = 'custom-card studio-rendered-card';
    card.dataset.index = index;
    
    // インラインスタイル適用
    card.style.cssText = `
        background: ${bgStyle};
        border: ${borderStyle};
        border-radius: ${radiusStyle};
        box-shadow: ${shadowStyle};
        color: ${design.textColor};
        padding: 1.5rem;
        position: relative;
        display: flex;
        flex-direction: column;
        transition: transform 0.2s, box-shadow 0.2s;
        cursor: pointer;
        user-select: none;
    `;
    
    // SVGグラフィック
    let svgHtml = '';
    if (design.svgPreset === 'preset_custom') {
        svgHtml = design.customSvg || '';
    } else {
        const presetsSVG = {
            preset_star: `<svg viewBox="0 0 100 100" style="width: 50px; height: 50px;"><polygon points="50,5 64,36 98,36 70,57 81,91 50,70 19,91 30,57 2,36 36,36" fill="#ffd700" stroke="#ffa500" stroke-width="2"/></svg>`,
            preset_heart: `<svg viewBox="0 0 100 100" style="width: 50px; height: 50px;"><path d="M50,30 C50,30 38,14 22,14 C10,14 2,24 2,36 C2,58 50,90 50,90 C50,90 98,58 98,36 C98,24 90,14 78,14 C62,14 50,30 50,30 Z" fill="#ff3b70" stroke="#b3002d" stroke-width="2"/></svg>`,
            preset_robot: `<svg viewBox="0 0 100 100" style="width: 50px; height: 50px;"><rect x="25" y="30" width="50" height="40" rx="6" fill="#ff3b3b" stroke="#fff" stroke-width="3"/><rect x="35" y="42" width="10" height="10" rx="3" fill="#fff"/><rect x="55" y="42" width="10" height="10" rx="3" fill="#fff"/><circle cx="40" cy="47" r="3" fill="#000"/><circle cx="60" cy="47" r="3" fill="#000"/><rect x="42" y="58" width="16" height="4" fill="#fff"/><line x1="50" y1="30" x2="50" y2="15" stroke="#fff" stroke-width="3"/><circle cx="50" cy="12" r="5" fill="#ffd700"/></svg>`
        };
        svgHtml = presetsSVG[design.svgPreset] || '';
    }

    const userPlan = window.Auth ? window.Auth.getCurrentUserPlan() : 'Guest';
    const deleteBtnHtml = userPlan === 'Developer' ? `<button class="dev-delete-btn" title="削除" style="position: absolute; right: 0.8rem; top: 0.8rem; border:none; background:transparent; cursor:pointer; font-size:0.85rem; color:${design.textColor}; z-index:100; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.5));">🗑️</button>` : '';

    card.innerHTML = `
        ${deleteBtnHtml}
        <div class="card-speech-bubble" style="position: absolute; bottom: 105%; left: 50%; transform: translateX(-50%); background:#fff; color:#000; padding:0.4rem 0.8rem; border-radius:8px; font-size:0.75rem; font-weight:700; box-shadow:0 4px 8px rgba(0,0,0,0.3); opacity:0; transition:opacity 0.2s; pointer-events:none; z-index:99; white-space:pre-wrap; max-width:140px; border:1px solid #ddd;"></div>
        <span style="font-size: 0.75rem; text-transform: uppercase; font-weight: 700; opacity: 0.8; color: ${design.textColor};">STUDIO ITEM</span>
        <h3 style="margin: 0.4rem 0; font-size: 1.1rem; color: ${design.textColor};">${escapeHTML(design.title)}</h3>
        <div style="flex: 1; display:flex; justify-content:center; align-items:center; margin: 0.4rem 0;">${svgHtml}</div>
        <p style="font-size: 0.8rem; opacity: 0.8; margin: 0; line-height: 1.3; color: ${design.textColor};">${escapeHTML(design.desc)}</p>
        ${type === 'sakuhinn' ? `<button class="btn-secondary dl-prod-btn" style="margin-top: 0.8rem; font-size: 0.75rem; padding: 0.35rem 0.7rem; background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.15); color: ${design.textColor};" data-chapter="STUDIO" data-title="${escapeHTML(design.title)}" data-desc="${escapeHTML(design.desc)}">📥 ダウンロード</button>` : ''}
    `;

    if (userPlan === 'Developer') {
        card.querySelector('.dev-delete-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            deleteCallback();
        });
    }

    // Scratchプログラムのバインド (クリック時)
    card.addEventListener('click', () => {
        executeCardProgram(card, program, 'click', item);
    });

    // 🏁が押されたときを模して、ページ表示3秒後に自動実行するイベントトリガー
    setTimeout(() => {
        executeCardProgram(card, program, 'flag', item);
    }, 1000 + (index * 200));

    return card;
}

async function executeCardProgram(cardElement, program, triggerType = 'click', item = null) {
    if (cardElement.dataset.running === 'true') return;
    cardElement.dataset.running = 'true';

    const bubble = cardElement.querySelector('.card-speech-bubble');
    
    let scale = 1;
    let rotation = 0;
    let posX = 0;
    let posY = 0;
    
    // 値ブロック・条件ブロックの再帰的評価
    function evalBlockValue(val) {
        if (typeof val !== 'object' || val === null) {
            return val;
        }
        
        let blockId = null;
        if (typeof val === 'string' && val.startsWith('ws_block_')) {
            blockId = val;
        }
        
        if (blockId) {
            const block = program.find(b => b.id === blockId);
            if (!block) return '';
            
            const cmd = block.cmd;
            const blockVal = block.val;
            
            if (cmd === 'calc_add') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) + (parseFloat(evalBlockValue(block.inputs[1])) || 0);
            } else if (cmd === 'calc_sub') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) - (parseFloat(evalBlockValue(block.inputs[1])) || 0);
            } else if (cmd === 'calc_mul') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) * (parseFloat(evalBlockValue(block.inputs[1])) || 0);
            } else if (cmd === 'calc_div') {
                const d = parseFloat(evalBlockValue(block.inputs[1])) || 0;
                return d === 0 ? 0 : (parseFloat(evalBlockValue(block.inputs[0])) || 0) / d;
            } else if (cmd === 'calc_random') {
                const min = parseFloat(evalBlockValue(block.inputs[0])) || 0;
                const max = parseFloat(evalBlockValue(block.inputs[1])) || 0;
                return Math.floor(Math.random() * (max - min + 1)) + min;
            } else if (cmd === 'compare_gt') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) > (parseFloat(evalBlockValue(block.inputs[1])) || 0);
            } else if (cmd === 'compare_lt') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) < (parseFloat(evalBlockValue(block.inputs[1])) || 0);
            } else if (cmd === 'compare_eq') {
                return String(evalBlockValue(block.inputs[0])) === String(evalBlockValue(block.inputs[1]));
            } else if (cmd === 'calc_and') {
                return Boolean(evalBlockValue(block.inputs[0])) && Boolean(evalBlockValue(block.inputs[1]));
            } else if (cmd === 'calc_or') {
                return Boolean(evalBlockValue(block.inputs[0])) || Boolean(evalBlockValue(block.inputs[1]));
            } else if (cmd === 'calc_not') {
                return !Boolean(evalBlockValue(block.val));
            } else if (cmd === 'calc_join') {
                return String(evalBlockValue(block.inputs[0])) + String(evalBlockValue(block.inputs[1]));
            } else if (cmd === 'calc_letter') {
                const str = String(evalBlockValue(block.inputs[1]));
                const idx = (parseInt(evalBlockValue(block.inputs[0])) || 1) - 1;
                return str.charAt(idx) || '';
            } else if (cmd === 'calc_length') {
                return String(evalBlockValue(block.val)).length;
            } else if (cmd === 'calc_contains') {
                const str = String(evalBlockValue(block.inputs[0]));
                const sub = String(evalBlockValue(block.inputs[1]));
                return str.includes(sub);
            } else if (cmd === 'calc_mod') {
                return (parseFloat(evalBlockValue(block.inputs[0])) || 0) % (parseFloat(evalBlockValue(block.inputs[1])) || 1);
            } else if (cmd === 'calc_round') {
                return Math.round(parseFloat(evalBlockValue(block.val)) || 0);
            } else if (cmd === 'calc_math') {
                const func = Array.isArray(blockVal) ? blockVal[0] : 'abs';
                const x = parseFloat(evalBlockValue(block.val)) || 0;
                switch(func) {
                    case 'abs': return Math.abs(x);
                    case 'floor': return Math.floor(x);
                    case 'ceil': return Math.ceil(x);
                    case 'sqrt': return Math.sqrt(x);
                    case 'sin': return Math.sin(x * Math.PI / 180);
                    case 'cos': return Math.cos(x * Math.PI / 180);
                    case 'tan': return Math.tan(x * Math.PI / 180);
                    case 'log': return Math.log(x);
                    default: return x;
                }
            } else if (cmd === 'key_pressed') {
                const key = blockVal || 'space';
                return window._scratchKeysPressed && window._scratchKeysPressed[key];
            } else if (cmd === 'mouse_x') {
                return window._scratchMouseX || 0;
            } else if (cmd === 'mouse_y') {
                return window._scratchMouseY || 0;
            } else if (cmd === 'mouse_down') {
                return window._scratchMouseDown || false;
            } else if (cmd === 'timer_val') {
                return ((Date.now() - (window._scratchTimerStart || Date.now())) / 1000).toFixed(1);
            } else if (cmd === 'get_var') {
                const varName = Array.isArray(blockVal) ? blockVal[1] : blockVal;
                return window._scratchVars ? window._scratchVars[varName] || 0 : 0;
            } else if (cmd === 'get_list') {
                const listName = Array.isArray(blockVal) ? blockVal[1] : blockVal;
                return window._scratchLists && window._scratchLists[listName] ? window._scratchLists[listName].join(' ') : '';
            } else if (cmd === 'list_len') {
                const listName = Array.isArray(blockVal) ? blockVal[1] : blockVal;
                return window._scratchLists && window._scratchLists[listName] ? window._scratchLists[listName].length : 0;
            } else if (cmd === 'list_contains') {
                const listName = Array.isArray(blockVal) ? blockVal[1] : blockVal;
                const item = evalBlockValue(block.inputs[0]);
                return window._scratchLists && window._scratchLists[listName] ? window._scratchLists[listName].includes(item) : false;
            }
        }
        
        return val;
    }

    // 単一スタックの再帰的実行
    async function executeSingleStack(startBlock) {
        let currentBlock = startBlock;
        while (currentBlock && cardElement.dataset.running === 'true') {
            await executeBlockCommand(currentBlock);
            if (currentBlock.nextBlockId) {
                currentBlock = program.find(b => b.id === currentBlock.nextBlockId);
            } else {
                currentBlock = null;
            }
        }
    }

    // 個別コマンドブロックの実行
    async function executeBlockCommand(block) {
        const cmd = block.cmd;
        
        // 制御ブロックの再帰フロー
        if (cmd === 'forever') {
            while (cardElement.dataset.running === 'true') {
                if (block.innerBlockId) {
                    await executeSingleStack(program.find(b => b.id === block.innerBlockId));
                }
                await new Promise(r => setTimeout(r, 20));
            }
        } else if (cmd === 'repeat_count') {
            const count = parseInt(evalBlockValue(block.val)) || 0;
            for (let i = 0; i < count && cardElement.dataset.running === 'true'; i++) {
                if (block.innerBlockId) {
                    await executeSingleStack(program.find(b => b.id === block.innerBlockId));
                }
                await new Promise(r => setTimeout(r, 20));
            }
        } else if (cmd === 'if_then') {
            const cond = Boolean(evalBlockValue(block.val));
            if (cond && block.innerBlockId) {
                await executeSingleStack(program.find(b => b.id === block.innerBlockId));
            }
        } else if (cmd === 'if_else') {
            const cond = Boolean(evalBlockValue(block.val));
            if (cond) {
                if (block.innerBlockId) await executeSingleStack(program.find(b => b.id === block.innerBlockId));
            } else {
                if (block.elseBlockId) await executeSingleStack(program.find(b => b.id === block.elseBlockId));
            }
        } else if (cmd === 'wait_until') {
            while (!Boolean(evalBlockValue(block.val)) && cardElement.dataset.running === 'true') {
                await new Promise(r => setTimeout(r, 50));
            }
        } else if (cmd === 'repeat_until') {
            while (!Boolean(evalBlockValue(block.val)) && cardElement.dataset.running === 'true') {
                if (block.innerBlockId) {
                    await executeSingleStack(program.find(b => b.id === block.innerBlockId));
                }
                await new Promise(r => setTimeout(r, 20));
            }
        }
        
        // アクションブロックの実行
        else if (cmd === 'say_seconds') {
            const txt = evalBlockValue(Array.isArray(block.val) ? block.val[0] : block.val);
            const sec = parseFloat(evalBlockValue(Array.isArray(block.val) ? block.val[1] : 2)) || 2;
            bubble.textContent = txt;
            bubble.style.opacity = '1';
            await new Promise(r => setTimeout(r, sec * 1000));
            bubble.style.opacity = '0';
        } else if (cmd === 'say_text') {
            bubble.textContent = evalBlockValue(block.val);
            bubble.style.opacity = '1';
        } else if (cmd === 'change_size') {
            scale += (parseFloat(evalBlockValue(block.val)) || 0) / 100;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'set_size') {
            scale = (parseFloat(evalBlockValue(block.val)) || 100) / 100;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'turn_right') {
            rotation += parseFloat(evalBlockValue(block.val)) || 0;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'turn_left') {
            rotation -= parseFloat(evalBlockValue(block.val)) || 0;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'move_steps') {
            const steps = parseFloat(evalBlockValue(block.val)) || 0;
            const rad = ((90 - (rotation + 90)) * Math.PI) / 180;
            posX += steps * Math.cos(rad);
            posY -= steps * Math.sin(rad);
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'goto_pos') {
            posX = parseFloat(evalBlockValue(Array.isArray(block.val) ? block.val[0] : 0)) || 0;
            posY = -parseFloat(evalBlockValue(Array.isArray(block.val) ? block.val[1] : 0)) || 0;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'play_sound') {
            const snd = block.val || 'sound_pip';
            if (snd === 'sound_custom' && item && item.studioCard && item.studioCard.sound && item.studioCard.sound.buffer) {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const soundBufferData = item.studioCard.sound.buffer;
                    const sampleRate = 22050;
                    const floatArray = new Float32Array(soundBufferData);
                    const audioBuffer = audioCtx.createBuffer(1, floatArray.length, sampleRate);
                    audioBuffer.copyToChannel(floatArray, 0);
                    const source = audioCtx.createBufferSource();
                    source.buffer = audioBuffer;
                    source.connect(audioCtx.destination);
                    source.start(0);
                    await new Promise(r => setTimeout(r, (floatArray.length / sampleRate) * 1000));
                } catch(e) {
                    console.error("Failed to play custom sound:", e);
                }
            } else {
                try {
                    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                    const osc = audioCtx.createOscillator();
                    const gainNode = audioCtx.createGain();
                    osc.connect(gainNode);
                    gainNode.connect(audioCtx.destination);
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(440, audioCtx.currentTime);
                    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
                    gainNode.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
                    osc.start();
                    osc.stop(audioCtx.currentTime + 0.3);
                } catch(e) {}
                await new Promise(r => setTimeout(r, 300));
            }
        } else if (cmd === 'goto_random') {
            posX = (Math.random() - 0.5) * 60;
            posY = (Math.random() - 0.5) * 60;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'bounce_on_edge') {
            rotation = (rotation + 180) % 360;
            cardElement.style.transform = `translate(${posX}px, ${posY}px) scale(${scale}) rotate(${rotation}deg)`;
        } else if (cmd === 'wait_seconds') {
            await new Promise(r => setTimeout(r, (parseFloat(evalBlockValue(block.val)) || 1) * 1000));
        } else if (cmd === 'var_set') {
            const varName = Array.isArray(block.val) ? block.val[1] : 'myVar';
            const value = evalBlockValue(block.inputs[0]);
            if (!window._scratchVars) window._scratchVars = {};
            window._scratchVars[varName] = value;
        } else if (cmd === 'var_change') {
            const varName = Array.isArray(block.val) ? block.val[1] : 'myVar';
            const change = parseFloat(evalBlockValue(block.inputs[0])) || 0;
            if (!window._scratchVars) window._scratchVars = {};
            window._scratchVars[varName] = (parseFloat(window._scratchVars[varName]) || 0) + change;
        } else if (cmd === 'list_add') {
            const listName = Array.isArray(block.val) ? block.val[1] : 'myList';
            const itemVal = evalBlockValue(block.inputs[0]);
            if (!window._scratchLists) window._scratchLists = {};
            if (!window._scratchLists[listName]) window._scratchLists[listName] = [];
            window._scratchLists[listName].push(itemVal);
        } else if (cmd === 'list_delete') {
            const listName = Array.isArray(block.val) ? block.val[1] : 'myList';
            const idx = (parseInt(evalBlockValue(block.inputs[0])) || 1) - 1;
            if (window._scratchLists && window._scratchLists[listName]) {
                window._scratchLists[listName].splice(idx, 1);
            }
        } else if (cmd === 'list_clear') {
            const listName = Array.isArray(block.val) ? block.val[1] : 'myList';
            if (!window._scratchLists) window._scratchLists = {};
            window._scratchLists[listName] = [];
        } else if (cmd === 'list_insert') {
            const listName = Array.isArray(block.val) ? block.val[2] : 'myList';
            const idx = (parseInt(evalBlockValue(block.inputs[0])) || 1) - 1;
            const itemVal = evalBlockValue(block.inputs[1]);
            if (!window._scratchLists) window._scratchLists = {};
            if (!window._scratchLists[listName]) window._scratchLists[listName] = [];
            window._scratchLists[listName].splice(idx, 0, itemVal);
        } else if (cmd === 'list_replace') {
            const listName = Array.isArray(block.val) ? block.val[2] : 'myList';
            const idx = (parseInt(evalBlockValue(block.inputs[0])) || 1) - 1;
            const itemVal = evalBlockValue(block.inputs[1]);
            if (window._scratchLists && window._scratchLists[listName]) {
                window._scratchLists[listName][idx] = itemVal;
            }
        }
    }

    // トリガー検索と実行
    const hasIds = program.length > 0 && program[0].id !== undefined;
    if (hasIds) {
        const triggerBlock = program.find(b => 
            (triggerType === 'click' && b.cmd === 'when_sprite_clicked') ||
            (triggerType === 'flag' && b.cmd === 'when_flag_clicked')
        );
        if (triggerBlock && triggerBlock.nextBlockId) {
            const nextBlock = program.find(b => b.id === triggerBlock.nextBlockId);
            if (nextBlock) await executeSingleStack(nextBlock);
        } else if (!triggerBlock && triggerType === 'click' && program.length > 0) {
            const root = program.find(b => !b.parentBlockId && !b.isHat);
            if (root) await executeSingleStack(root);
        }
    } else {
        const hasTrigger = program.some(b => b.cmd === 'when_sprite_clicked' || b.cmd === 'when_flag_clicked');
        let blocksToRun = [];
        if (hasTrigger) {
            let startIdx = -1;
            if (triggerType === 'click') startIdx = program.findIndex(b => b.cmd === 'when_sprite_clicked');
            else if (triggerType === 'flag') startIdx = program.findIndex(b => b.cmd === 'when_flag_clicked');
            
            if (startIdx === -1) {
                cardElement.dataset.running = 'false';
                return;
            }
            blocksToRun = program.slice(startIdx + 1);
        } else {
            if (triggerType !== 'click') {
                cardElement.dataset.running = 'false';
                return;
            }
            blocksToRun = program;
        }

        for (let block of blocksToRun) {
            if (block.cmd.startsWith('when_')) break;
            await executeBlockCommand(block);
        }
    }

    cardElement.dataset.running = 'false';
}

// XSS対策のためのエスケープ処理
function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

document.addEventListener('DOMContentLoaded', () => {
 
  // js-audio クラスの audio 要素を全て取得
  const jsAudios = document.querySelectorAll('.js-audio');
 
  // 上記で取得した各要素を関数 createAudioPlayer() に渡して実行
  jsAudios.forEach((audio) => {
    // 対象の audio 要素をカスタムプレーヤーで表示
    createAudioPlayer(audio);
  });
 
  // id が foo の要素を取得
  const foo = document.getElementById('foo');
  // 関数に渡して実行（引数に背景色とボリュームの初期値を指定）
  createAudioPlayer(foo, 'yellow', 'pink', 0.8);
 
  /* 以下カスタムプレーヤーを表示する関数の定義   */
 
  /**
  * カスタムプレーヤーを表示する関数
  * 別途定義した関数 secToHMS() と updateSlider() が必要
  * @param {HTMLElement}  audio （カスタムプレーヤーで表示する audio 要素 ※必須）
  * @param {String}  bgc スライダー部分のトラックの背景色（省略時は #ccc）
  * @param {String}  color スライダー部分の変化する領域の背景色（省略時は #8ea8f9）
  * @param {Float}  vol 初期ボリューム。0.0〜1.0 の範囲で指定（省略時は 1.0）
  */
  function createAudioPlayer(audio, bgc, color, vol = 1.0) {
 
    // 第1引数の audio が存在しない場合やそれが audio 要素でなければ終了
    if (!audio || audio.tagName !== 'AUDIO') {
      return;
    }
 
    // オーディオプレーヤーをラップする div 要素（ラッパー）を作成
    const audioPlayer = document.createElement('div');
    // クラス属性を付与
    audioPlayer.className = 'audio-player';
    // audio 要素の前にラッパーを挿入
    audio.parentNode.insertBefore(audioPlayer, audio);
    // audio 要素をラッパーに追加
    audioPlayer.appendChild(audio);
 
    // コントロール部分の HTML
    const controls = `<div class="controls">
    <button class="toggle play-btn" type="button" aria-label="Play"></button>
    <div class="time" role="timer">
      <span class="current-time">0:00</span>
    </div>
    <input class="range-slider" type="range" name="seek" value="0" step=".1" aria-label="seek bar">
    <div class="time" role="timer">
      <span class="duration">0:00</span>
    </div>
    <button class="mute volume-btn" type="button" aria-label="Mute"></button>
    <input class="range-slider" type="range" name="vol" min="0.0" max="1.0" value="1.0" step=".1" aria-label="volume bar">
    <button class="loop loop-btn" type="button" aria-label="Loop"></button>
  </div>`;
 
    // コントロール部分を insertAdjacentHTML でラッパーに追加
    audioPlayer.insertAdjacentHTML('afterbegin', controls);
    // audio 要素を非表示に
    audio.controls = false;
 
    // 引数の vol を volume に設定
    audio.volume = vol;
    // iPhone 対策
    audio.preload = 'metadata';
 
    // トグルボタン（再生・停止ボタン）
    const toggleBtn = audioPlayer.querySelector('.toggle');
    // 現在の再生位置（時間）を表示する要素
    const ctSpan = audioPlayer.querySelector('.time .current-time');
    // 現在の再生位置（時間）を hh:mm:ss に変換して表示
    ctSpan.textContent = secToHMS(audio.currentTime);
    // 再生時間を表示する要素
    const durSpan = audioPlayer.querySelector('.time .duration');
 
    // ループボタン
    const loopBtn = audioPlayer.querySelector('.loop');
 
    // ループボタンがクリックされた際の処理
    loopBtn.addEventListener('click', () => {
      if (audio.loop) {
        audio.loop = false;
        loopBtn.classList.remove('looped');
        loopBtn.setAttribute('aria-label', 'Loop');
      } else {
        audio.loop = true;
        loopBtn.classList.add('looped');
        loopBtn.setAttribute('aria-label', 'Unloop');
      }
    });
 
    // 記述されている audio 要素の loop 属性の値をループボタンに反映
    if (!audio.loop) {
      audio.loop = false;
      loopBtn.classList.remove('looped');
      loopBtn.setAttribute('aria-label', 'Loop');
    } else {
      audio.loop = true;
      loopBtn.classList.add('looped');
      loopBtn.setAttribute('aria-label', 'Unloop');
    }
 
    // ボリュームスライダー
    const volumeBar = audioPlayer.querySelector('input[name="vol"]');
    // スライダーの値に現在の volume の値（初期値）を設定
    volumeBar.value = audio.volume;
    // スライダーの値が変更されたら
    volumeBar.addEventListener('input', (e) => {
      // スライダーの値に現在の値を設定
      audio.volume = e.currentTarget.value;
      // ミュート中であればミュートを解除
      if (audio.muted) {
        audio.muted = false;
        muteBtn.classList.remove('muted');
        muteBtn.setAttribute('aria-label', 'Mute');
      }
    });
 
    // ミュートボタン
    const muteBtn = audioPlayer.querySelector('.mute');
 
    // ミュートボタンがクリックされた際の処理
    muteBtn.addEventListener('click', () => {
      // ミュート中であれば
      if (audio.muted) {
        // ミュートを解除
        audio.muted = false;
        // ボリュームバーの位置を更新
        volumeBar.value = audio.volume;
        // ボリュームバーの背景色を更新
        updateSlider(volumeBar, bgc, color);
        // ミュートボタンの背景色を変更
        muteBtn.classList.remove('muted');
        // ミュートボタンの aria-label 属性の値を変更
        muteBtn.setAttribute('aria-label', 'Mute');
      } else {
        // ミュートする
        audio.muted = true;
        // ボリュームバーの位置を0に
        volumeBar.value = 0;
        // ボリュームバーの背景色を更新
        updateSlider(volumeBar, bgc, color);
        muteBtn.classList.add('muted');
        muteBtn.setAttribute('aria-label', 'Unmute');
      }
    });
 
    // 記述されている audio 要素の muted 属性の値を反映
    if (!audio.muted) {
      audio.muted = false;
      volumeBar.value = audio.volume;
      updateSlider(volumeBar, bgc, color);
      muteBtn.classList.remove('muted');
      muteBtn.setAttribute('aria-label', 'Mute');
    } else {
      audio.muted = true;
      volumeBar.value = 0;
      updateSlider(volumeBar, bgc, color);
      muteBtn.classList.add('muted');
      muteBtn.setAttribute('aria-label', 'Unmute');
    }
 
    // ミュート状態の変更を検出
    // 独自コントロールと audio 要素のコントロールを同期するための処理
    audio.addEventListener('volumechange', (e) => {
      // ボリュームが変更されてミュート状態であれば
      if (e.currentTarget.muted) {
        // ボリュームバーの値を0に
        volumeBar.value = 0;
        // ボリュームバーの背景色を更新
        updateSlider(volumeBar, bgc, color);
        muteBtn.classList.add('muted');
        muteBtn.setAttribute('aria-label', 'Unmute');
      } else {
        // ボリュームバーの値を現在の volue の値に
        volumeBar.value = audio.volume;
        // ボリュームバーの背景色を更新
        updateSlider(volumeBar, bgc, color);
        muteBtn.classList.remove('muted');
        muteBtn.setAttribute('aria-label', 'Mute');
      }
    }, false);
 
    // シークバー（再生位置を表すレンジ入力欄のスライダー）
    const seekBar = audioPlayer.querySelector('input[name="seek"]');
    // シークバーの値が変更されたら
    seekBar.addEventListener('input', (e) => {
      //再生位置を変更された値に更新
      audio.currentTime = e.currentTarget.value;
    });
 
    // 再生時間（音声データの長さ）
    let duration;
    // メタデータの読み込みが完了した時点（loadedmetadata）で再生時間を取得
    audio.addEventListener('loadedmetadata', () => {
      duration = audio.duration;
      // 再生時間を hh:mm:ss に変換して表示
      durSpan.textContent = secToHMS(Math.floor(duration));
      // シークバー（レンジ入力欄）の max 属性に再生時間を設定
      seekBar.setAttribute('max', Math.floor(duration));
    });
 
    // currentTime プロパティの値が更新される際のリスナーの登録
    audio.addEventListener('timeupdate', updateTime, false);
    function updateTime() {
      const cTime = audio.currentTime;
      // 現在の再生位置（時間）の表示を更新
      ctSpan.textContent = secToHMS(Math.floor(cTime));
      // シークバーの現在の再生位置を更新
      seekBar.value = cTime;
      // シークバーの塗り色を更新
      updateSlider(seekBar, bgc, color);
    }
 
    // トグルボタンのクリックイベントのリスナーの登録
    toggleBtn.addEventListener('click', togglePlayPause, false);
    function togglePlayPause() {
      // 停止中であれば
      if (audio.paused) {
        // 再生用関数 playAudio() を呼び出す
        playAudio();
      } else {
        // 再生中であれば停止（ボタンのラベルと背景色は pause イベントで変更）
        audio.pause();
      }
    }
 
    // 音声データを再生する関数（Async Function）
    async function playAudio() {
      try {
        // await を指定（Promise が確定するまで待つ）
        await audio.play();
        // Promise が解決されたらボタンの aria-label の値を変更し、クラスを追加
        toggleBtn.classList.add('playing');
        toggleBtn.setAttribute('aria-label', 'Pause');
      } catch (err) {
        // 再生が失敗し、クラスが追加されていればクラスを削除
        toggleBtn.classList.remove('playing');
        // コンソールにエラーを出力
        console.warn(err)
      }
    }
 
    // pause イベントのリスナー（ボタンのラベルと背景色を変更）
    audio.addEventListener('pause', () => {
      toggleBtn.classList.remove('playing');
      toggleBtn.setAttribute('aria-label', 'Play');
    });
 
    // play イベントのリスナー（ボタンのラベルと背景色を変更）
    // 独自コントロールと audio 要素のコントロールを同期するための処理
    audio.addEventListener('play', (e) => {
      toggleBtn.classList.add('playing');
      toggleBtn.setAttribute('aria-label', 'Pause');
    });
 
    // 再生終了時に発火する ended イベントのリスナー登録
    audio.addEventListener('ended', audioEnded, false);
    function audioEnded() {
      toggleBtn.classList.remove('playing');
      toggleBtn.setAttribute('aria-label', 'Play');
      // 再生位置を先頭に戻す場合は以下のコメントを外す
      //audio.currentTime = 0;
    }
 
    // ボリュームと再生位置のレンジスライダー（レンジ入力欄の背景色を設定）を取得
    const rangeSliders = audioPlayer.querySelectorAll('.range-slider');
    // レンジスライダーの input イベントに別途定義した関数 updateSlider を設定
    rangeSliders.forEach((slider) => {
      slider.addEventListener('input', (e) => {
        // 背景色を更新
        updateSlider(e.target, bgc, color);
      });
      // 初期状態に現在の状態での背景色を反映
      updateSlider(slider, bgc, color);
    });
  };
 
  /**
   * 秒数を引数に受け取り hh:mm:ss に変換する関数
   * @param {Number}  seconds 秒数
   */
  function secToHMS(seconds) {
    const hour = Math.floor(seconds / 3600);
    const min = Math.floor(seconds % 3600 / 60);
    const sec = seconds % 60;
    let hh;
    if (hour < 100) {
      hh = (`00${hour}`).slice(-2);
    } else {
      hh = hour;
    }
    const mm = (`00${min}`).slice(-2);
    const ss = (`00${sec}`).slice(-2);
    let time = '';
    if (hour !== 0) {
      time = `${hh}:${mm}:${ss}`;
    } else {
      time = `${mm}:${ss}`;
    }
    return time;
  }
 
  /**
  * レンジスライダーのトラックの塗りの範囲と色を更新する関数
  * @param {HTMLElement}  slider レンジスライダー（input type="range"）
  * @param {String}  bgc ベースとなるトラックの背景色（デフォルト #ccc）
  * @param {String}  color 変化する領域（ツマミの左側）の背景色（デフォルト #8ea8f9）
  */
  function updateSlider(slider, bgc = '#ccc', color = '#8ea8f9') {
    if (!slider.max) {
      slider.max = 100;
    }
    const progress = (slider.value / slider.max) * 100;
    slider.style.background = `linear-gradient(to right, ${color} ${progress}%, ${bgc} ${progress}%)`;
  }
 
  /**
  * プレーヤーが開始されると、他のプレーヤーを一時停止させる関数
  * @param {String}  selector audio 要素の CSS セレクタ名（デフォルト audio 要素）
  */
  function pauseOtherAudioPlayers(selector = 'audio') {
    // ドキュメントの play イベント
    document.addEventListener('play', (e) => {
      // 全ての selector で指定された要素を取得
      const audios = document.querySelectorAll(selector);
      // それぞれの audio 要素で以下を実行
      audios.forEach((audio) => {
        // audio が存在しない場合やそれが audio 要素でなければ終了（audio 要素とは限らない）
        if (!audio || audio.tagName !== 'AUDIO') {
          return;
        }
        // play イベントが発生した要素が自身でなければ停止
        if (audio !== e.target) {
          audio.pause();
        }
      });
    }, true);
  }
 
  //プレーヤーを開始すると、他のプレーヤーを一時停止（不要であれば以下をコメントアウトまたは削除）
  pauseOtherAudioPlayers()
});
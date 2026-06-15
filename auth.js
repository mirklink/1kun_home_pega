// auth.js - アカウント管理・認証制御スクリプト (プラン対応版)

(function () {
    // 1. 初回ロード・アップデート時に開発者ユーザー（Ryuki, Yuuto, Yuto）をDeveloperプランに設定
    function initDefaultUsers() {
        let users = JSON.parse(localStorage.getItem('users_database') || '{}');
        
        const devUsers = ["Ryuki", "Yuuto", "Yuto"];
        devUsers.forEach(username => {
            const existing = users[username] || {};
            const password = (typeof existing === 'object') ? existing.password : (existing || username + "1234");
            
            users[username] = {
                password: password,
                plan: "Developer",
                nickname: existing.nickname || username,
                icon: existing.icon || "preset1",
                bio: existing.bio || ""
            };
        });

        localStorage.setItem('users_database', JSON.stringify(users));
    }

    initDefaultUsers();

    // 2. 認証用グローバルAPI定義
    window.Auth = {
        // ログイン処理
        login: function (username, password) {
            const users = JSON.parse(localStorage.getItem('users_database') || '{}');
            const user = users[username];
            
            if (user) {
                const userPassword = (typeof user === 'object') ? user.password : user;
                const userPlan = (typeof user === 'object') ? user.plan : 'Free';
                
                if (userPassword === password) {
                    sessionStorage.setItem('currentUser', username);
                    sessionStorage.setItem('currentUserPlan', userPlan);
                    return { success: true };
                }
            }
            return { success: false, message: 'ユーザー名またはパスワードが違います。' };
        },

        // 新規登録処理
        register: function (username, password) {
            if (!username || !password) {
                return { success: false, message: 'ユーザー名とパスワードを入力してください。' };
            }
            const users = JSON.parse(localStorage.getItem('users_database') || '{}');
            if (users[username]) {
                return { success: false, message: 'このユーザー名は既に使われています。' };
            }
            // 新規一般ユーザーはデフォルトで「Free」プラン
            users[username] = { 
                password: password, 
                plan: 'Free',
                nickname: username,
                icon: 'preset1', // デフォルトアイコン
                bio: ''
            };
            localStorage.setItem('users_database', JSON.stringify(users));
            return { success: true };
        },

        // ログアウト処理
        logout: function () {
            sessionStorage.removeItem('currentUser');
            sessionStorage.removeItem('currentUserPlan');
            window.location.reload();
        },

        // ログインユーザー名取得
        getCurrentUser: function () {
            return sessionStorage.getItem('currentUser') || 'ゲスト';
        },

        // 現在のユーザープランを取得 (Guest, Free, Plus, Pro, Asomi, Developer)
        getCurrentUserPlan: function () {
            if (!sessionStorage.getItem('currentUser')) {
                return 'Guest';
            }
            return sessionStorage.getItem('currentUserPlan') || 'Free';
        },

        // ログイン状態かチェック
        isLoggedIn: function () {
            return sessionStorage.getItem('currentUser') !== null;
        },

        // ユーザープロファイルの取得
        getUserProfile: function (username) {
            const users = JSON.parse(localStorage.getItem('users_database') || '{}');
            const user = users[username] || {};
            return {
                nickname: user.nickname || username,
                icon: user.icon || 'preset1',
                bio: user.bio || '',
                plan: user.plan || 'Free'
            };
        },

        // ユーザープロファイルの更新
        updateUserProfile: function (username, data) {
            const users = JSON.parse(localStorage.getItem('users_database') || '{}');
            if (users[username]) {
                if (typeof users[username] !== 'object') {
                    users[username] = { password: users[username] };
                }
                users[username].nickname = data.nickname || username;
                users[username].icon = data.icon || 'preset1';
                users[username].bio = data.bio || '';
                localStorage.setItem('users_database', JSON.stringify(users));
                return true;
            }
            return false;
        }
    };

    // 3. アプリケーション共通のプリセットアイコン（SVG文字列）
    window.Auth.presets = {
        preset1: `<svg viewBox="0 0 100 100" class="avatar-svg"><circle cx="50" cy="50" r="48" fill="#ff3b3b"/><text x="50" y="65" font-family="Inter, sans-serif" font-weight="900" font-size="45" fill="#fff" text-anchor="middle">1</text></svg>`,
        preset2: `<svg viewBox="0 0 100 100" class="avatar-svg"><circle cx="50" cy="50" r="48" fill="#00c3ff"/><text x="50" y="65" font-family="Inter, sans-serif" font-weight="900" font-size="45" fill="#fff" text-anchor="middle">2</text></svg>`,
        preset3: `<svg viewBox="0 0 100 100" class="avatar-svg"><circle cx="50" cy="50" r="48" fill="#ff6aac"/><text x="50" y="65" font-family="Inter, sans-serif" font-weight="900" font-size="45" fill="#fff" text-anchor="middle">3</text></svg>`,
        preset4: `<svg viewBox="0 0 100 100" class="avatar-svg"><circle cx="50" cy="50" r="48" fill="#b366ff"/><text x="50" y="65" font-family="Inter, sans-serif" font-weight="900" font-size="45" fill="#fff" text-anchor="middle">★</text></svg>`,
    };

    // 4. 各ページのヘッダーにログイン情報を自動で挿入するヘルパー
    window.addEventListener('DOMContentLoaded', () => {
        // XSSエスケープヘルパー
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

        const currentPage = window.location.pathname.split('/').pop();
        if (currentPage === 'login.html') return;

        const banner = document.querySelector('.site-banner');
        if (banner) {
            // ナビゲーションリンクエリアを取得または作成
            let navLinks = banner.querySelector('.nav-links');
            if (!navLinks) {
                navLinks = document.createElement('nav');
                navLinks.className = 'nav-links';
                banner.appendChild(navLinks);
            }

            // ユーザー情報表示用コンテナ
            const userStatus = document.createElement('div');
            userStatus.className = 'user-status';
            
            const isLoggedIn = window.Auth.isLoggedIn();
            const username = window.Auth.getCurrentUser();
            const planName = window.Auth.getCurrentUserPlan();
            const profile = isLoggedIn ? window.Auth.getUserProfile(username) : { nickname: 'ゲスト', icon: 'preset1' };

            let badgeColor = 'var(--text-muted)';
            if (planName === 'Developer') badgeColor = '#ffb300'; // ゴールド（開発者）
            else if (planName === 'Asomi') badgeColor = '#ff3b3b'; // レッド
            else if (planName === 'Plus') badgeColor = '#ff6aac'; // ピンク
            else if (planName === 'Pro') badgeColor = '#b366ff'; // パープル
            else if (planName === 'Free') badgeColor = '#00c3ff'; // ブルー

            // アバター画像/SVGの取得
            let avatarHtml = '';
            if (profile.icon && profile.icon.startsWith('data:image')) {
                avatarHtml = `<img src="${profile.icon}" class="header-avatar" style="width: 24px; height: 24px; border-radius: 50%; object-fit: cover;">`;
            } else {
                const svgStr = window.Auth.presets[profile.icon] || window.Auth.presets.preset1;
                avatarHtml = `<div class="header-avatar" style="width: 24px; height: 24px; border-radius: 50%; overflow: hidden; display: inline-flex;">${svgStr}</div>`;
            }

            if (isLoggedIn) {
                userStatus.innerHTML = `
                    <div class="user-profile-trigger" style="display:flex; align-items:center; gap:0.4rem; cursor:pointer;" title="アカウント設定">
                        ${avatarHtml}
                        <span class="user-name">👤 ${escapeHTML(profile.nickname)} <span style="font-size:0.75rem; color:${badgeColor}; font-weight:800;">[${planName}]</span></span>
                    </div>
                    <button onclick="window.Auth.logout()" class="btn-secondary btn-sm" style="padding: 0.4rem 0.8rem; font-size: 0.8rem; margin-left: 0.5rem;">ログアウト</button>
                `;
            } else {
                userStatus.innerHTML = `
                    <div style="display:flex; align-items:center; gap:0.4rem; opacity:0.75;">
                        ${avatarHtml}
                        <span class="user-name">👤 ゲスト <span style="font-size:0.75rem; color:${badgeColor}; font-weight:800;">[Guest]</span></span>
                    </div>
                    <a href="login.html" style="text-decoration:none; margin-left:0.5rem;"><button class="btn-primary" style="padding: 0.4rem 0.8rem; font-size: 0.8rem;">ログイン</button></a>
                `;
            }
            
            navLinks.insertBefore(userStatus, navLinks.firstChild);

            // アカウント設定モーダルを開くイベントを登録
            if (isLoggedIn) {
                const trigger = userStatus.querySelector('.user-profile-trigger');
                if (trigger) {
                    trigger.addEventListener('click', () => {
                        openAccountSettingsModal(username);
                    });
                }
            }
        }

        // -------------------------------------------------------------
        // アカウント設定モーダルのインジェクションと制御
        // -------------------------------------------------------------
        function openAccountSettingsModal(username) {
            let modal = document.getElementById('account-settings-modal');
            if (!modal) {
                // モーダルHTMLを生成してbodyに追加
                modal = document.createElement('div');
                modal.id = 'account-settings-modal';
                modal.className = 'modal-backdrop';
                modal.innerHTML = `
                    <div class="modal-card" style="max-width: 450px;">
                        <h2 style="font-size: 1.25rem; border-bottom: 1px solid var(--border); padding-bottom: 0.5rem; margin-bottom: 0.5rem;">👤 アカウント設定</h2>
                        <div class="input-group">
                            <label>ユーザー名 (変更不可)</label>
                            <input type="text" class="text-input" value="${escapeHTML(username)}" readonly style="opacity:0.6; cursor:not-allowed;">
                        </div>
                        <div class="input-group">
                            <label>現在のプラン</label>
                            <span id="settings-plan-badge" style="font-weight: 800; font-size:0.85rem;">-</span>
                        </div>
                        <div class="input-group">
                            <label>表示ニックネーム</label>
                            <input type="text" id="settings-nickname" class="text-input" placeholder="表示名を入力">
                        </div>
                        <div class="input-group">
                            <label>アバターアイコンの選択</label>
                            <div class="preset-avatars-grid" style="display:flex; gap:0.5rem; margin-top:0.3rem;">
                                <div class="preset-avatar-opt" data-preset="preset1" style="width: 40px; height: 40px; border-radius: 50%; cursor:pointer; border:2px solid transparent;">${window.Auth.presets.preset1}</div>
                                <div class="preset-avatar-opt" data-preset="preset2" style="width: 40px; height: 40px; border-radius: 50%; cursor:pointer; border:2px solid transparent;">${window.Auth.presets.preset2}</div>
                                <div class="preset-avatar-opt" data-preset="preset3" style="width: 40px; height: 40px; border-radius: 50%; cursor:pointer; border:2px solid transparent;">${window.Auth.presets.preset3}</div>
                                <div class="preset-avatar-opt" data-preset="preset4" style="width: 40px; height: 40px; border-radius: 50%; cursor:pointer; border:2px solid transparent;">${window.Auth.presets.preset4}</div>
                            </div>
                            <div style="margin-top: 0.6rem; border: 1px dashed var(--border); border-radius: 8px; padding: 0.8rem; text-align: center; background: rgba(0,0,0,0.2); position:relative;">
                                <span style="font-size:0.75rem; color:var(--text-muted);">または画像をアップロード</span>
                                <input type="file" id="settings-avatar-file" accept="image/*" style="opacity:0; position:absolute; inset:0; cursor:pointer; width:100%; height:100%;">
                                <div id="avatar-file-name" style="font-size:0.75rem; color:var(--accent-pink); margin-top:0.2rem; word-break:break-all;"></div>
                            </div>
                        </div>
                        <div class="input-group">
                            <label>自己紹介 (バイオ)</label>
                            <textarea id="settings-bio" class="text-input" rows="3" style="resize:none; font-family:inherit; font-size:0.85rem;" placeholder="自己紹介を書いてね"></textarea>
                        </div>
                        <div style="display:flex; justify-content:flex-end; gap:0.6rem; margin-top:0.8rem;">
                            <button id="close-account-settings" class="btn-secondary" style="padding:0.5rem 1rem; font-size:0.85rem;">キャンセル</button>
                            <button id="save-account-settings" class="btn-primary" style="padding:0.5rem 1rem; font-size:0.85rem;">保存する</button>
                        </div>
                    </div>
                `;
                document.body.appendChild(modal);

                // イベント登録
                document.getElementById('close-account-settings').addEventListener('click', () => {
                    modal.classList.remove('active');
                });

                // プリセットアイコン選択
                const presetOpts = modal.querySelectorAll('.preset-avatar-opt');
                presetOpts.forEach(opt => {
                    opt.addEventListener('click', () => {
                        presetOpts.forEach(o => o.style.borderColor = 'transparent');
                        opt.style.borderColor = 'var(--main-red)';
                        opt.dataset.selected = 'true';
                        // ファイル選択をリセット
                        document.getElementById('settings-avatar-file').value = '';
                        document.getElementById('avatar-file-name').textContent = '';
                        modal.dataset.selectedIconType = 'preset';
                        modal.dataset.selectedIconValue = opt.dataset.preset;
                    });
                });

                // カスタムファイル選択
                document.getElementById('settings-avatar-file').addEventListener('change', (e) => {
                    const file = e.target.files[0];
                    if (file) {
                        if (file.size > 200 * 1024) { // 200KB制限（localStorage負荷軽減用）
                            alert('画像サイズは200KB以下にしてください。');
                            e.target.value = '';
                            return;
                        }
                        const reader = new FileReader();
                        reader.onload = function(evt) {
                            presetOpts.forEach(o => o.style.borderColor = 'transparent');
                            modal.dataset.selectedIconType = 'file';
                            modal.dataset.selectedIconValue = evt.target.result;
                            document.getElementById('avatar-file-name').textContent = `選択中: ${file.name}`;
                        };
                        reader.readAsDataURL(file);
                    }
                });

                // 保存処理
                document.getElementById('save-account-settings').addEventListener('click', () => {
                    const nickname = document.getElementById('settings-nickname').value.trim() || username;
                    const bio = document.getElementById('settings-bio').value.trim();
                    let icon = modal.dataset.selectedIconValue || 'preset1';

                    window.Auth.updateUserProfile(username, {
                        nickname: nickname,
                        bio: bio,
                        icon: icon
                    });

                    alert('アカウント設定を保存したよ！');
                    modal.classList.remove('active');
                    window.location.reload();
                });
            }

            // 現在のプロファイル情報をロードして表示
            const profile = window.Auth.getUserProfile(username);
            document.getElementById('settings-nickname').value = profile.nickname;
            document.getElementById('settings-bio').value = profile.bio;
            document.getElementById('settings-plan-badge').textContent = profile.plan;
            
            // 現在のプランに応じたバッジ色
            const planBadge = document.getElementById('settings-plan-badge');
            if (profile.plan === 'Developer') planBadge.style.color = '#ffb300';
            else if (profile.plan === 'Asomi') planBadge.style.color = '#ff3b3b';
            else if (profile.plan === 'Pro') planBadge.style.color = '#b366ff';
            else if (profile.plan === 'Plus') planBadge.style.color = '#ff6aac';
            else planBadge.style.color = '#00c3ff';

            // 選択済みのアイコン状態をUIに反映
            const presetOpts = modal.querySelectorAll('.preset-avatar-opt');
            presetOpts.forEach(o => o.style.borderColor = 'transparent');
            document.getElementById('avatar-file-name').textContent = '';
            
            if (profile.icon.startsWith('data:image')) {
                modal.dataset.selectedIconType = 'file';
                modal.dataset.selectedIconValue = profile.icon;
                document.getElementById('avatar-file-name').textContent = 'カスタム画像設定中';
            } else {
                modal.dataset.selectedIconType = 'preset';
                modal.dataset.selectedIconValue = profile.icon;
                const activeOpt = modal.querySelector(`.preset-avatar-opt[data-preset="${profile.icon}"]`);
                if (activeOpt) {
                    activeOpt.style.borderColor = 'var(--main-red)';
                }
            }

            modal.classList.add('active');
        }
    });
})();


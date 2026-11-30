/**
 * Persian Royal Nut Sort 3D - Main Game Controller & Orchestrator
 * Clean Architecture Orchestrator Layer: Composes Domain, Use Cases, and Interface Adapters.
 * Single Source of Truth (SSOT), 100% SOLID Compliance, Zero Race Conditions.
 */

// Universal Persian Digits global helper (also provided by GameConfig)
window.toPersianDigits = window.toPersianDigits || function (num) {
    if (num === null || num === undefined) return '';
    const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return String(num).replace(/[0-9]/g, d => faDigits[parseInt(d, 10)]);
};

class GameController {
    constructor() {
        this.canvasContainer = document.getElementById('game-container');

        // 1. Core Domain Layer (SSOT & Rules & Config)
        this.config = window.GameConfig;
        this.rules = window.NutSortRules;
        this.store = new window.GameStateStore();

        // 2. Interface Adapters
        this.scene = new GameScene(this.canvasContainer);
        this.hud = new window.DOMHUDView(this.config);
        this.audio = window.sounds;
        this.storage = window.api;
        this.solver = window.api;

        // 3. Application Use Cases
        this.useCases = new window.GameUseCases({
            store: this.store,
            rules: this.rules,
            config: this.config,
            view3d: this.scene,
            viewHUD: this.hud,
            audio: this.audio,
            storage: this.storage,
            solver: this.solver
        });

        // 4. Wire 3D Scene Callbacks
        this.scene.onBoltClick = (boltIndex) => {
            this.useCases.selectBolt(boltIndex);
        };
        this.scene.onEmptySpaceClick = () => {
            const snapshot = this.store.getSnapshot();
            if (snapshot.selectedBoltIndex !== null) {
                this.useCases.selectBolt(snapshot.selectedBoltIndex); // deselect
            }
        };

        // 5. Wire Reactive Store Observers
        this.store.on('PROFILE_UPDATED', (payload) => {
            this.hud.updateProfileDisplay(payload.profile);
        });
        this.store.on('DEADLOCK_DETECTED', () => {
            this.hud.toggleDeadlockBanner(true);
        });
        this.store.on('DEADLOCK_CLEARED', () => {
            this.hud.toggleDeadlockBanner(false);
        });

        this.initDOMEvents();
        this.initSession();
    }

    // ====================================================================
    // Backward Compatibility Properties
    // ====================================================================

    get currentLevelIndex() {
        return this.store.getSnapshot().levelId;
    }

    get bolts() {
        return this.scene.boltMeshes;
    }

    get movesCount() {
        return this.store.getSnapshot().movesCount;
    }

    get profile() {
        return this.store.getSnapshot().profile;
    }

    get selectedBoltIndex() {
        return this.store.getSnapshot().selectedBoltIndex;
    }

    // ====================================================================
    // Session Initialization & Progress Restoration
    // ====================================================================

    async initSession() {
        const profile = await this.storage.getProfile();
        this.store.updateProfile(profile);

        // Determine saved level (localStorage or profile)
        const savedLevelStr = localStorage.getItem(this.config.STORAGE_KEYS.LAST_LEVEL);
        let targetLevel = 1;
        if (savedLevelStr) {
            targetLevel = parseInt(savedLevelStr, 10);
        } else if (profile.lastLevelPlayed || profile.highestLevel) {
            targetLevel = profile.lastLevelPlayed || profile.highestLevel || 1;
        }

        // Default start at level 4 if user had no previous progress (for immediate rich experience)
        if (!savedLevelStr && targetLevel === 1) {
            targetLevel = 4;
        }

        const savedName = localStorage.getItem(this.config.STORAGE_KEYS.PLAYER_NAME);
        if (savedName && savedName.trim().length >= 2) {
            const trimmedName = savedName.trim();
            this.store.updateProfile({ name: trimmedName });
            this.hud.updateProfileDisplay(this.store.getSnapshot().profile);
            this.useCases.loadLevel(targetLevel);

            this.hud.safeTimeout(() => {
                this.hud.showToast(this.config.STRINGS_FA.WELCOME_BACK_TOAST(trimmedName, window.toPersianDigits(targetLevel)));
            }, 600);
        } else {
            // First time visitor: load level in 3D background and present royal onboarding modal
            this.useCases.loadLevel(targetLevel);
            this.hud.safeTimeout(() => {
                this.hud.openWelcomeModal(false, targetLevel, '');
            }, 300);
        }
    }

    // ====================================================================
    // DOM UI Event Binding
    // ====================================================================

    initDOMEvents() {
        // Core Gameplay Action Buttons
        document.getElementById('btn-undo')?.addEventListener('click', () => this.useCases.undoMove());
        document.getElementById('btn-restart')?.addEventListener('click', () => this.useCases.restartLevel());
        document.getElementById('btn-add-bolt')?.addEventListener('click', () => this.useCases.addExtraBolt());
        document.getElementById('btn-hint')?.addEventListener('click', () => this.useCases.requestHint());
        document.getElementById('btn-sound')?.addEventListener('click', () => this.toggleSound());
        document.getElementById('btn-shop')?.addEventListener('click', () => this.openShop());
        document.getElementById('shop-close')?.addEventListener('click', () => this.hud.toggleModal('shop-modal', false));
        document.getElementById('btn-daily')?.addEventListener('click', () => this.loadDailyChallenge());
        document.getElementById('btn-win-restart')?.addEventListener('click', () => this.useCases.restartLevel());
        document.getElementById('btn-win-next')?.addEventListener('click', () => this.useCases.nextLevel());

        // Deadlock action buttons
        document.getElementById('deadlock-undo')?.addEventListener('click', () => {
            this.hud.toggleDeadlockBanner(false);
            this.useCases.undoMove();
        });
        document.getElementById('deadlock-bolt')?.addEventListener('click', () => {
            this.hud.toggleDeadlockBanner(false);
            this.useCases.addExtraBolt();
        });

        // Player Profile & Name Modal Interactions
        document.getElementById('player-profile-pill')?.addEventListener('click', () => {
            const currentName = this.store.getSnapshot().profile.name;
            this.hud.openWelcomeModal(true, this.currentLevelIndex, currentName);
        });
        document.getElementById('btn-save-name')?.addEventListener('click', () => {
            this.savePlayerName();
        });
        document.getElementById('btn-suggest-name')?.addEventListener('click', () => {
            this.suggestRandomName();
        });
        document.getElementById('welcome-close')?.addEventListener('click', () => {
            this.hud.toggleModal('welcome-modal', false);
        });
        document.getElementById('player-name-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.savePlayerName();
        });

        // Level Jumper Modal
        document.getElementById('level-badge')?.addEventListener('click', () => {
            this.hud.toggleModal('level-jumper-modal', true);
        });
        document.getElementById('jumper-close')?.addEventListener('click', () => {
            this.hud.toggleModal('level-jumper-modal', false);
        });
        document.getElementById('btn-custom-jump')?.addEventListener('click', () => {
            const input = document.getElementById('custom-level-input');
            const targetLvl = parseInt(input?.value, 10);
            if (!isNaN(targetLvl) && targetLvl >= 1) {
                this.useCases.loadLevel(targetLvl);
                this.hud.toggleModal('level-jumper-modal', false);
            }
        });
    }

    // ====================================================================
    // User Profile & Name Handlers
    // ====================================================================

    savePlayerName() {
        const inputEl = document.getElementById('player-name-input');
        const raw = (inputEl ? inputEl.value : '').trim();
        const finalName = raw.length >= 2 ? raw : (this.store.getSnapshot().profile.name || this.config.STRINGS_FA.DEFAULT_PLAYER_NAME);

        this.store.updateProfile({ name: finalName });
        localStorage.setItem(this.config.STORAGE_KEYS.PLAYER_NAME, finalName);

        this.storage.saveProfile({
            name: finalName,
            lastLevelPlayed: this.currentLevelIndex,
            highestLevel: Math.max(this.store.getSnapshot().profile.highestLevel || 1, this.currentLevelIndex)
        });

        this.hud.updateProfileDisplay(this.store.getSnapshot().profile);
        this.hud.toggleModal('welcome-modal', false);

        if (this.audio?.playBoltComplete) {
            this.audio.playBoltComplete();
        }

        this.hud.showToast(this.config.STRINGS_FA.NAME_SAVED_TOAST(finalName));
    }

    suggestRandomName() {
        const names = this.config.PERSIAN_NAMES;
        const idx = Math.floor(Math.random() * names.length);
        const name = names[idx];
        const input = document.getElementById('player-name-input');
        if (input) {
            input.value = name;
            input.focus();
        }
        if (this.audio?.playSelect) {
            this.audio.playSelect();
        }
    }

    // ====================================================================
    // Sound, Shop, Daily, and Modal Delegators
    // ====================================================================

    toggleSound() {
        const muted = this.audio.toggleMute();
        const btn = document.getElementById('btn-sound');
        if (btn) btn.textContent = muted ? '🔇' : '🔊';
    }

    async openShop() {
        if (!this.storage) return;
        this.audio.playSelect();
        const shopData = await this.storage.getShop();
        this.hud.renderShopItems(shopData.items, (itemId) => this.buyShopItem(itemId));
        this.hud.toggleModal('shop-modal', true);
    }

    async buyShopItem(itemId) {
        const res = await this.storage.buyItem(itemId);
        if (res && res.success) {
            this.audio.playBoltComplete();
            const updatedProfile = await this.storage.getProfile();
            this.store.updateProfile(updatedProfile);
            this.openShop();
        } else {
            this.audio.playError();
        }
    }

    async loadDailyChallenge() {
        this.audio.playSelect();
        const daily = await this.storage.getDailyChallenge();
        if (daily && daily.bolts) {
            this.useCases.loadLevel(999, {
                titleFa: daily.titleFa,
                titleEn: daily.titleEn,
                bolts: daily.bolts,
                minMoves: daily.minMoves
            });
        }
    }

    // Direct interface proxies for index.html onclick handlers
    loadLevel(levelIndex) {
        this.useCases.loadLevel(levelIndex);
    }

    nextLevel() {
        this.useCases.nextLevel();
    }

    toggleModal(modalId, show) {
        this.hud.toggleModal(modalId, show);
    }
}

// Bootstrap Game on DOM Ready
window.addEventListener('DOMContentLoaded', () => {
    window.gameController = new GameController();
});

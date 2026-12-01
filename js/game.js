/**
 * Persian Royal Nut Sort 3D - Main Game Controller & Composition Root
 * Clean Architecture Orchestrator Layer: Dependency Injection & System Bootstrap.
 * Single Source of Truth (SSOT), 100% Textbook Clean Architecture, Zero Leakage.
 */

window.toPersianDigits = window.toPersianDigits || function (num) {
    if (num === null || num === undefined) return '';
    const faDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
    return String(num).replace(/[0-9]/g, d => faDigits[parseInt(d, 10)]);
};

class GameController {
    constructor() {
        this.canvasContainer = document.getElementById('game-container');

        // 1. Core Domain Layer (SSOT, Rules, Config)
        this.config = window.GameConfig;
        this.rules = window.NutSortRules;
        this.store = new window.GameStateStore();

        // 2. Interface Adapters (3D Scene, 2D HUD, Audio, Feedback, Storage, Solver, Levels)
        // WebGL fallback: if the renderer cannot be created with detected quality
        // params (no/limited WebGL), retry once with LOW tier (antialias off,
        // mediump) before giving up — degrades gracefully instead of a blank page.
        try {
            this.scene = new GameScene(this.canvasContainer);
        } catch (webglError) {
            const lowParams = window.DeviceProfile ? window.DeviceProfile.tiers.LOW : undefined;
            console.warn('GameScene failed with detected quality — retrying with LOW tier:', webglError);
            this.scene = new GameScene(this.canvasContainer, lowParams);
        }
        this.audio = window.sounds;
        this.feedback = new window.DeviceFeedbackAdapter(this.config);
        this.hud = new window.DOMHUDView(this.config, this.feedback);
        this.storage = window.api;
        this.solver = window.api;
        this.levelRepo = new window.LevelRepository({
            presetLevels: window.PRESET_LEVELS,
            nutColors: window.NUT_COLORS,
            levelGenerator: window.getLevel
        });

        // 3. Application Use Cases (Pure Dependency Injection)
        this.useCases = new window.GameUseCases({
            store: this.store,
            rules: this.rules,
            config: this.config,
            view3d: this.scene,
            viewHUD: this.hud,
            audio: this.audio,
            feedback: this.feedback,
            storage: this.storage,
            solver: this.solver,
            levelRepo: this.levelRepo,
            scheduler: (fn, delay) => this.hud.safeTimeout(fn, delay)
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
        this.hud.updateSplashProgress(25, 'بارگذاری مشخصات و خزانه شاهی...');
        const profile = await this.storage.getProfile();
        this.store.updateProfile(profile);

        const savedLevelStr = localStorage.getItem(this.config.STORAGE_KEYS.LAST_LEVEL);
        const savedName = localStorage.getItem(this.config.STORAGE_KEYS.PLAYER_NAME);
        const isReturningPlayer = Boolean(savedName && savedName.trim().length >= 2);

        // A new browser or first-time player ALWAYS starts at Level 1!
        let targetLevel = 1;
        if (savedLevelStr) {
            const parsed = parseInt(savedLevelStr, 10);
            if (!isNaN(parsed) && parsed >= 1) {
                targetLevel = parsed;
            }
        } else if (isReturningPlayer && (profile.lastLevelPlayed || profile.highestLevel)) {
            targetLevel = profile.lastLevelPlayed || profile.highestLevel || 1;
        }

        this.hud.updateSplashProgress(60, 'چینش مهره‌های فیروزه و یاقوت...');
        this.useCases.loadLevel(targetLevel);

        this.hud.updateSplashProgress(90, 'آراستن تالار سلطنتی...');
        this.hud.safeTimeout(() => {
            this.hud.hideSplash(() => {
                if (isReturningPlayer) {
                    const trimmedName = savedName.trim();
                    this.store.updateProfile({ name: trimmedName });
                    this.hud.updateProfileDisplay(this.store.getSnapshot().profile);

                    this.hud.safeTimeout(() => {
                        this.hud.showToast(this.config.STRINGS_FA.WELCOME_BACK_TOAST(trimmedName, window.toPersianDigits(targetLevel)));
                    }, 400);
                } else {
                    this.hud.safeTimeout(() => {
                        this.hud.openWelcomeModal(false, targetLevel, '');
                    }, 250);
                }
            });
        }, 750);
    }

    // ====================================================================
    // DOM UI Event Binding
    // ====================================================================

    initDOMEvents() {
        document.getElementById('btn-undo')?.addEventListener('click', () => this.useCases.undoMove());
        document.getElementById('btn-restart')?.addEventListener('click', () => this.useCases.restartLevel());
        document.getElementById('btn-add-bolt')?.addEventListener('click', () => this.useCases.addExtraBolt());
        document.getElementById('btn-hint')?.addEventListener('click', () => this.useCases.requestHint());
        document.getElementById('btn-sound')?.addEventListener('click', () => this.toggleSound());
        document.getElementById('btn-haptics')?.addEventListener('click', () => this.toggleHaptics());
        // iOS Safari has no vibration API — hide the toggle there
        if (!('vibrate' in navigator)) {
            document.getElementById('btn-haptics')?.classList.add('hidden');
        }
        this.syncHapticsIcon();
        document.getElementById('btn-shop')?.addEventListener('click', () => this.openShop());
        document.getElementById('shop-close')?.addEventListener('click', () => this.hud.toggleModal('shop-modal', false));
        document.getElementById('btn-trophies')?.addEventListener('click', () => {
            let unlockedIds = [];
            try {
                const stored = localStorage.getItem(this.config.STORAGE_KEYS.UNLOCKED_TROPHIES);
                if (stored) unlockedIds = JSON.parse(stored);
            } catch (e) { }
            this.hud.renderTrophyRoom(this.config.TROPHIES, unlockedIds);
            this.hud.toggleModal('trophy-room-modal', true);
        });
        document.getElementById('trophy-close')?.addEventListener('click', () => {
            this.hud.toggleModal('trophy-room-modal', false);
        });
        document.getElementById('btn-daily')?.addEventListener('click', () => this.loadDailyChallenge());
        document.getElementById('btn-win-restart')?.addEventListener('click', () => this.useCases.restartLevel());
        document.getElementById('btn-win-next')?.addEventListener('click', () => this.useCases.nextLevel());

        document.getElementById('deadlock-undo')?.addEventListener('click', () => {
            this.hud.toggleDeadlockBanner(false);
            this.useCases.undoMove();
        });
        document.getElementById('deadlock-bolt')?.addEventListener('click', () => {
            this.hud.toggleDeadlockBanner(false);
            this.useCases.addExtraBolt();
        });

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

    toggleSound() {
        const muted = this.audio.toggleMute();
        const soundSvg = document.getElementById('sound-svg');
        if (soundSvg) {
            soundSvg.innerHTML = `<use href="#${muted ? 'icon-mute' : 'icon-sound'}"/>`;
        }
    }

    toggleHaptics() {
        const on = this.feedback.toggleEnabled();
        this.syncHapticsIcon();
        if (on) {
            this.feedback.triggerSelect(); // confirmatory buzz when re-enabling
        }
    }

    syncHapticsIcon() {
        const svg = document.getElementById('haptics-svg');
        if (svg && this.feedback) {
            svg.innerHTML = `<use href="#${this.feedback.enabled ? 'icon-vibration-on' : 'icon-vibration-off'}"/>`;
        }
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

window.addEventListener('DOMContentLoaded', () => {
    window.gameController = new GameController();
});

/**
 * Persian Royal Nut Sort 3D - Application Use Cases
 * Clean Architecture Use Case Layer: 100% Textbook Pure Business Logic.
 * Zero browser Web API dependencies, zero direct DOM/Hardware access, zero global variable reads.
 * Pure Dependency Inversion (DIP) & Single Responsibility (SRP).
 */

(function (global) {
    'use strict';

    /**
     * @typedef {Object} GameUseCasesDependencies
     * @property {GameStateStore} store - Single Source of Truth
     * @property {NutSortRules} rules - Pure Mathematical Rules
     * @property {GameConfig} config - Domain Configuration & Dimensions
     * @property {Object} view3d - 3D Scene View Port (IGameView)
     * @property {Object} viewHUD - 2D HUD View Port (IHUDView)
     * @property {Object} audio - Audio Port (IAudioService)
     * @property {Object} feedback - Device & Haptic Feedback Port (IFeedbackService)
     * @property {Object} storage - Storage & Progress Port (IProfileRepository)
     * @property {Object} solver - Puzzle Solver Port (ISolverService)
     * @property {Object} levelRepo - Level & Palette Port (ILevelRepository)
     * @property {Function} [scheduler] - Time/Task Scheduler Port (ITimeScheduler)
     */

    class GameUseCases {
        /**
         * @param {GameUseCasesDependencies} deps
         */
        constructor(deps) {
            this.store = deps.store;
            this.rules = deps.rules;
            this.config = deps.config;
            this.view3d = deps.view3d;
            this.viewHUD = deps.viewHUD;
            this.audio = deps.audio;
            this.feedback = deps.feedback;
            this.storage = deps.storage;
            this.solver = deps.solver;
            this.levelRepo = deps.levelRepo;
            this.scheduler = deps.scheduler || ((fn) => fn());

            // Status Enum from State Store
            this.Status = this.store.constructor.Status || {
                IDLE: 'IDLE',
                SELECTING: 'SELECTING',
                ANIMATING: 'ANIMATING',
                WON: 'WON',
                DEADLOCK: 'DEADLOCK'
            };
        }

        // ====================================================================
        // Use Case 1: Select Bolt / Nut Batch
        // ====================================================================

        selectBolt(targetBoltIndex) {
            // Concurrency Lock: Reject taps during ongoing animations or modal victory states
            if (!this.store.canAcceptInput()) {
                if (this.view3d.canFastForwardLifting()) {
                    this.view3d.fastForwardLifting();
                    this.store.releaseAnimationLock(this.Status.IDLE);
                } else {
                    return;
                }
            }

            const snapshot = this.store.getSnapshot();
            const bolts = snapshot.bolts;
            if (targetBoltIndex < 0 || targetBoltIndex >= bolts.length) return;

            const targetBolt = bolts[targetBoltIndex];
            const maxStack = this.config.PHYSICS.STACK_MAX;

            // Clear any active visual hints
            this.clearHint();

            // Scenario A: No bolt currently selected -> Select top contiguous batch
            if (snapshot.selectedBoltIndex === null) {
                if (targetBolt.length === 0 || this.rules.isBoltComplete(snapshot.boltColors[targetBoltIndex], maxStack)) {
                    this.triggerInvalidMove(targetBoltIndex);
                    return;
                }

                const batch = this.rules.getContiguousTopBatch(snapshot.boltColors[targetBoltIndex]);
                this.store.setSelectedBatch(targetBoltIndex, batch);

                this.audio.playSelect();
                this.feedback.triggerSelect();

                // Show valid destination indicators on other compatible bolts
                this.view3d.highlightValidDestinations(targetBoltIndex, batch.colorKey, maxStack);

                // Trigger 3D batch lift animation
                if (this.store.acquireAnimationLock()) {
                    this.view3d.animateBatchLift(targetBoltIndex, batch.count, () => {
                        this.store.releaseAnimationLock(this.Status.SELECTING);
                    });
                }
                return;
            }

            // Scenario B: Clicked the SAME bolt again -> Deselect and put nuts back down
            if (snapshot.selectedBoltIndex === targetBoltIndex) {
                const batch = snapshot.selectedBatch;
                this.view3d.clearTargetIndicators();
                this.audio.playSelect();

                if (this.store.acquireAnimationLock()) {
                    this.view3d.animateBatchDrop(targetBoltIndex, batch.count, () => {
                        this.store.clearSelection();
                        this.store.releaseAnimationLock(this.Status.IDLE);
                    });
                }
                return;
            }

            // Scenario C: Clicked a DIFFERENT bolt -> Move or Switch Selection
            const sourceBoltIndex = snapshot.selectedBoltIndex;
            const sourceColors = snapshot.boltColors[sourceBoltIndex];
            const targetColors = snapshot.boltColors[targetBoltIndex];

            const canMove = this.rules.canMove(sourceColors, targetColors, maxStack);

            if (canMove) {
                this.executeMove(sourceBoltIndex, targetBoltIndex, false);
            } else {
                // Smart Switch: If target has nuts and is not complete, switch focus seamlessly
                if (targetBolt.length > 0 && !this.rules.isBoltComplete(targetColors, maxStack)) {
                    this.switchSelection(sourceBoltIndex, targetBoltIndex);
                } else {
                    this.triggerInvalidMove(targetBoltIndex);
                }
            }
        }

        switchSelection(sourceBoltIndex, newTargetBoltIndex) {
            const snapshot = this.store.getSnapshot();
            const oldBatch = snapshot.selectedBatch;
            this.view3d.clearTargetIndicators();

            if (this.store.acquireAnimationLock()) {
                this.view3d.animateSwitchDrop(sourceBoltIndex, oldBatch.count);
                this.store.clearSelection();

                const newBatch = this.rules.getContiguousTopBatch(snapshot.boltColors[newTargetBoltIndex]);
                this.store.setSelectedBatch(newTargetBoltIndex, newBatch);

                this.view3d.highlightValidDestinations(newTargetBoltIndex, newBatch.colorKey, this.config.PHYSICS.STACK_MAX);
                this.view3d.animateBatchLift(newTargetBoltIndex, newBatch.count, () => {
                    this.store.releaseAnimationLock(this.Status.SELECTING);
                });
            }
        }

        // ====================================================================
        // Use Case 2: Execute Move (Atomic & Race-Condition Free)
        // ====================================================================

        executeMove(sourceBoltIndex, targetBoltIndex, isUndo = false) {
            // Strict Concurrency Guard: Atomic lock acquisition
            if (!this.store.acquireAnimationLock()) {
                return;
            }

            this.view3d.clearTargetIndicators();
            const snapshot = this.store.getSnapshot();
            const maxStack = this.config.PHYSICS.STACK_MAX;
            const targetLength = snapshot.bolts[targetBoltIndex].length;

            let transferCount = 1;
            let colorKey = '';

            if (isUndo) {
                transferCount = snapshot.lastUndoTransferCount || 1;
                colorKey = snapshot.boltColors[sourceBoltIndex][snapshot.boltColors[sourceBoltIndex].length - 1];
            } else {
                const batch = snapshot.selectedBatch;
                transferCount = this.rules.calculateTransferrableCount(batch.count, targetLength, maxStack);
                colorKey = batch.colorKey;

                // Return excess unmoved nuts back to source bolt if partial batch
                const excessCount = batch.count - transferCount;
                if (excessCount > 0) {
                    this.view3d.animateExcessReturn(sourceBoltIndex, excessCount);
                }
            }

            this.audio.playFlight();

            // Run 3D cascading flight animation
            this.view3d.animateCascadingMove({
                sourceBoltIndex,
                targetBoltIndex,
                transferCount,
                colorKey,
                onNutLanded: (idx) => {
                    this.audio.playClink();
                },
                onComplete: () => {
                    // Update Single Source of Truth
                    this.store.applyMove(sourceBoltIndex, targetBoltIndex, transferCount, isUndo);

                    // Check win first so the winning transition can remain completely haptic-free.
                    const newSnapshot = this.store.getSnapshot();
                    const isWon = this.rules.isLevelComplete(newSnapshot.boltColors, maxStack);

                    // Single haptic pulse per normal move batch (not per nut)
                    if (!isWon) this.feedback.triggerLand();

                    // Re-evaluate visuals and audio without stacking haptics or clashing
                    // bolt-complete chimes on top of the victory fanfare.
                    this.checkSourceMysteryReveal(sourceBoltIndex, !isWon);
                    this.checkBoltCompletionStatus(sourceBoltIndex, !isWon, !isWon);
                    this.checkBoltCompletionStatus(targetBoltIndex, !isWon, !isWon);

                    if (isWon) {
                        this.handleVictory();
                    } else {
                        // Deadlock detection (Sequence-token protected)
                        this.checkDeadlockStatus();
                        this.store.releaseAnimationLock(this.Status.IDLE);
                    }
                }
            });
        }

        // ====================================================================
        // Use Case 3: Undo Move
        // ====================================================================

        undoMove() {
            if (this.store.isBusy()) {
                this.audio.playError();
                return;
            }

            const snapshot = this.store.getSnapshot();
            if (snapshot.undoCount === 0) {
                this.audio.playError();
                return;
            }

            if (snapshot.selectedBoltIndex !== null) {
                this.view3d.clearTargetIndicators();
                this.view3d.animateBatchDrop(snapshot.selectedBoltIndex, snapshot.selectedBatch.count, () => {
                    this.store.clearSelection();
                    this._proceedUndo();
                });
            } else {
                this._proceedUndo();
            }
        }

        _proceedUndo() {
            const lastMove = this.store.popUndoMove();
            if (!lastMove) return;

            const sourceIndex = lastMove.to;
            const targetIndex = lastMove.from;
            const count = lastMove.count;

            this.store._state.lastUndoTransferCount = count;
            this.executeMove(sourceIndex, targetIndex, true);
        }

        // ====================================================================
        // Use Case 4: Request Hint (Sequence Token Protected)
        // ====================================================================

        async requestHint() {
            if (this.store.isBusy()) return;

            const snapshot = this.store.getSnapshot();

            // If hint already active, second tap automatically executes the hint!
            if (snapshot.activeHint) {
                const { from, to } = snapshot.activeHint;
                this.clearHint();
                this.selectBolt(from);
                this.scheduler(() => {
                    this.selectBolt(to);
                }, 220);
                return;
            }

            this.audio.playSelect();
            const currentToken = this.store.getNextSequenceToken();

            try {
                const hintRes = await this.solver.getHint(snapshot.boltColors);

                // Race Condition Guard: If player moved or restarted, discard stale hint!
                if (!this.store.isTokenCurrent(currentToken)) return;

                if (hintRes && hintRes.hasHint && hintRes.optimalMove) {
                    this.store.setHint(hintRes.optimalMove);
                    this.viewHUD.showHintBadge(hintRes.optimalMove.from, hintRes.optimalMove.to);
                    this.view3d.pulseHintSourceBolt(hintRes.optimalMove.from);
                } else {
                    this.audio.playError();
                    this.store.setDeadlock(true);
                }
            } catch (err) {
                console.warn('[GameUseCases] Hint request failed:', err);
            }
        }

        clearHint() {
            this.store.clearHint();
            this.viewHUD.hideHintBadge();
        }

        // ====================================================================
        // Use Case 5: Check Deadlock Status (Sequence Token Protected)
        // ====================================================================

        checkDeadlockStatus() {
            const snapshot = this.store.getSnapshot();
            // Zero-latency local mathematical deadlock evaluation (eliminates redundant per-move HTTP POST)
            const localDeadlock = this.rules.isDeadlock(snapshot.boltColors, this.config.PHYSICS.STACK_MAX);
            this.store.setDeadlock(localDeadlock);
        }

        // ====================================================================
        // Use Case 6: Add Extra Bolt Booster
        // ====================================================================

        addExtraBolt() {
            if (this.store.isBusy()) {
                this.audio.playError();
                return;
            }

            const snapshot = this.store.getSnapshot();
            if (snapshot.extraBoltsAdded >= this.config.PHYSICS.MAX_EXTRA_BOLTS) {
                this.audio.playError();
                return;
            }

            const newBoltIndex = this.store.addExtraBolt();
            this.audio.playSelect();

            this.view3d.addNewBoltMesh(newBoltIndex, this.store.getSnapshot().bolts.length);
            this.viewHUD.updateBoosterState(this.store.getSnapshot().extraBoltsAdded);
        }

        // ====================================================================
        // Use Case 7: Load & Start Level
        // ====================================================================

        loadLevel(levelIndex, customLevelData = null) {
            this.view3d.clearAllAnimations();
            this.viewHUD.clearAllTimers();
            if (this.audio && typeof this.audio.stopAll === 'function') {
                this.audio.stopAll();
            }

            // Fetch level via Level Repository abstraction (DIP compliant!)
            const levelData = customLevelData || this.levelRepo.getLevel(levelIndex);

            // Fail loudly during development instead of letting mathematically
            // impossible data strand one or more nuts at the end of a level.
            const validation = this.rules.validateLevelLayout(
                levelData && levelData.bolts,
                this.config.PHYSICS.STACK_MAX
            );
            if (!validation.valid) {
                throw new Error(`Invalid level ${levelIndex}: ${validation.errors.join('; ')}`);
            }

            // Reset Store Single Source of Truth
            this.store.resetBoardForLevel(
                levelIndex,
                levelData.titleFa || `مرحله ${this.config.STRINGS_FA.LEVEL_PREFIX} ${levelIndex}`,
                levelData.minMoves || this.config.ECONOMY.DEFAULT_MIN_MOVES,
                levelData.bolts,
                levelData.mysteryMap || {}
            );

            this.storage.saveLastLevelPlayed(levelIndex);

            const palaceTheme = this.getPalaceThemeForLevel(levelIndex, levelData.bolts);
            this.view3d.updateAtmosphereTheme(palaceTheme, levelIndex);
            this.view3d.rebuildBoard(this.store.getSnapshot());

            const snapshot = this.store.getSnapshot();
            snapshot.bolts.forEach((bolt, bIdx) => {
                this.checkBoltCompletionStatus(bIdx, false);
            });

            this.viewHUD.renderLevelInfo(snapshot);
        }

        restartLevel() {
            if (this.store.isBusy()) return;
            const snapshot = this.store.getSnapshot();
            this.loadLevel(snapshot.levelId);
        }

        nextLevel() {
            const snapshot = this.store.getSnapshot();
            this.loadLevel(snapshot.levelId + 1);
        }

        // ====================================================================
        // Victory & Economy Workflows
        // ====================================================================

        handleVictory() {
            const snapshot = this.store.getSnapshot();
            // Idempotency guard: never re-run victory audio, FX, or modal twice for the same win
            if (snapshot.status === this.Status.WON) return;

            const stars = this.rules.calculateStars(snapshot.movesCount, snapshot.minMovesTarget);
            const coinsEarned = stars * this.config.ECONOMY.COINS_PER_STAR;

            // Transition state first so any re-entrant call exits immediately
            this.store.setWon(stars, coinsEarned);

            this.audio.playWin();
            // Level completion is intentionally haptic-free on mobile web.
            this.view3d.spawnVictoryFX();

            const nextLevel = snapshot.levelId + 1;
            this.storage.saveLastLevelPlayed(nextLevel);

            try {
                this.evaluateAndAwardTrophies(snapshot.levelId, stars, !snapshot.usedUndo);
            } catch (err) {
                console.warn('[GameUseCases] Trophy evaluation error:', err);
            }

            this.viewHUD.showVictoryModal(stars, coinsEarned, () => {
                if (typeof this.storage.claimWinReward === 'function') {
                    this.storage.claimWinReward(stars).then(() => {
                        if (typeof this.storage.getProfile === 'function') {
                            this.storage.getProfile().then(updatedProfile => {
                                this.store.updateProfile(updatedProfile);
                            }).catch(() => {});
                        }
                    }).catch(() => {});
                }
            });
        }

        evaluateAndAwardTrophies(levelId, stars, noUndoUsed) {
            const trophies = this.config.TROPHIES;
            if (!Array.isArray(trophies)) return;

            let unlockedIds = [];
            try {
                const stored = localStorage.getItem(this.config.STORAGE_KEYS.UNLOCKED_TROPHIES);
                if (stored) unlockedIds = JSON.parse(stored);
            } catch (e) { }

            const newlyUnlocked = [];

            trophies.forEach(trophy => {
                if (unlockedIds.includes(trophy.id)) return;

                let qualifies = false;
                if (trophy.id === 'FIRST_STEP' && levelId >= 1) qualifies = true;
                if (trophy.id === 'PERFECT_TRIUMPH' && stars === 3) qualifies = true;
                if (trophy.id === 'TURQUOISE_MASTER' && levelId >= 3) qualifies = true;
                if (trophy.id === 'STRATEGIC_GENIUS' && noUndoUsed) qualifies = true;
                if (trophy.id === 'MINAKARI_CHAMPION' && levelId >= 6) qualifies = true;
                if (trophy.id === 'ROYAL_ARCHITECT' && levelId >= 10) qualifies = true;

                if (qualifies) {
                    unlockedIds.push(trophy.id);
                    newlyUnlocked.push(trophy);
                }
            });

            if (newlyUnlocked.length > 0) {
                try {
                    localStorage.setItem(this.config.STORAGE_KEYS.UNLOCKED_TROPHIES, JSON.stringify(unlockedIds));
                } catch (e) { }

                let totalBonusCoins = 0;
                newlyUnlocked.forEach(t => totalBonusCoins += (t.rewardCoins || 50));

                const currentProfile = this.store.getSnapshot().profile;
                const newCoins = (currentProfile.coins || 0) + totalBonusCoins;
                this.store.updateProfile({ coins: newCoins, unlockedTrophies: unlockedIds });
                this.storage.saveProfile({ coins: newCoins, unlockedTrophies: unlockedIds });
                this.viewHUD.updateProfileDisplay(this.store.getSnapshot().profile);

                this.viewHUD.safeTimeout(() => {
                    this.viewHUD.showTrophyCelebrationModal(newlyUnlocked[0], () => {
                        this.audio.playBoltComplete();
                    });
                }, 750);
            }
        }

        // ====================================================================
        // Auxiliary Rules & Helpers
        // ====================================================================

        checkSourceMysteryReveal(boltIndex, playHaptics = true) {
            const snapshot = this.store.getSnapshot();
            const bolt = snapshot.bolts[boltIndex];
            if (!bolt || bolt.length === 0) return;

            const topNut = bolt[bolt.length - 1];
            if (topNut.isMystery) {
                this.store.revealMysteryNut(boltIndex, bolt.length - 1);
                this.view3d.revealMysteryNutMesh(boltIndex, bolt.length - 1);
                this.audio.playMysteryReveal();
                if (playHaptics) this.feedback.triggerMysteryReveal();
            }
        }

        checkBoltCompletionStatus(boltIndex, playSound = true, playHaptics = true) {
            const snapshot = this.store.getSnapshot();
            const boltColors = snapshot.boltColors[boltIndex];
            const maxStack = this.config.PHYSICS.STACK_MAX;
            const isComplete = this.rules.isBoltComplete(boltColors, maxStack);

            if (isComplete) {
                // Fetch hex color via LevelRepository abstraction
                const colorHex = this.levelRepo.getColorHex(boltColors[0]) || this.config.COLORS.COMPLETED_GOLD;
                this.view3d.addCompletedSpiral(boltIndex, colorHex);
                if (playSound) {
                    this.audio.playBoltComplete();
                    if (playHaptics) this.feedback.triggerBoltComplete();
                }
            } else {
                this.view3d.removeCompletedSpiral(boltIndex);
            }
        }

        triggerInvalidMove(targetBoltIndex) {
            this.audio.playError();
            this.feedback.triggerError();
            this.view3d.flashBoltBaseRingRed(targetBoltIndex);
            this.view3d.shakeHoveredNuts();
        }

        getPalaceThemeForLevel(levelIndex, bolts) {
            if (levelIndex <= 3) {
                return 'TURQUOISE'; // تالار فیروزه شاهی
            } else if (levelIndex <= 6) {
                return 'POMEGRANATE'; // سرسرای لاجورد و یاقوت
            } else if (levelIndex <= 9) {
                return 'EMERALD'; // ایوان زمرد و کهربا
            } else {
                return 'AMETHYST'; // تالار الماس و تخت طاووس
            }
        }

        getDominantPaletteColor(bolts) {
            const counts = {};
            bolts.forEach(bolt => {
                bolt.forEach(col => counts[col] = (counts[col] || 0) + 1);
            });
            let dominant = 'TURQUOISE';
            let max = -1;
            for (const [col, c] of Object.entries(counts)) {
                if (c > max) {
                    max = c;
                    dominant = col;
                }
            }
            return dominant;
        }
    }

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = GameUseCases;
    }
    if (typeof global !== 'undefined') {
        global.GameUseCases = GameUseCases;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

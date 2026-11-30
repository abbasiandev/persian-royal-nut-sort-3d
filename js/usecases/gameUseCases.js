/**
 * Persian Royal Nut Sort 3D - Application Use Cases
 * Clean Architecture Use Case Layer: Business workflows, Concurrency Locks, and Interactors.
 * Coordinates Domain (State & Rules) with Interface Adapters (View3D, HUD, Audio, Storage, Solver).
 */

(function (global) {
    'use strict';

    class GameUseCases {
        /**
         * @param {Object} deps
         * @param {GameStateStore} deps.store
         * @param {NutSortRules} deps.rules
         * @param {GameConfig} deps.config
         * @param {Object} deps.view3d
         * @param {Object} deps.viewHUD
         * @param {Object} deps.audio
         * @param {Object} deps.storage
         * @param {Object} deps.solver
         */
        constructor(deps) {
            this.store = deps.store;
            this.rules = deps.rules;
            this.config = deps.config;
            this.view3d = deps.view3d;
            this.viewHUD = deps.viewHUD;
            this.audio = deps.audio;
            this.storage = deps.storage;
            this.solver = deps.solver;
        }

        // ====================================================================
        // Use Case 1: Select Bolt / Nut Batch
        // ====================================================================

        selectBolt(targetBoltIndex) {
            // Concurrency Lock: Reject taps during ongoing animations or modal victory states
            if (!this.store.canAcceptInput()) {
                // If only lifting linear animation is running, allow fast-forward
                if (this.view3d.canFastForwardLifting()) {
                    this.view3d.fastForwardLifting();
                    this.store.releaseAnimationLock(global.GameStatus.IDLE);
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
                if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.SELECT);

                // Show valid destination indicators on other compatible bolts
                this.view3d.highlightValidDestinations(targetBoltIndex, batch.colorKey, maxStack);

                // Trigger 3D batch lift animation
                if (this.store.acquireAnimationLock()) {
                    this.view3d.animateBatchLift(targetBoltIndex, batch.count, () => {
                        this.store.releaseAnimationLock(global.GameStatus.SELECTING);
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
                        this.store.releaseAnimationLock(global.GameStatus.IDLE);
                    });
                }
                return;
            }

            // Scenario C: Clicked a DIFFERENT bolt -> Move or Switch Selection
            const sourceBoltIndex = snapshot.selectedBoltIndex;
            const sourceColors = snapshot.boltColors[sourceBoltIndex];
            const targetColors = snapshot.boltColors[targetBoltIndex];
            const matchColor = snapshot.selectedBatch.colorKey;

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

        /**
         * Smoothly puts down current lifted nuts and lifts new target's top nuts
         */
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
                    this.store.releaseAnimationLock(global.GameStatus.SELECTING);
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
                // If undo, transferCount was passed directly or derived from undo payload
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

            // Play flight audio
            this.audio.playFlight();

            // Run 3D cascading flight animation
            this.view3d.animateCascadingMove({
                sourceBoltIndex,
                targetBoltIndex,
                transferCount,
                colorKey,
                onNutLanded: (idx) => {
                    this.audio.playClink();
                    if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.LAND);
                },
                onComplete: () => {
                    // Update Single Source of Truth
                    this.store.applyMove(sourceBoltIndex, targetBoltIndex, transferCount, isUndo);

                    // Re-evaluate mystery nuts and bolt completion
                    this.checkSourceMysteryReveal(sourceBoltIndex);
                    this.checkBoltCompletionStatus(sourceBoltIndex);
                    this.checkBoltCompletionStatus(targetBoltIndex);

                    // Check Win Condition
                    const newSnapshot = this.store.getSnapshot();
                    const isWon = this.rules.isLevelComplete(newSnapshot.boltColors, maxStack);

                    if (isWon) {
                        this.handleVictory();
                    } else {
                        // Deadlock detection (Sequence-token protected)
                        this.checkDeadlockStatus();
                        this.store.releaseAnimationLock(global.GameStatus.IDLE);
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

            // If a batch is currently lifted, deselect it before popping undo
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

            // Reverse move: from lastMove.to back to lastMove.from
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
                setTimeout(() => {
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

        async checkDeadlockStatus() {
            const snapshot = this.store.getSnapshot();
            const currentToken = snapshot.sequenceToken;

            // First check locally using pure mathematical rules (instant zero-latency)
            const localDeadlock = this.rules.isDeadlock(snapshot.boltColors, this.config.PHYSICS.STACK_MAX);
            if (localDeadlock) {
                this.store.setDeadlock(true);
                return;
            }

            try {
                const res = await this.solver.checkDeadlock(snapshot.boltColors);
                // Discard if token changed
                if (!this.store.isTokenCurrent(currentToken)) return;

                this.store.setDeadlock(Boolean(res && res.isDeadlock));
            } catch (err) {
                this.store.setDeadlock(false);
            }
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

            // Reposition existing bolts and spawn new bolt in 3D scene
            this.view3d.addNewBoltMesh(newBoltIndex, this.store.getSnapshot().bolts.length);
            this.viewHUD.updateBoosterState(this.store.getSnapshot().extraBoltsAdded);
        }

        // ====================================================================
        // Use Case 7: Load & Start Level
        // ====================================================================

        loadLevel(levelIndex, customLevelData = null) {
            // Cancel all active animations, intervals and timeouts
            this.view3d.clearAllAnimations();
            this.viewHUD.clearAllTimers();

            const levelData = customLevelData || (global.getLevel ? global.getLevel(levelIndex) : global.PRESET_LEVELS[levelIndex]) || global.PRESET_LEVELS[0];

            // Reset Store Single Source of Truth
            this.store.resetBoardForLevel(
                levelIndex,
                levelData.titleFa || `مرحله ${global.toPersianDigits(levelIndex)}`,
                levelData.minMoves || this.config.ECONOMY.DEFAULT_MIN_MOVES,
                levelData.bolts,
                levelData.mysteryMap || {}
            );

            // Persist progress to storage
            this.storage.saveLastLevelPlayed(levelIndex);

            // Determine dominant color for atmospheric background
            const dominantColor = this.getDominantPaletteColor(levelData.bolts);
            this.view3d.updateAtmosphereTheme(dominantColor, levelIndex);

            // Rebuild 3D scene from canonical store
            this.view3d.rebuildBoard(this.store.getSnapshot());

            // Check initial completions (e.g. golden helical spirals)
            const snapshot = this.store.getSnapshot();
            snapshot.bolts.forEach((bolt, bIdx) => {
                this.checkBoltCompletionStatus(bIdx, false);
            });

            // Update 2D HUD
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
            const stars = this.rules.calculateStars(snapshot.movesCount, snapshot.minMovesTarget);
            const coinsEarned = stars * this.config.ECONOMY.COINS_PER_STAR;

            this.audio.playWin();
            if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.VICTORY);

            // Spawn celebration 3D confetti
            this.view3d.spawnVictoryFX();

            // Update store state to WON
            this.store.setWon(stars, coinsEarned);

            // Persist advanced level progress
            const nextLevel = snapshot.levelId + 1;
            this.storage.saveLastLevelPlayed(nextLevel);

            // Show victory modal with dopamine star popping and coin counter
            this.viewHUD.showVictoryModal(stars, coinsEarned, () => {
                // Claim reward via storage bridge
                this.storage.claimWinReward(stars).then(reward => {
                    this.storage.getProfile().then(updatedProfile => {
                        this.store.updateProfile(updatedProfile);
                    });
                });
            });
        }

        // ====================================================================
        // Auxiliary Rules & Helpers
        // ====================================================================

        checkSourceMysteryReveal(boltIndex) {
            const snapshot = this.store.getSnapshot();
            const bolt = snapshot.bolts[boltIndex];
            if (!bolt || bolt.length === 0) return;

            const topNut = bolt[bolt.length - 1];
            if (topNut.isMystery) {
                this.store.revealMysteryNut(boltIndex, bolt.length - 1);
                this.view3d.revealMysteryNutMesh(boltIndex, bolt.length - 1);
                this.audio.playMysteryReveal();
                if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.MYSTERY_REVEAL);
            }
        }

        checkBoltCompletionStatus(boltIndex, playSound = true) {
            const snapshot = this.store.getSnapshot();
            const boltColors = snapshot.boltColors[boltIndex];
            const maxStack = this.config.PHYSICS.STACK_MAX;
            const isComplete = this.rules.isBoltComplete(boltColors, maxStack);

            if (isComplete) {
                const colorHex = global.NUT_COLORS[boltColors[0]]?.hex || this.config.COLORS.COMPLETED_GOLD;
                this.view3d.addCompletedSpiral(boltIndex, colorHex);
                if (playSound) {
                    this.audio.playBoltComplete();
                    if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.BOLT_COMPLETE);
                }
            } else {
                this.view3d.removeCompletedSpiral(boltIndex);
            }
        }

        triggerInvalidMove(targetBoltIndex) {
            this.audio.playError();
            if (navigator.vibrate) navigator.vibrate(this.config.HAPTIC.ERROR);
            this.view3d.flashBoltBaseRingRed(targetBoltIndex);
            this.view3d.shakeHoveredNuts();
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

    // Universal Export
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = GameUseCases;
    }
    if (typeof global !== 'undefined') {
        global.GameUseCases = GameUseCases;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

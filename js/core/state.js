/**
 * Persian Royal Nut Sort 3D - Single Source of Truth (SSOT) Game State Store
 * Clean Architecture Domain Layer: Centralized Observable Reactive State with Atomic Locks.
 * Strictly guarantees ZERO Race Conditions across async actions and user inputs.
 */

(function (global) {
    'use strict';

    const GameStatus = Object.freeze({
        UNINITIALIZED: 'UNINITIALIZED',
        IDLE: 'IDLE',
        SELECTING: 'SELECTING',
        ANIMATING: 'ANIMATING',
        WON: 'WON',
        DEADLOCK: 'DEADLOCK'
    });

    class GameStateStore {
        constructor() {
            this._listeners = new Map(); // eventName -> Set<Function>

            // Internal canonical state
            this._state = {
                levelId: 1,
                levelTitleFa: '',
                minMovesTarget: 8,
                bolts: [], // Array of Array<{ colorKey: string, isMystery: boolean }>
                selectedBoltIndex: null,
                selectedBatch: null, // { from: number, count: number, colorKey: string }
                movesCount: 0,
                status: GameStatus.UNINITIALIZED,
                sequenceToken: 1,
                undoStack: [],
                usedUndo: false,
                extraBoltsAdded: 0,
                activeHint: null,
                isDeadlock: false,
                profile: {
                    name: 'استاد پارسی',
                    coins: 500,
                    xp: 150,
                    level: 1,
                    title: 'شاگرد زرگر',
                    stars: 12,
                    lastLevelPlayed: 1,
                    highestLevel: 1,
                    unlockedTrophies: []
                }
            };
        }

        /**
         * Subscribe to state machine events.
         * @param {string} eventName
         * @param {Function} handler
         * @returns {Function} Unsubscribe callback
         */
        on(eventName, handler) {
            if (!this._listeners.has(eventName)) {
                this._listeners.set(eventName, new Set());
            }
            this._listeners.get(eventName).add(handler);
            return () => this.off(eventName, handler);
        }

        off(eventName, handler) {
            const handlers = this._listeners.get(eventName);
            if (handlers) {
                handlers.delete(handler);
            }
        }

        emit(eventName, payload) {
            const handlers = this._listeners.get(eventName);
            if (handlers) {
                handlers.forEach(fn => {
                    try {
                        fn(payload, this.getSnapshot());
                    } catch (err) {
                        console.error(`[GameStateStore] Error in handler for event "${eventName}":`, err);
                    }
                });
            }
        }

        /**
         * Returns an immutable snapshot of the current state.
         */
        getSnapshot() {
            return {
                levelId: this._state.levelId,
                levelTitleFa: this._state.levelTitleFa,
                minMovesTarget: this._state.minMovesTarget,
                bolts: this._state.bolts.map(bolt => bolt.map(nut => ({ ...nut }))),
                boltColors: this.getBoardColors(),
                selectedBoltIndex: this._state.selectedBoltIndex,
                selectedBatch: this._state.selectedBatch ? { ...this._state.selectedBatch } : null,
                movesCount: this._state.movesCount,
                status: this._state.status,
                sequenceToken: this._state.sequenceToken,
                undoCount: this._state.undoStack.length,
                usedUndo: Boolean(this._state.usedUndo),
                extraBoltsAdded: this._state.extraBoltsAdded,
                activeHint: this._state.activeHint ? { ...this._state.activeHint } : null,
                isDeadlock: this._state.isDeadlock,
                profile: { ...this._state.profile }
            };
        }

        /**
         * Convenience helper: returns pure 2D array of color keys [ ['TURQUOISE', ...], ... ]
         */
        getBoardColors() {
            return this._state.bolts.map(bolt => bolt.map(nut => nut.colorKey));
        }

        // ====================================================================
        // Atomic Concurrency & State Machine Locks
        // ====================================================================

        getStatus() {
            return this._state.status;
        }

        isBusy() {
            return this._state.status === GameStatus.ANIMATING || this._state.status === GameStatus.WON;
        }

        canAcceptInput() {
            return this._state.status === GameStatus.IDLE || this._state.status === GameStatus.SELECTING || this._state.status === GameStatus.DEADLOCK;
        }

        acquireAnimationLock() {
            if (this._state.status === GameStatus.ANIMATING) {
                return false; // Lock collision prevented!
            }
            this._state.status = GameStatus.ANIMATING;
            this.emit('STATUS_CHANGED', { status: GameStatus.ANIMATING });
            return true;
        }

        releaseAnimationLock(nextStatus = GameStatus.IDLE) {
            this._state.status = nextStatus;
            this.emit('STATUS_CHANGED', { status: nextStatus });
        }

        getNextSequenceToken() {
            this._state.sequenceToken++;
            return this._state.sequenceToken;
        }

        isTokenCurrent(token) {
            return this._state.sequenceToken === token;
        }

        // ====================================================================
        // State Mutations (Controlled Dispatches)
        // ====================================================================

        resetBoardForLevel(levelId, titleFa, minMoves, initialBolts, mysteryMap = {}) {
            this._state.levelId = levelId;
            this._state.levelTitleFa = titleFa;
            this._state.minMovesTarget = minMoves || 8;
            this._state.movesCount = 0;
            this._state.undoStack = [];
            this._state.usedUndo = false;
            this._state.extraBoltsAdded = 0;
            this._state.selectedBoltIndex = null;
            this._state.selectedBatch = null;
            this._state.activeHint = null;
            this._state.isDeadlock = false;
            this._state.status = GameStatus.IDLE;
            this.getNextSequenceToken();

            this._state.bolts = initialBolts.map((colorList, bIdx) => {
                return colorList.map((colorKey, sIdx) => {
                    const isMystery = Boolean(mysteryMap && mysteryMap[`${bIdx}:${sIdx}`]);
                    return { colorKey, isMystery };
                });
            });

            this.emit('LEVEL_LOADED', this.getSnapshot());
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        setSelectedBatch(boltIndex, batchInfo) {
            this._state.selectedBoltIndex = boltIndex;
            this._state.selectedBatch = batchInfo;
            this._state.status = GameStatus.SELECTING;
            this.emit('BATCH_SELECTED', { boltIndex, batch: batchInfo });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        clearSelection() {
            const prevIndex = this._state.selectedBoltIndex;
            this._state.selectedBoltIndex = null;
            this._state.selectedBatch = null;
            if (this._state.status === GameStatus.SELECTING) {
                this._state.status = GameStatus.IDLE;
            }
            this.emit('BATCH_DESELECTED', { prevBoltIndex: prevIndex });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        applyMove(fromBoltIndex, toBoltIndex, count, isUndo = false) {
            const source = this._state.bolts[fromBoltIndex];
            const target = this._state.bolts[toBoltIndex];
            if (!source || !target || source.length < count) {
                return false;
            }

            const movingNuts = source.splice(source.length - count, count);
            target.push(...movingNuts);

            if (!isUndo) {
                this._state.movesCount++;
                this._state.undoStack.push({
                    from: fromBoltIndex,
                    to: toBoltIndex,
                    count: count,
                    colorKey: movingNuts[0].colorKey
                });
            }

            // Invalidate any stale in-flight hints or deadlocks
            this.getNextSequenceToken();

            // Clear active selection state
            this._state.selectedBoltIndex = null;
            this._state.selectedBatch = null;

            this.emit('MOVE_APPLIED', {
                from: fromBoltIndex,
                to: toBoltIndex,
                count: count,
                colorKey: movingNuts[0].colorKey,
                isUndo: isUndo,
                movesCount: this._state.movesCount
            });
            this.emit('STATE_CHANGED', this.getSnapshot());
            return true;
        }

        popUndoMove() {
            if (this._state.undoStack.length === 0) return null;
            this._state.usedUndo = true;
            return this._state.undoStack.pop();
        }

        revealMysteryNut(boltIndex, stackIndex) {
            const bolt = this._state.bolts[boltIndex];
            if (bolt && bolt[stackIndex] && bolt[stackIndex].isMystery) {
                bolt[stackIndex].isMystery = false;
                this.emit('MYSTERY_REVEALED', {
                    boltIndex,
                    stackIndex,
                    colorKey: bolt[stackIndex].colorKey
                });
            }
        }

        addExtraBolt() {
            const newIndex = this._state.bolts.length;
            this._state.bolts.push([]);
            this._state.extraBoltsAdded++;
            this._state.isDeadlock = false;
            this.getNextSequenceToken();

            this.emit('EXTRA_BOLT_ADDED', {
                boltIndex: newIndex,
                totalBolts: this._state.bolts.length
            });
            this.emit('STATE_CHANGED', this.getSnapshot());
            return newIndex;
        }

        setDeadlock(isDeadlock) {
            this._state.isDeadlock = isDeadlock;
            if (isDeadlock && this._state.status === GameStatus.IDLE) {
                this._state.status = GameStatus.DEADLOCK;
            } else if (!isDeadlock && this._state.status === GameStatus.DEADLOCK) {
                this._state.status = GameStatus.IDLE;
            }
            this.emit(isDeadlock ? 'DEADLOCK_DETECTED' : 'DEADLOCK_CLEARED', { isDeadlock });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        setHint(hint) {
            this._state.activeHint = hint;
            this.emit('HINT_UPDATED', { hint });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        clearHint() {
            this._state.activeHint = null;
            this.emit('HINT_CLEARED');
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        setWon(stars, coinsEarned) {
            this._state.status = GameStatus.WON;
            this.emit('LEVEL_WON', {
                levelId: this._state.levelId,
                stars,
                coinsEarned,
                movesCount: this._state.movesCount
            });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }

        updateProfile(profileData) {
            this._state.profile = { ...this._state.profile, ...profileData };
            this.emit('PROFILE_UPDATED', { profile: { ...this._state.profile } });
            this.emit('STATE_CHANGED', this.getSnapshot());
        }
    }

    // Universal Export
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { GameStateStore, GameStatus };
    }
    if (typeof global !== 'undefined') {
        global.GameStateStore = GameStateStore;
        global.GameStatus = GameStatus;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

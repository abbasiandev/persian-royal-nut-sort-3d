/**
 * Persian Royal Nut Sort 3D - Pure Domain Rules Engine
 * Clean Architecture Domain Layer: Mathematical Rules of Nut Sort Puzzle.
 * 100% Pure Functions, Zero Side Effects, Zero External Dependencies.
 */

(function (global) {
    'use strict';

    const NutSortRules = {
        /**
         * Checks if a single nut or batch can be legally transferred from source to target.
         * @param {Array<string>} sourceBolt
         * @param {Array<string>} targetBolt
         * @param {number} maxStack
         * @returns {boolean}
         */
        canMove(sourceBolt, targetBolt, maxStack = 4) {
            if (!sourceBolt || sourceBolt.length === 0) return false;
            if (!targetBolt || targetBolt.length >= maxStack) return false;

            // Source is already fully completed, moving out is not permitted
            if (this.isBoltComplete(sourceBolt, maxStack)) return false;

            const topSourceColor = sourceBolt[sourceBolt.length - 1];
            if (targetBolt.length === 0) return true;

            const topTargetColor = targetBolt[targetBolt.length - 1];
            return topSourceColor === topTargetColor;
        },

        /**
         * Identifies the contiguous block of matching nuts on top of a bolt.
         * @param {Array<string>} boltStack
         * @returns {{ colorKey: string, count: number }}
         */
        getContiguousTopBatch(boltStack) {
            if (!boltStack || boltStack.length === 0) {
                return { colorKey: null, count: 0 };
            }
            const topColor = boltStack[boltStack.length - 1];
            let count = 0;
            for (let i = boltStack.length - 1; i >= 0; i--) {
                if (boltStack[i] === topColor) {
                    count++;
                } else {
                    break;
                }
            }
            return { colorKey: topColor, count: count };
        },

        /**
         * Calculates how many nuts can actually be transferred based on batch size and available space.
         * @param {number} batchSize
         * @param {number} targetLength
         * @param {number} maxStack
         * @returns {number}
         */
        calculateTransferrableCount(batchSize, targetLength, maxStack = 4) {
            const availableSpace = Math.max(0, maxStack - targetLength);
            return Math.min(batchSize, availableSpace);
        },

        /**
         * Determines if a bolt is fully sorted and complete.
         * @param {Array<string>} boltStack
         * @param {number} maxStack
         * @returns {boolean}
         */
        isBoltComplete(boltStack, maxStack = 4) {
            if (!boltStack || boltStack.length !== maxStack) return false;
            const firstColor = boltStack[0];
            return boltStack.every(color => color === firstColor);
        },

        /**
         * Verifies if the entire level is solved (all nuts sorted into pure bolts, remaining bolts empty).
         * @param {Array<Array<string>>} boardBolts
         * @param {number} maxStack
         * @returns {boolean}
         */
        isLevelComplete(boardBolts, maxStack = 4) {
            if (!boardBolts || boardBolts.length === 0) return false;

            let totalNuts = 0;
            for (let i = 0; i < boardBolts.length; i++) {
                const bolt = boardBolts[i];
                totalNuts += bolt.length;
                if (bolt.length > 0) {
                    if (bolt.length !== maxStack) return false;
                    const firstColor = bolt[0];
                    if (!bolt.every(c => c === firstColor)) return false;
                }
            }
            return totalNuts > 0;
        },

        /**
         * Validates the invariants required by the victory rule. Every color must
         * be able to form complete stacks, otherwise orphan nuts can never clear.
         * @param {Array<Array<string>>} boardBolts
         * @param {number} maxStack
         * @returns {{ valid: boolean, errors: Array<string>, colorCounts: Object }}
         */
        validateLevelLayout(boardBolts, maxStack = 4) {
            const errors = [];
            const colorCounts = {};

            if (!Array.isArray(boardBolts) || boardBolts.length === 0) {
                return { valid: false, errors: ['Board must contain at least one bolt'], colorCounts };
            }

            boardBolts.forEach((bolt, boltIndex) => {
                if (!Array.isArray(bolt)) {
                    errors.push(`Bolt ${boltIndex} must be an array`);
                    return;
                }
                if (bolt.length > maxStack) {
                    errors.push(`Bolt ${boltIndex} exceeds capacity ${maxStack}`);
                }
                bolt.forEach(color => {
                    if (typeof color !== 'string' || color.length === 0) {
                        errors.push(`Bolt ${boltIndex} contains an invalid color`);
                        return;
                    }
                    colorCounts[color] = (colorCounts[color] || 0) + 1;
                });
            });

            Object.entries(colorCounts).forEach(([color, count]) => {
                if (count % maxStack !== 0) {
                    errors.push(`${color} count ${count} is not divisible by ${maxStack}`);
                }
            });

            if (Object.keys(colorCounts).length === 0) {
                errors.push('Board must contain at least one nut');
            }

            return { valid: errors.length === 0, errors, colorCounts };
        },

        /**
         * Computes star rating (1 to 3) based on moves taken versus par target.
         * @param {number} movesCount
         * @param {number} minMovesTarget
         * @returns {number} 1, 2, or 3
         */
        calculateStars(movesCount, minMovesTarget = 8) {
            if (movesCount <= minMovesTarget + 2) return 3;
            if (movesCount <= minMovesTarget + 6) return 2;
            return 1;
        },

        /**
         * Finds all legal moves currently available on the board.
         * @param {Array<Array<string>>} boardBolts
         * @param {number} maxStack
         * @returns {Array<{ from: number, to: number, count: number, color: string }>}
         */
        findLegalMoves(boardBolts, maxStack = 4) {
            const legalMoves = [];
            const boltCount = boardBolts.length;

            for (let from = 0; from < boltCount; from++) {
                const source = boardBolts[from];
                if (!source || source.length === 0) continue;
                if (this.isBoltComplete(source, maxStack)) continue;

                const batch = this.getContiguousTopBatch(source);

                for (let to = 0; to < boltCount; to++) {
                    if (from === to) continue;
                    const target = boardBolts[to];
                    if (this.canMove(source, target, maxStack)) {
                        const count = this.calculateTransferrableCount(batch.count, target.length, maxStack);
                        if (count > 0) {
                            legalMoves.push({
                                from: from,
                                to: to,
                                count: count,
                                color: batch.colorKey
                            });
                        }
                    }
                }
            }
            return legalMoves;
        },

        /**
         * Evaluates whether the current board state is in deadlock (no moves possible and not won).
         * @param {Array<Array<string>>} boardBolts
         * @param {number} maxStack
         * @returns {boolean}
         */
        isDeadlock(boardBolts, maxStack = 4) {
            if (this.isLevelComplete(boardBolts, maxStack)) return false;
            return this.findLegalMoves(boardBolts, maxStack).length === 0;
        }
    };

    // Universal Export
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = NutSortRules;
    }
    if (typeof global !== 'undefined') {
        global.NutSortRules = NutSortRules;
    }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);

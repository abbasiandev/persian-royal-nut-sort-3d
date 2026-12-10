// High-Performance A* / BFS Puzzle Solver & Deadlock Engine for Nut Sort Puzzle

class NutSortSolver {
    constructor(capacity = 4) {
        this.capacity = capacity;
    }

    /**
     * Compute canonical state key to prune symmetric permutations
     */
    serializeState(bolts) {
        // Canonical key: empty bolts count + sorted non-empty bolt stacks
        const nonEmpty = [];
        let emptyCount = 0;

        for (let i = 0; i < bolts.length; i++) {
            if (bolts[i].length === 0) {
                emptyCount++;
            } else {
                nonEmpty.push(bolts[i].join(','));
            }
        }

        nonEmpty.sort();
        return `E:${emptyCount}|B:${nonEmpty.join(';')}`;
    }

    /**
     * Check if a state is completely solved
     */
    isGoal(bolts) {
        for (let b of bolts) {
            if (b.length > 0) {
                if (b.length !== this.capacity) return false;
                const first = b[0];
                for (let i = 1; i < b.length; i++) {
                    if (b[i] !== first) return false;
                }
            }
        }
        return true;
    }

    /**
     * Get consecutive matching nuts on top of bolt
     */
    getTopRun(bolt) {
        if (bolt.length === 0) return { color: null, count: 0 };
        const color = bolt[bolt.length - 1];
        let count = 0;
        for (let i = bolt.length - 1; i >= 0; i--) {
            if (bolt[i] === color) count++;
            else break;
        }
        return { color, count };
    }

    /**
     * Check if bolt is already solved (pure and full)
     */
    isBoltSolved(bolt) {
        if (bolt.length !== this.capacity) return false;
        const color = bolt[0];
        return bolt.every(c => c === color);
    }

    /**
     * Find all valid legal moves from current state
     */
    getLegalMoves(bolts) {
        const moves = [];
        const n = bolts.length;

        for (let from = 0; from < n; from++) {
            const fromBolt = bolts[from];
            if (fromBolt.length === 0) continue;
            if (this.isBoltSolved(fromBolt)) continue; // Don't break finished bolts unless necessary

            const { color: fromColor, count: fromCount } = this.getTopRun(fromBolt);

            // Optimization: If the whole bolt is already one single color and sitting, don't move it to an empty bolt
            const isPureStack = fromBolt.length === fromCount;
            // Empty targets are symmetric only for this specific source. Keeping this
            // flag outside the source loop incorrectly discarded every later source's
            // move to an empty bolt and produced false "unsolvable" results.
            let seenEmptyTarget = false;

            for (let to = 0; to < n; to++) {
                if (from === to) continue;
                const toBolt = bolts[to];

                if (toBolt.length >= this.capacity) continue;

                if (toBolt.length === 0) {
                    if (isPureStack) continue; // Redundant move
                    if (seenEmptyTarget) continue; // Moving to any other empty bolt is mathematically identical
                    seenEmptyTarget = true;

                    const moveCount = Math.min(fromCount, this.capacity);
                    moves.push({ from, to, count: moveCount, color: fromColor });
                } else {
                    const toTopColor = toBolt[toBolt.length - 1];
                    if (toTopColor === fromColor) {
                        const availableSpace = this.capacity - toBolt.length;
                        const moveCount = Math.min(fromCount, availableSpace);
                        moves.push({ from, to, count: moveCount, color: fromColor });
                    }
                }
            }
        }

        return moves;
    }

    /**
     * Apply move returning new state copy
     */
    applyMove(bolts, move) {
        const next = bolts.map(b => [...b]);
        const moving = next[move.from].splice(next[move.from].length - move.count, move.count);
        next[move.to].push(...moving);
        return next;
    }

    /**
     * Check if current state has deadlocked (0 valid moves)
     */
    checkDeadlock(bolts) {
        if (this.isGoal(bolts)) return false;
        const moves = this.getLegalMoves(bolts);
        return moves.length === 0;
    }

    /**
     * Solve puzzle using BFS (finds shortest optimal path)
     * @param {Array<Array<string>>} initialBolts
     * @param {number} maxVisitedStates
     */
    solve(initialBolts, maxVisitedStates = 30000) {
        const startTime = Date.now();

        if (this.isGoal(initialBolts)) {
            return {
                solvable: true,
                minMoves: 0,
                path: [],
                durationMs: 0,
                exploredStates: 1
            };
        }

        const initialKey = this.serializeState(initialBolts);
        const visited = new Set([initialKey]);

        // Queue holds: { state, path }
        const queue = [{
            state: initialBolts,
            path: []
        }];

        let head = 0;
        let explored = 0;

        while (head < queue.length) {
            explored++;
            if (explored > maxVisitedStates) {
                return {
                    solvable: null, // Timeout / state space exceeded
                    reason: 'Search limit reached (too complex)',
                    durationMs: Date.now() - startTime,
                    exploredStates: explored
                };
            }

            const current = queue[head++];
            const legalMoves = this.getLegalMoves(current.state);

            for (let move of legalMoves) {
                const nextState = this.applyMove(current.state, move);

                if (this.isGoal(nextState)) {
                    const finalPath = [...current.path, move];
                    return {
                        solvable: true,
                        minMoves: finalPath.length,
                        path: finalPath,
                        durationMs: Date.now() - startTime,
                        exploredStates: explored
                    };
                }

                const key = this.serializeState(nextState);
                if (!visited.has(key)) {
                    visited.add(key);
                    queue.push({
                        state: nextState,
                        path: [...current.path, move]
                    });
                }
            }
        }

        return {
            solvable: false,
            reason: 'Mathematically impossible from this state',
            durationMs: Date.now() - startTime,
            exploredStates: explored
        };
    }

    /**
     * Get single next optimal hint move for player
     */
    getHint(currentBolts) {
        const solution = this.solve(currentBolts, 15000);
        if (solution.solvable && solution.path.length > 0) {
            return {
                hasHint: true,
                optimalMove: solution.path[0],
                remainingMoves: solution.path.length
            };
        }

        // Fallback: If full solution is deep, pick highest quality heuristic move
        const legal = this.getLegalMoves(currentBolts);
        if (legal.length > 0) {
            // Prioritize moves that put nuts into a non-empty matching bolt over an empty one
            legal.sort((a, b) => {
                const aTargetEmpty = currentBolts[a.to].length === 0 ? 1 : 0;
                const bTargetEmpty = currentBolts[b.to].length === 0 ? 1 : 0;
                return aTargetEmpty - bTargetEmpty;
            });

            return {
                hasHint: true,
                optimalMove: legal[0],
                remainingMoves: null,
                isHeuristic: true
            };
        }

        return {
            hasHint: false,
            reason: 'No legal moves available (Deadlock)'
        };
    }
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = NutSortSolver;
}

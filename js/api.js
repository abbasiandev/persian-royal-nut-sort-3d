// Frontend API & Storage / Solver Bridge for Persian Nut Sort Game
// Clean Architecture Adapter Layer: IProfileRepository & ISolverAdapter

class GameAPI {
    constructor() {
        this.baseUrl = typeof window !== 'undefined' && window.location ? window.location.origin : '';
        this.isOnline = true;
    }

    async getProfile() {
        const local = localStorage.getItem('royal_nut_profile');
        let localData = null;
        try {
            if (local) localData = JSON.parse(local);
        } catch (e) { }

        try {
            const res = await fetch(`${this.baseUrl}/api/profile`);
            if (!res.ok) throw new Error('API failed');
            const data = await res.json();

            // Merge custom player name & progress from local if present
            if (localData) {
                if (localData.name && !localData.name.includes('Persian Master')) {
                    data.name = localData.name;
                }
                if (localData.lastLevelPlayed) {
                    data.lastLevelPlayed = Math.max(data.lastLevelPlayed || 1, localData.lastLevelPlayed);
                }
                if (localData.highestLevel) {
                    data.highestLevel = Math.max(data.highestLevel || 1, localData.highestLevel);
                }
            }

            localStorage.setItem('royal_nut_profile', JSON.stringify(data));
            return data;
        } catch (e) {
            console.warn('API offline, loading local profile:', e.message);
            return localData || {
                name: 'استاد پارسی',
                title: 'شاگرد زرگر (Goldsmith Apprentice)',
                coins: 500,
                level: 1,
                xp: 150,
                stars: 12,
                lastLevelPlayed: 1,
                highestLevel: 1
            };
        }
    }

    async saveProfile(profileData) {
        let merged = { ...profileData };
        try {
            const prev = localStorage.getItem('royal_nut_profile');
            if (prev) merged = { ...JSON.parse(prev), ...profileData };
        } catch (e) { }

        localStorage.setItem('royal_nut_profile', JSON.stringify(merged));
        try {
            const res = await fetch(`${this.baseUrl}/api/profile/save`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(merged)
            });
            if (res.ok) {
                const updated = await res.json();
                localStorage.setItem('royal_nut_profile', JSON.stringify(updated));
                return updated;
            }
        } catch (e) { }
        return merged;
    }

    saveLastLevelPlayed(levelIndex) {
        try {
            localStorage.setItem('persian_nut_last_level', levelIndex);
            this.saveProfile({ lastLevelPlayed: levelIndex });
        } catch (e) { }
    }

    async getHint(bolts) {
        const state = Array.isArray(bolts[0])
            ? bolts
            : bolts.map(b => (b.stack || []).map(n => n.colorKey || n));

        try {
            const res = await fetch(`${this.baseUrl}/api/solver/hint`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bolts: state })
            });
            if (!res.ok) throw new Error('Hint API error');
            return await res.json();
        } catch (e) {
            // Local client-side heuristic hint fallback
            return this.calculateLocalHint(state);
        }
    }

    async checkDeadlock(bolts) {
        const state = Array.isArray(bolts[0])
            ? bolts
            : bolts.map(b => (b.stack || []).map(n => n.colorKey || n));

        try {
            const res = await fetch(`${this.baseUrl}/api/solver/check-deadlock`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ bolts: state })
            });
            if (!res.ok) throw new Error('Deadlock API error');
            return await res.json();
        } catch (e) {
            // Local mathematical deadlock evaluation
            if (typeof NutSortRules !== 'undefined') {
                const isDeadlock = NutSortRules.isDeadlock(state);
                return { isDeadlock, legalMovesCount: isDeadlock ? 0 : 1 };
            }
            return { isDeadlock: false, legalMovesCount: 1 };
        }
    }

    async claimWinReward(stars = 3) {
        try {
            const res = await fetch(`${this.baseUrl}/api/rewards/win`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ stars })
            });
            return await res.json();
        } catch (e) {
            return { coinsEarned: stars * 50, xpEarned: stars * 35 };
        }
    }

    async getShop() {
        try {
            const res = await fetch(`${this.baseUrl}/api/shop`);
            return await res.json();
        } catch (e) {
            return { items: [], coins: 500 };
        }
    }

    async buyItem(itemId) {
        try {
            const res = await fetch(`${this.baseUrl}/api/shop/buy`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId })
            });
            return await res.json();
        } catch (e) {
            return { success: false, reason: 'Offline' };
        }
    }

    async getDailyChallenge() {
        try {
            const res = await fetch(`${this.baseUrl}/api/daily`);
            return await res.json();
        } catch (e) {
            return null;
        }
    }

    calculateLocalHint(boardState) {
        for (let from = 0; from < boardState.length; from++) {
            const sFrom = boardState[from];
            if (sFrom.length === 0) continue;
            const topColor = sFrom[sFrom.length - 1];

            for (let to = 0; to < boardState.length; to++) {
                if (from === to) continue;
                const sTo = boardState[to];
                if (sTo.length >= 4) continue;

                if (sTo.length === 0 || sTo[sTo.length - 1] === topColor) {
                    return {
                        hasHint: true,
                        optimalMove: { from, to, count: 1, color: topColor }
                    };
                }
            }
        }
        return { hasHint: false };
    }
}

window.api = new GameAPI();

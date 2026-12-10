// Levels configuration and procedural solvable generator for Persian Nut Sort

const NUT_COLORS = {
    TURQUOISE: {
        id: 'TURQUOISE',
        nameFa: 'فیروزه‌ای نیشابور',
        nameEn: 'Persian Turquoise',
        hex: 0x00d2d3,
        css: '#00d2d3',
        roughness: 0.18,
        metalness: 0.75,
        clearcoat: 0.6
    },
    SAFFRON: {
        id: 'SAFFRON',
        nameFa: 'طلای زعفرانی',
        nameEn: 'Saffron Gold',
        hex: 0xf1c40f,
        css: '#f1c40f',
        roughness: 0.22,
        metalness: 0.88,
        clearcoat: 0.7
    },
    POMEGRANATE: {
        id: 'POMEGRANATE',
        nameFa: 'لعل اناری',
        nameEn: 'Ruby Pomegranate',
        hex: 0xee5253,
        css: '#ee5253',
        roughness: 0.25,
        metalness: 0.7,
        clearcoat: 0.5
    },
    LAPIS: {
        id: 'LAPIS',
        nameFa: 'آبی لاجوردی',
        nameEn: 'Lapis Lazuli',
        hex: 0x2e86de,
        css: '#2e86de',
        roughness: 0.2,
        metalness: 0.8,
        clearcoat: 0.6
    },
    EMERALD: {
        id: 'EMERALD',
        nameFa: 'سبز زمردی',
        nameEn: 'Persian Emerald',
        hex: 0x10ac84,
        css: '#10ac84',
        roughness: 0.22,
        metalness: 0.75,
        clearcoat: 0.6
    },
    AMETHYST: {
        id: 'AMETHYST',
        nameFa: 'یاقوت ارغوانی',
        nameEn: 'Royal Amethyst',
        hex: 0x8854d0,
        css: '#8854d0',
        roughness: 0.2,
        metalness: 0.82,
        clearcoat: 0.6
    },
    AMBER: {
        id: 'AMBER',
        nameFa: 'کهربای پارسی',
        nameEn: 'Persian Amber',
        hex: 0xe67e22,
        css: '#e67e22',
        roughness: 0.25,
        metalness: 0.85,
        clearcoat: 0.5
    }
};

const STACK_MAX = 4;

// Curated handcrafted levels
const PRESET_LEVELS = [
    {
        id: 1,
        titleFa: 'مرحله ۱: شکوه فیروزه (آغاز سفر)',
        titleEn: 'Level 1: Glory of Turquoise',
        minMoves: 3,
        bolts: [
            ['TURQUOISE', 'TURQUOISE', 'TURQUOISE', 'SAFFRON'],
            ['SAFFRON', 'SAFFRON', 'SAFFRON', 'TURQUOISE'],
            [] // buffer empty bolt
        ]
    },
    {
        id: 2,
        titleFa: 'مرحله ۲: باغ زرین زعفران',
        titleEn: 'Level 2: Saffron Garden',
        minMoves: 7,
        bolts: [
            ['TURQUOISE', 'TURQUOISE', 'SAFFRON', 'POMEGRANATE'],
            ['SAFFRON', 'POMEGRANATE', 'POMEGRANATE', 'TURQUOISE'],
            ['POMEGRANATE', 'SAFFRON', 'SAFFRON', 'TURQUOISE'],
            []
        ]
    },
    {
        id: 3,
        titleFa: 'مرحله ۳: ایوان لاجورد نیشابور',
        titleEn: 'Level 3: Lapis Pavilion',
        minMoves: 10,
        bolts: [
            ['TURQUOISE', 'SAFFRON', 'POMEGRANATE', 'TURQUOISE'],
            ['SAFFRON', 'TURQUOISE', 'SAFFRON', 'POMEGRANATE'],
            ['POMEGRANATE', 'POMEGRANATE', 'TURQUOISE', 'SAFFRON'],
            [],
            []
        ]
    },
    {
        id: 4,
        titleFa: 'مرحله ۴: سرسرای یاقوت و لاجورد',
        titleEn: 'Level 4: Royal Court of Rubies',
        minMoves: 8,
        bolts: [
            ['EMERALD', 'POMEGRANATE', 'POMEGRANATE', 'LAPIS'],
            ['SAFFRON', 'SAFFRON', 'SAFFRON', 'SAFFRON'],
            ['EMERALD', 'POMEGRANATE', 'LAPIS', 'LAPIS'],
            ['EMERALD', 'EMERALD', 'POMEGRANATE', 'LAPIS'],
            [],
            []
        ]
    },
    {
        id: 5,
        titleFa: 'مرحله ۵: عمارت انار و مرمر',
        titleEn: 'Level 5: Pomegranate Manor',
        minMoves: 15,
        bolts: [
            ["EMERALD", "TURQUOISE", "POMEGRANATE", "SAFFRON"],
            ["EMERALD", "TURQUOISE", "LAPIS", "LAPIS"],
            ["POMEGRANATE", "POMEGRANATE", "EMERALD", "TURQUOISE"],
            ["SAFFRON", "SAFFRON", "TURQUOISE", "SAFFRON"],
            ["LAPIS", "EMERALD", "POMEGRANATE", "LAPIS"],
            [],
            []
        ]
    },
    {
        id: 6,
        titleFa: 'مرحله ۶: گنجینه میناکاری',
        titleEn: 'Level 6: Minakari Treasury',
        minMoves: 19,
        bolts: [
            ["TURQUOISE", "POMEGRANATE", "EMERALD", "LAPIS"],
            ["SAFFRON", "AMETHYST", "AMETHYST", "LAPIS"],
            ["LAPIS", "SAFFRON", "AMETHYST", "TURQUOISE"],
            ["EMERALD", "LAPIS", "POMEGRANATE", "TURQUOISE"],
            ["SAFFRON", "EMERALD", "EMERALD", "POMEGRANATE"],
            ["TURQUOISE", "POMEGRANATE", "SAFFRON", "AMETHYST"],
            [],
            []
        ]
    },
    {
        id: 7,
        titleFa: 'مرحله ۷: ایوان زمرد و کهربا',
        titleEn: 'Level 7: Emerald & Amber Portico',
        minMoves: 20,
        bolts: [
            ["EMERALD", "AMBER", "AMETHYST", "POMEGRANATE"],
            ["AMBER", "EMERALD", "POMEGRANATE", "AMETHYST"],
            ["LAPIS", "SAFFRON", "AMBER", "POMEGRANATE"],
            ["SAFFRON", "LAPIS", "AMETHYST", "POMEGRANATE"],
            ["AMETHYST", "SAFFRON", "EMERALD", "LAPIS"],
            ["AMBER", "LAPIS", "SAFFRON", "EMERALD"],
            [],
            []
        ]
    },
    {
        id: 8,
        titleFa: 'مرحله ۸: شبستان کهربای کهن',
        titleEn: 'Level 8: Ancient Amber Chamber',
        minMoves: 20,
        bolts: [
            ["TURQUOISE", "POMEGRANATE", "AMBER", "LAPIS"],
            ["SAFFRON", "AMETHYST", "AMBER", "LAPIS"],
            ["LAPIS", "SAFFRON", "AMETHYST", "TURQUOISE"],
            ["LAPIS", "AMBER", "POMEGRANATE", "TURQUOISE"],
            ["SAFFRON", "SAFFRON", "AMETHYST", "POMEGRANATE"],
            ["POMEGRANATE", "AMBER", "TURQUOISE", "AMETHYST"],
            [],
            []
        ]
    },
    {
        id: 9,
        titleFa: 'مرحله ۹: تالار الماس و تخت طاووس',
        titleEn: 'Level 9: Imperial Peacock Throne',
        minMoves: 24,
        bolts: [
            ["TURQUOISE", "LAPIS", "AMETHYST", "EMERALD"],
            ["SAFFRON", "POMEGRANATE", "AMBER", "TURQUOISE"],
            ["AMETHYST", "EMERALD", "SAFFRON", "LAPIS"],
            ["POMEGRANATE", "AMBER", "TURQUOISE", "AMETHYST"],
            ["LAPIS", "SAFFRON", "EMERALD", "POMEGRANATE"],
            ["AMBER", "TURQUOISE", "POMEGRANATE", "SAFFRON"],
            ["EMERALD", "AMETHYST", "LAPIS", "AMBER"],
            []
        ]
    }
];

/**
 * Builds a puzzle by making reversible moves away from a solved board.
 *
 * A naive reverse shuffle can produce a board whose last shuffle move cannot
 * be undone under the game's batch/color rules. Here every candidate is chosen
 * so its inverse is a legal forward move that transfers exactly the same batch.
 * Replaying the inverses in reverse order therefore always reaches the goal.
 */
function createReversibleShuffledState(colorKeys, emptyBolts, shuffleMoves, rng) {
    const state = colorKeys.map(color => Array(STACK_MAX).fill(color));
    for (let i = 0; i < emptyBolts; i++) state.push([]);

    const stateKey = bolts => bolts.map(bolt => bolt.join(',')).join('|');
    const seen = new Set([stateKey(state)]);
    let previousMove = null;

    for (let step = 0; step < shuffleMoves; step++) {
        const candidates = [];

        for (let from = 0; from < state.length; from++) {
            const source = state[from];
            if (source.length === 0) continue;

            const color = source[source.length - 1];
            let topRun = 1;
            while (topRun < source.length && source[source.length - 1 - topRun] === color) {
                topRun++;
            }

            for (let count = 1; count <= topRun; count++) {
                const remainingLength = source.length - count;
                const remainingTop = remainingLength > 0 ? source[remainingLength - 1] : null;

                // The inverse move must be allowed to land back on this source.
                if (remainingTop !== null && remainingTop !== color) continue;

                for (let to = 0; to < state.length; to++) {
                    if (to === from) continue;
                    const target = state[to];
                    if (target.length + count > STACK_MAX) continue;

                    // If the source becomes empty, the moved batch must not merge
                    // with the same color on the target or the inverse would move too much.
                    if (remainingLength === 0 && target.length > 0 && target[target.length - 1] === color) {
                        continue;
                    }

                    // Avoid immediately walking back to the previous state.
                    if (previousMove && previousMove.from === to && previousMove.to === from) {
                        continue;
                    }

                    const next = state.map(bolt => bolt.slice());
                    const moving = next[from].splice(next[from].length - count, count);
                    next[to].push(...moving);
                    const key = stateKey(next);
                    if (seen.has(key)) continue;

                    candidates.push({
                        from,
                        to,
                        count,
                        key,
                        disruptive: target.length > 0 && target[target.length - 1] !== color
                    });
                }
            }
        }

        if (candidates.length === 0) break;
        const disruptive = candidates.filter(candidate => candidate.disruptive);
        const pool = disruptive.length > 0 ? disruptive : candidates;
        const move = pool[Math.floor(rng() * pool.length)];
        const moving = state[move.from].splice(state[move.from].length - move.count, move.count);
        state[move.to].push(...moving);
        seen.add(move.key);
        previousMove = move;
    }

    return state;
}

// Guaranteed-solvable random generator using reversible reverse play.
function generateSolvableLevel(colorCount = 4, emptyBolts = 2, shuffleMoves = 35) {
    const colorKeys = Object.keys(NUT_COLORS).slice(0, colorCount);
    const state = createReversibleShuffledState(colorKeys, emptyBolts, shuffleMoves, Math.random);

    return {
        id: Date.now(),
        titleFa: `مرحله پویا (${colorCount} رنگ)`,
        titleEn: `Endless Level (${colorCount} Colors)`,
        bolts: state
    };
}

// Deterministic Infinite Level Generator using Mulberry32 PRNG
function getLevel(levelNumber = 1) {
    if (levelNumber <= PRESET_LEVELS.length) {
        return PRESET_LEVELS[levelNumber - 1];
    }

    // Seeded PRNG for deterministic, reproducible infinite levels
    function seededRandom(seed) {
        let s = seed + 0x6D2B79F5;
        return function() {
            let t = s += 0x6D2B79F5;
            t = Math.imul(t ^ t >>> 15, t | 1);
            t ^= t + Math.imul(t ^ t >>> 7, t | 61);
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }

    const rng = seededRandom(levelNumber * 1000 + 42);

    let colorsCount = 4;
    let emptyBolts = 2;
    let difficulty = 'MEDIUM';

    if (levelNumber <= 10) {
        colorsCount = 4;
        emptyBolts = 2;
        difficulty = 'متوسط (Medium)';
    } else if (levelNumber <= 25) {
        colorsCount = 5;
        emptyBolts = 2;
        difficulty = 'سخت (Hard)';
    } else if (levelNumber <= 50) {
        colorsCount = 6;
        emptyBolts = 2;
        difficulty = 'حرفه‌ای (Expert)';
    } else {
        colorsCount = (levelNumber % 2 === 0) ? 6 : 7;
        emptyBolts = (colorsCount === 7) ? 3 : 2;
        difficulty = 'استاد شاهی (Master)';
    }

    const colorKeys = Object.keys(NUT_COLORS).slice(0, colorsCount);
    const shuffleSteps = 35 + Math.min(levelNumber * 2, 75);
    const state = createReversibleShuffledState(colorKeys, emptyBolts, shuffleSteps, rng);

    // Mark mystery nuts for level >= 8 on deeper layers
    const mysteryMap = {};
    if (levelNumber >= 8) {
        state.forEach((bolt, bIdx) => {
            if (bolt.length >= 3 && (bIdx % 2 === 0)) {
                mysteryMap[`${bIdx}:0`] = true;
            }
        });
    }

    const faLvl = (typeof window !== 'undefined' && window.toPersianDigits) ? window.toPersianDigits(levelNumber) : levelNumber;
    return {
        id: levelNumber,
        levelNumber: levelNumber,
        titleFa: `مرحله سلطنتی ${faLvl}`,
        titleEn: `Royal Level ${levelNumber}`,
        difficulty: difficulty,
        minMoves: 10 + Math.min(Math.floor(levelNumber * 0.4), 18),
        mysteryMap: mysteryMap,
        bolts: state
    };
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        NUT_COLORS,
        STACK_MAX,
        PRESET_LEVELS,
        getLevel,
        generateSolvableLevel
    };
}

if (typeof window !== 'undefined') {
    window.NUT_COLORS = NUT_COLORS;
    window.STACK_MAX = STACK_MAX;
    window.PRESET_LEVELS = PRESET_LEVELS;
    window.getLevel = getLevel;
    window.generateSolvableLevel = generateSolvableLevel;
}


/**
 * Regression tests for mobile render-quality detection and level-win haptics.
 * Uses only Node built-ins; no browser or DOM test dependency is required.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { GameConfig } = require('../js/core/config.js');
const NutSortRules = require('../js/core/rules.js');
const { GameStateStore } = require('../js/core/state.js');
const GameUseCases = require('../js/usecases/gameUseCases.js');
const DOMHUDView = require('../js/adapters/hudView.js');

let passedTests = 0;
function test(description, fn) {
    try {
        fn();
        passedTests++;
        console.log(`  ✓ ${description}`);
    } catch (error) {
        console.error(`  ❌ FAILED: ${description}`);
        console.error(error);
        process.exit(1);
    }
}

const deviceProfileSource = fs.readFileSync(
    path.join(__dirname, '..', 'js', 'core', 'deviceProfile.js'),
    'utf8'
);

function detectProfile({ userAgent, coarse, cores, memory, dpr, override = null }) {
    const window = {
        devicePixelRatio: dpr,
        matchMedia: () => ({ matches: coarse }),
        GameConfig
    };
    const context = {
        window,
        navigator: {
            userAgent,
            hardwareConcurrency: cores,
            deviceMemory: memory
        },
        localStorage: {
            getItem: key => key === GameConfig.STORAGE_KEYS.QUALITY_OVERRIDE ? override : null
        }
    };

    vm.runInNewContext(deviceProfileSource, context);
    return window.DeviceProfile;
}

function createMoveUseCase(board, events) {
    const store = new GameStateStore();
    store.resetBoardForLevel(1, 'مرحله ۱', 1, board);

    const noop = () => {};
    const feedback = {};
    [
        'triggerSelect', 'triggerLand', 'triggerError', 'triggerBoltComplete',
        'triggerMysteryReveal', 'triggerVictory', 'triggerStarPop'
    ].forEach(method => {
        feedback[method] = () => events.push(method);
    });

    const useCases = new GameUseCases({
        store,
        rules: NutSortRules,
        config: GameConfig,
        view3d: {
            clearTargetIndicators: noop,
            animateCascadingMove: ({ onComplete }) => onComplete(),
            addCompletedSpiral: noop,
            removeCompletedSpiral: noop,
            revealMysteryNutMesh: noop,
            spawnVictoryFX: noop
        },
        viewHUD: {
            showVictoryModal: noop,
            updateProfileDisplay: noop,
            safeTimeout: noop
        },
        audio: {
            playFlight: noop,
            playClink: noop,
            playWin: noop,
            playBoltComplete: noop,
            playMysteryReveal: noop
        },
        feedback,
        storage: {
            saveLastLevelPlayed: noop,
            saveProfile: async () => ({})
        },
        solver: {
            checkDeadlock: async () => ({ isDeadlock: false })
        },
        levelRepo: {
            getColorHex: () => 0x00d2d3
        }
    });

    return { store, useCases };
}

function restoreGlobal(key, value) {
    if (value === undefined) delete global[key];
    else global[key] = value;
}

console.log('\n📱 Mobile render-quality regressions');

test('Retina iPhone uses antialiased MID quality instead of LOW', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        coarse: true,
        cores: 6,
        memory: undefined,
        dpr: 3
    });
    assert.strictEqual(profile.tier, 'MID');
    assert.strictEqual(profile.params.antialias, true);
    assert.strictEqual(profile.params.shadows.enabled, true);
});

test('High-DPR modern Android uses MID quality', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile',
        coarse: true,
        cores: 8,
        memory: 8,
        dpr: 2.75
    });
    assert.strictEqual(profile.tier, 'MID');
});

test('Genuinely limited phone hardware still uses LOW quality', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 10) Chrome/120.0 Mobile',
        coarse: true,
        cores: 4,
        memory: 2,
        dpr: 2
    });
    assert.strictEqual(profile.tier, 'LOW');
});

test('High-DPR desktop remains on HIGH quality', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        coarse: false,
        cores: 8,
        memory: 8,
        dpr: 3
    });
    assert.strictEqual(profile.tier, 'HIGH');
});

test('Manual quality override still wins over automatic detection', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 10) Chrome/120.0 Mobile',
        coarse: true,
        cores: 2,
        memory: 2,
        dpr: 3,
        override: 'HIGH'
    });
    assert.strictEqual(profile.tier, 'HIGH');
});

console.log('\n📳 Level-win haptic regressions');

test('Winning move triggers no landing, completion, or victory vibration', () => {
    const events = [];
    const { store, useCases } = createMoveUseCase([
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['TURQUOISE'],
        []
    ], events);

    store.setSelectedBatch(1, { colorKey: 'TURQUOISE', count: 1 });
    useCases.executeMove(1, 0);

    assert.strictEqual(store.getStatus(), 'WON');
    assert.deepStrictEqual(events, []);
});

test('Ordinary move keeps its normal landing vibration', () => {
    const events = [];
    const { store, useCases } = createMoveUseCase([
        ['TURQUOISE', 'SAFFRON'],
        ['TURQUOISE'],
        []
    ], events);

    store.setSelectedBatch(1, { colorKey: 'TURQUOISE', count: 1 });
    useCases.executeMove(1, 2);

    assert.deepStrictEqual(events, ['triggerLand']);
});

test('Victory stars retain visuals and sound without haptics', () => {
    const previous = {
        document: global.document,
        sounds: global.sounds,
        setInterval: global.setInterval,
        clearInterval: global.clearInterval
    };

    const stars = [];
    let soundPops = 0;
    let hapticPops = 0;

    try {
        global.document = {
            getElementById: id => id === 'win-stars' ? {
                innerHTML: '',
                appendChild: star => stars.push(star)
            } : null,
            createElement: () => {
                const star = {
                    className: '',
                    textContent: '',
                    popActive: false,
                    classList: null
                };
                star.classList = {
                    add: name => {
                        if (name === 'pop-active') star.popActive = true;
                    }
                };
                return star;
            },
            querySelectorAll: selector => selector === '.win-star-item.earned'
                ? stars.filter(star => star.className.includes('earned'))
                : []
        };
        global.sounds = {
            playStarPop: () => soundPops++,
            playCoinTick: () => {}
        };
        global.setInterval = () => 1;
        global.clearInterval = () => {};

        const hud = new DOMHUDView(GameConfig, {
            triggerStarPop: () => hapticPops++
        });
        hud.safeTimeout = fn => fn();
        hud.showVictoryModal(3, 0);

        assert.strictEqual(stars.length, 3);
        assert.strictEqual(stars.filter(star => star.popActive).length, 3);
        assert.strictEqual(soundPops, 3);
        assert.strictEqual(hapticPops, 0);
    } finally {
        Object.entries(previous).forEach(([key, value]) => restoreGlobal(key, value));
    }
});

console.log(`\n🎉 ALL ${passedTests} MOBILE REGRESSION TESTS PASSED!\n`);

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

test('Retina iPhone uses antialiased MID quality with ultra-fast MatCap mode and no shadow pass', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
        coarse: true,
        cores: 6,
        memory: undefined,
        dpr: 3
    });
    assert.strictEqual(profile.tier, 'MID');
    assert.strictEqual(profile.params.antialias, true);
    assert.strictEqual(profile.params.renderMode, 'matcap');
    assert.strictEqual(profile.params.shadows.enabled, false);
    assert.strictEqual(profile.params.nut.includeInnerThread, false);
});

test('High-DPR modern Android (e.g. Redmi Note 12) uses MID quality with MatCap shader pipeline', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Mobile',
        coarse: true,
        cores: 8,
        memory: 8,
        dpr: 2.75
    });
    assert.strictEqual(profile.tier, 'MID');
    assert.strictEqual(profile.params.renderMode, 'matcap');
    assert.strictEqual(profile.params.shadows.enabled, false);
    assert(profile.params.maxPixelRatio <= 1.6);
});

test('Known budget/mid-range mobile GPUs (Adreno 610, Mali-G52) are recognized for aggressive DPR cap', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 13; Redmi Note 12) Chrome/131.0 Mobile',
        coarse: true,
        cores: 8,
        memory: 4,
        dpr: 2.75
    });
    assert.strictEqual(profile.isWeakMobileGPU('Adreno (TM) 610'), true);
    assert.strictEqual(profile.isWeakMobileGPU('ARM Mali-G52 MC2'), true);
    assert.strictEqual(profile.isWeakMobileGPU('Apple GPU'), false);
    assert.strictEqual(profile.isWeakMobileGPU('NVIDIA GeForce RTX 4080'), false);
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

test('HIGH desktop tier retains PBR + Soft Shadows pipeline', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        coarse: false,
        cores: 8,
        memory: 8,
        dpr: 3
    });
    assert.strictEqual(profile.tier, 'HIGH');
    assert.strictEqual(profile.params.renderMode, 'pbr');
    assert.strictEqual(profile.params.shadows.enabled, true);
    assert.strictEqual(profile.params.nut.includeInnerThread, true);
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

test('Retina iPhone with Safari 4-core cap still uses antialiased MID quality', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)',
        coarse: true,
        cores: 4,
        memory: undefined,
        dpr: 3
    });
    assert.strictEqual(profile.tier, 'MID');
    assert.strictEqual(profile.params.antialias, true);
    assert.strictEqual(profile.params.precision, 'highp');
});

test('LOW tier keeps highp precision for clean metallic threads', () => {
    const profile = detectProfile({
        userAgent: 'Mozilla/5.0 (Linux; Android 10) Chrome/120.0 Mobile',
        coarse: true,
        cores: 2,
        memory: 2,
        dpr: 2
    });
    assert.strictEqual(profile.tier, 'LOW');
    assert.strictEqual(profile.params.precision, 'highp');
});

test('Victory audio does not clash bolt-complete chime with win fanfare and is idempotent', () => {
    const store = new GameStateStore();
    store.resetBoardForLevel(1, 'مرحله ۱', 1, [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['TURQUOISE'],
        []
    ]);

    const audioEvents = [];
    const noop = () => {};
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
            playFlight: () => audioEvents.push('flight'),
            playClink: () => audioEvents.push('clink'),
            playWin: () => audioEvents.push('win'),
            playBoltComplete: () => audioEvents.push('boltComplete'),
            playMysteryReveal: () => audioEvents.push('mystery')
        },
        feedback: {
            triggerSelect: noop, triggerLand: noop, triggerError: noop,
            triggerBoltComplete: noop, triggerMysteryReveal: noop,
            triggerVictory: noop, triggerStarPop: noop
        },
        storage: {
            saveLastLevelPlayed: noop,
            saveProfile: async () => ({})
        },
        solver: { checkDeadlock: async () => ({ isDeadlock: false }) },
        levelRepo: { getColorHex: () => 0x00d2d3 }
    });

    store.setSelectedBatch(1, { colorKey: 'TURQUOISE', count: 1 });
    useCases.executeMove(1, 0);
    // Calling handleVictory a second time must be a complete no-op
    useCases.handleVictory();

    assert.strictEqual(store.getStatus(), 'WON');
    assert.strictEqual(store.getSnapshot().usedUndo, false);
    assert.strictEqual(audioEvents.filter(e => e === 'win').length, 1);
    assert.strictEqual(audioEvents.filter(e => e === 'boltComplete').length, 0);
});

test('GameStateStore tracks usedUndo accurately for Strategic Genius trophy', () => {
    const store = new GameStateStore();
    store.resetBoardForLevel(1, 'مرحله ۱', 3, [['TURQUOISE'], []]);
    store.applyMove(0, 1, 1, false);
    assert.strictEqual(store.getSnapshot().usedUndo, false);
    store.popUndoMove();
    assert.strictEqual(store.getSnapshot().usedUndo, true);
});

test('SoundManager enforces limiter bus, voice cap, and stopAll()', () => {
    const SoundManager = require('../js/audio.js');
    let createdOscs = 0;
    let stoppedOscs = 0;
    let compressorCreated = false;

    const prevWindow = global.window;
    try {
        global.window = {
            AudioContext: class MockAudioContext {
                constructor() {
                    this.state = 'running';
                    this.currentTime = 1.0;
                    this.destination = { connect() {} };
                }
                createGain() {
                    return {
                        gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} },
                        connect() {},
                        disconnect() {}
                    };
                }
                createDynamicsCompressor() {
                    compressorCreated = true;
                    const p = { setValueAtTime() {} };
                    return { threshold: p, knee: p, ratio: p, attack: p, release: p, connect() {} };
                }
                createOscillator() {
                    createdOscs++;
                    return {
                        type: 'sine',
                        frequency: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
                        connect() {},
                        disconnect() {},
                        start() {},
                        stop() { stoppedOscs++; }
                    };
                }
                resume() { return Promise.resolve(); }
            }
        };

        const sm = new SoundManager();
        sm.init();
        assert.strictEqual(compressorCreated, true);

        // Try spawning 60 tones rapidly -> hard capped at MAX_ACTIVE_VOICES (24)
        for (let i = 0; i < 60; i++) {
            sm._playTone({ freq: 440 + i, duration: 0.5 });
        }
        assert.strictEqual(createdOscs, sm.MAX_ACTIVE_VOICES);
        assert.strictEqual(sm.activeVoices.size, sm.MAX_ACTIVE_VOICES);

        sm.stopAll();
        assert.strictEqual(sm.activeVoices.size, 0);
        assert.ok(stoppedOscs >= sm.MAX_ACTIVE_VOICES);
    } finally {
        restoreGlobal('window', prevWindow);
    }
});

test('GameScene.updateAnimations removes animation before invoking onComplete (prevents crash-loop freeze)', () => {
    const sceneSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'scene.js'), 'utf8');
    const spliceIdx = sceneSrc.indexOf('this.activeAnimations.splice(i, 1);');
    const cbIdx = sceneSrc.indexOf('anim.onComplete();', spliceIdx);
    assert(spliceIdx > 0, 'updateAnimations must splice finished animation');
    assert(cbIdx > spliceIdx, 'splice must happen BEFORE anim.onComplete() to prevent infinite 60fps re-execution');
});

test('Edge bundle is fresh and free of victory crash and Retina demotion regressions', () => {
    const bundle = fs.readFileSync(path.join(__dirname, '..', 'dist', 'arvan-edge-bundle.js'), 'utf8');
    assert(!bundle.includes('snapshot.undoStack.length'), 'Bundle must not ship the snapshot.undoStack.length crash bug');
    assert(!bundle.includes('dpr > 2.6'), 'Bundle must not demote Retina devices by DPR');
    assert(bundle.includes('/api/rewards/win'), 'Bundle must serve /api/rewards/win JSON route');
    assert(bundle.includes('createDynamicsCompressor'), 'Bundle must include anti-clipping audio compressor');
    assert(bundle.includes('PMREMGenerator'), 'Bundle must include studio IBL PMREM environment');
    assert(bundle.includes('MeshMatcapMaterial'), 'Bundle must include mobile MatCap pipeline');
    assert(bundle.includes('createStudioMatcaps'), 'Bundle must include Studio MatCap generator');
    assert(bundle.includes('isWeakMobileGPU'), 'Bundle must include GPU-aware pixelRatio detector');
    assert(bundle.includes('alpha: false'), 'Bundle must use opaque WebGL swapchain for Chrome Android overlay');
});

console.log(`\n🎉 ALL ${passedTests} MOBILE REGRESSION TESTS PASSED!\n`);

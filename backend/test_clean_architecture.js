/**
 * Automated Verification Suite for Clean Architecture, SSOT, SOLID & Race Condition Prevention
 * Tests Domain Rules, Reactive State Machine, Concurrency Locks, Use Cases, and Edge Worker.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('====================================================================');
console.log('🛡️ CLEAN ARCHITECTURE, SSOT & RACE CONDITION VERIFICATION SUITE');
console.log('====================================================================\n');

// 1. Load Domain Modules
const { GameConfig, toPersianDigits } = require('../js/core/config.js');
const NutSortRules = require('../js/core/rules.js');
const { GameStateStore, GameStatus } = require('../js/core/state.js');
const DeviceFeedbackAdapter = require('../js/adapters/feedbackAdapter.js');
const LevelRepository = require('../js/adapters/levelRepository.js');
const GameUseCases = require('../js/usecases/gameUseCases.js');

let passedTests = 0;
function test(desc, fn) {
    try {
        fn();
        passedTests++;
        console.log(`  ✓ ${desc}`);
    } catch (err) {
        console.error(`  ❌ FAILED: ${desc}`);
        console.error(err);
        process.exit(1);
    }
}

// -----------------------------------------------------------------------------
// Test Group 1: Configuration & Zero Magic Numbers
// -----------------------------------------------------------------------------
console.log('📐 Group 1: GameConfig & Persian Utilities');

test('GameConfig is frozen and immutable', () => {
    assert(Object.isFrozen(GameConfig), 'GameConfig must be frozen');
    assert(Object.isFrozen(GameConfig.PHYSICS), 'PHYSICS config must be frozen');
    assert(Object.isFrozen(GameConfig.ANIMATION), 'ANIMATION config must be frozen');
    assert(Object.isFrozen(GameConfig.ECONOMY), 'ECONOMY config must be frozen');
});

test('Physics dimensions are properly defined', () => {
    assert.strictEqual(GameConfig.PHYSICS.STACK_MAX, 4);
    assert.strictEqual(GameConfig.PHYSICS.BOLT_SPACING, 1.35);
    assert.strictEqual(GameConfig.PHYSICS.MAX_EXTRA_BOLTS, 2);
    assert.strictEqual(GameConfig.PHYSICS.BASE_HOVER_Y, 2.45);
});

test('Universal Persian Digits conversion formats 0-9 to ۰-۹', () => {
    assert.strictEqual(toPersianDigits(0), '۰');
    assert.strictEqual(toPersianDigits(1403), '۱۴۰۳');
    assert.strictEqual(toPersianDigits('Level 4: Court 15'), 'Level ۴: Court ۱۵');
});

// -----------------------------------------------------------------------------
// Test Group 2: Pure Domain Rules (NutSortRules)
// -----------------------------------------------------------------------------
console.log('\n🧠 Group 2: Pure Domain Rules (NutSortRules)');

test('canMove rejects moving from an empty bolt', () => {
    assert.strictEqual(NutSortRules.canMove([], ['TURQUOISE']), false);
});

test('canMove rejects moving to a full bolt (stack max = 4)', () => {
    const full = ['TURQUOISE', 'TURQUOISE', 'TURQUOISE', 'TURQUOISE'];
    assert.strictEqual(NutSortRules.canMove(['TURQUOISE'], full), false);
});

test('canMove rejects moving from an already completed bolt', () => {
    const completed = ['SAFFRON', 'SAFFRON', 'SAFFRON', 'SAFFRON'];
    assert.strictEqual(NutSortRules.canMove(completed, []), false);
});

test('canMove allows moving to an empty bolt', () => {
    assert.strictEqual(NutSortRules.canMove(['POMEGRANATE'], []), true);
});

test('canMove allows moving when top nut colors match', () => {
    assert.strictEqual(NutSortRules.canMove(['TURQUOISE', 'SAFFRON'], ['SAFFRON']), true);
});

test('canMove rejects moving when top nut colors mismatch', () => {
    assert.strictEqual(NutSortRules.canMove(['TURQUOISE', 'SAFFRON'], ['POMEGRANATE']), false);
});

test('getContiguousTopBatch correctly identifies contiguous nut stacks', () => {
    const stack = ['TURQUOISE', 'SAFFRON', 'SAFFRON', 'SAFFRON'];
    const batch = NutSortRules.getContiguousTopBatch(stack);
    assert.strictEqual(batch.colorKey, 'SAFFRON');
    assert.strictEqual(batch.count, 3);
});

test('calculateTransferrableCount respects available space', () => {
    const targetLength = 2; // max 4 => 2 spaces free
    const transferrable = NutSortRules.calculateTransferrableCount(3, targetLength, 4);
    assert.strictEqual(transferrable, 2);
});

test('isBoltComplete accurately verifies 4 identical nuts', () => {
    assert.strictEqual(NutSortRules.isBoltComplete(['EMERALD', 'EMERALD', 'EMERALD', 'EMERALD'], 4), true);
    assert.strictEqual(NutSortRules.isBoltComplete(['EMERALD', 'EMERALD', 'EMERALD'], 4), false);
    assert.strictEqual(NutSortRules.isBoltComplete(['EMERALD', 'EMERALD', 'EMERALD', 'LAPIS'], 4), false);
});

test('isLevelComplete verifies victory condition', () => {
    const victoryBoard = [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['SAFFRON', 'SAFFRON', 'SAFFRON', 'SAFFRON'],
        []
    ];
    assert.strictEqual(NutSortRules.isLevelComplete(victoryBoard, 4), true);

    const nonVictoryBoard = [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['SAFFRON', 'SAFFRON', 'SAFFRON', 'TURQUOISE'],
        ['SAFFRON']
    ];
    assert.strictEqual(NutSortRules.isLevelComplete(nonVictoryBoard, 4), false);
});

test('validateLevelLayout rejects orphan color counts that can never satisfy victory', () => {
    const invalidBoard = [
        ['POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE'],
        ['POMEGRANATE', 'LAPIS', 'LAPIS', 'LAPIS'],
        []
    ];
    const result = NutSortRules.validateLevelLayout(invalidBoard, 4);

    assert.strictEqual(result.valid, false);
    assert.strictEqual(result.colorCounts.POMEGRANATE, 5);
    assert.strictEqual(result.colorCounts.LAPIS, 3);
    assert(result.errors.some(error => error.includes('POMEGRANATE count 5')));
});

test('validateLevelLayout accepts balanced color groups and legal capacities', () => {
    const validBoard = [
        ['TURQUOISE', 'SAFFRON', 'TURQUOISE', 'SAFFRON'],
        ['SAFFRON', 'TURQUOISE', 'SAFFRON', 'TURQUOISE'],
        [],
        []
    ];
    assert.strictEqual(NutSortRules.validateLevelLayout(validBoard, 4).valid, true);
});

test('isDeadlock accurately identifies board with 0 legal moves', () => {
    const deadlockBoard = [
        ['TURQUOISE', 'SAFFRON', 'TURQUOISE', 'SAFFRON'],
        ['SAFFRON', 'TURQUOISE', 'SAFFRON', 'TURQUOISE']
    ];
    assert.strictEqual(NutSortRules.isDeadlock(deadlockBoard, 4), true);
});

test('calculateStars awards 3, 2, or 1 stars based on par targets', () => {
    const par = 8;
    assert.strictEqual(NutSortRules.calculateStars(8, par), 3);
    assert.strictEqual(NutSortRules.calculateStars(10, par), 3); // 8 + 2
    assert.strictEqual(NutSortRules.calculateStars(11, par), 2); // 8 + 3
    assert.strictEqual(NutSortRules.calculateStars(14, par), 2); // 8 + 6
    assert.strictEqual(NutSortRules.calculateStars(15, par), 1); // 8 + 7
});

// -----------------------------------------------------------------------------
// Test Group 3: Single Source of Truth (SSOT) & State Machine
// -----------------------------------------------------------------------------
console.log('\n🔒 Group 3: SSOT State Store & Concurrency Locks');

test('GameStateStore initializes with UNINITIALIZED status', () => {
    const store = new GameStateStore();
    assert.strictEqual(store.getStatus(), GameStatus.UNINITIALIZED);
});

test('resetBoardForLevel sets IDLE and populates canonical board', () => {
    const store = new GameStateStore();
    const initialBolts = [
        ['TURQUOISE', 'SAFFRON'],
        ['SAFFRON', 'TURQUOISE'],
        []
    ];
    store.resetBoardForLevel(4, 'مرحله سلطنتی ۴', 8, initialBolts);

    assert.strictEqual(store.getStatus(), GameStatus.IDLE);
    const snapshot = store.getSnapshot();
    assert.strictEqual(snapshot.levelId, 4);
    assert.strictEqual(snapshot.bolts.length, 3);
    assert.strictEqual(snapshot.movesCount, 0);
    assert.strictEqual(snapshot.status, GameStatus.IDLE);
});

test('Atomic Concurrency Lock blocks secondary lock acquisition', () => {
    const store = new GameStateStore();
    store.resetBoardForLevel(1, 'مرحله ۱', 8, [['TURQUOISE'], []]);

    assert.strictEqual(store.canAcceptInput(), true);

    const acquired = store.acquireAnimationLock();
    assert.strictEqual(acquired, true, 'First lock acquisition should succeed');
    assert.strictEqual(store.getStatus(), GameStatus.ANIMATING);
    assert.strictEqual(store.isBusy(), true);
    assert.strictEqual(store.canAcceptInput(), false);

    const concurrentAcquire = store.acquireAnimationLock();
    assert.strictEqual(concurrentAcquire, false, 'Concurrent lock acquisition MUST be rejected to prevent race conditions');

    store.releaseAnimationLock(GameStatus.IDLE);
    assert.strictEqual(store.getStatus(), GameStatus.IDLE);
    assert.strictEqual(store.canAcceptInput(), true);
});

test('Sequence Token increments on board changes to prevent stale async callbacks', () => {
    const store = new GameStateStore();
    store.resetBoardForLevel(1, 'مرحله ۱', 8, [['TURQUOISE'], []]);

    const initialToken = store.getSnapshot().sequenceToken;
    assert.strictEqual(store.isTokenCurrent(initialToken), true);

    store.applyMove(0, 1, 1);
    const newToken = store.getSnapshot().sequenceToken;
    assert(newToken > initialToken, 'Token must increment after move');
    assert.strictEqual(store.isTokenCurrent(initialToken), false, 'Old token must be recognized as stale');
    assert.strictEqual(store.isTokenCurrent(newToken), true, 'New token must be current');
});

test('Event Bus emits observable events to reactive subscribers', () => {
    const store = new GameStateStore();
    let moveEmitted = false;
    let payloadReceived = null;

    store.on('MOVE_APPLIED', (payload) => {
        moveEmitted = true;
        payloadReceived = payload;
    });

    store.resetBoardForLevel(1, 'مرحله ۱', 8, [['TURQUOISE'], []]);
    store.applyMove(0, 1, 1);

    assert.strictEqual(moveEmitted, true);
    assert.strictEqual(payloadReceived.from, 0);
    assert.strictEqual(payloadReceived.to, 1);
    assert.strictEqual(payloadReceived.count, 1);
});

// -----------------------------------------------------------------------------
// Test Group 4: Interface Adapters (Feedback & Level Repository)
// -----------------------------------------------------------------------------
console.log('\n🔌 Group 4: Device Feedback & Level Repository Adapters');

test('DeviceFeedbackAdapter encapsulates haptic patterns without errors', () => {
    const feedback = new DeviceFeedbackAdapter(GameConfig);
    assert.doesNotThrow(() => feedback.triggerSelect());
    assert.doesNotThrow(() => feedback.triggerLand());
    assert.doesNotThrow(() => feedback.triggerError());
    assert.doesNotThrow(() => feedback.triggerBoltComplete());
    assert.doesNotThrow(() => feedback.triggerVictory());
});

test('LevelRepository provides level layouts and colors via clean interface', () => {
    const repo = new LevelRepository({
        presetLevels: [
            null,
            { id: 1, titleFa: 'مرحله ۱', minMoves: 8, bolts: [['TURQUOISE'], ['TURQUOISE']] }
        ],
        nutColors: {
            TURQUOISE: { hex: 0x00d2d3, nameFa: 'فیروزه‌ای' }
        }
    });

    const level1 = repo.getLevel(1);
    assert.strictEqual(level1.id, 1);
    assert.strictEqual(level1.bolts.length, 2);

    const hex = repo.getColorHex('TURQUOISE');
    assert.strictEqual(hex, 0x00d2d3);
});

// -----------------------------------------------------------------------------
// Test Group 5: Application Use Cases & Purity Verification
// -----------------------------------------------------------------------------
console.log('\n⚡ Group 5: Application Use Cases & Architectural Purity');

test('GameUseCases source code is 100% textbook pure (zero hardware or global leaks)', () => {
    const useCaseSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'usecases', 'gameUseCases.js'), 'utf8');

    assert(!useCaseSrc.includes('navigator.vibrate'), 'Use Cases must NOT contain direct navigator.vibrate calls');
    assert(!useCaseSrc.includes('global.NUT_COLORS'), 'Use Cases must NOT reference global.NUT_COLORS');
    assert(!useCaseSrc.includes('global.PRESET_LEVELS'), 'Use Cases must NOT reference global.PRESET_LEVELS');
    assert(!useCaseSrc.includes('global.getLevel'), 'Use Cases must NOT reference global.getLevel');
    assert(!useCaseSrc.includes('setTimeout('), 'Use Cases must NOT invoke bare setTimeout directly');
});

test('Rapid multi-click storm does not corrupt board state', () => {
    const store = new GameStateStore();
    let liftCalls = 0;
    let moveCalls = 0;
    let errorCalls = 0;

    const mockView3D = {
        canFastForwardLifting: () => false,
        fastForwardLifting: () => {},
        highlightValidDestinations: () => {},
        clearTargetIndicators: () => {},
        animateBatchLift: (bIdx, count, onComplete) => {
            liftCalls++;
            setTimeout(onComplete, 10);
        },
        animateBatchDrop: (bIdx, count, onComplete) => {
            setTimeout(onComplete, 10);
        },
        animateSwitchDrop: () => {},
        animateExcessReturn: () => {},
        animateCascadingMove: ({ onComplete }) => {
            moveCalls++;
            setTimeout(onComplete, 20);
        },
        flashBoltBaseRingRed: () => {},
        shakeHoveredNuts: () => {},
        rebuildBoard: () => {},
        updateAtmosphereTheme: () => {},
        addCompletedSpiral: () => {},
        removeCompletedSpiral: () => {},
        spawnVictoryFX: () => {},
        clearAllAnimations: () => {}
    };

    const mockHUD = {
        clearAllTimers: () => {},
        renderLevelInfo: () => {},
        updateMovesDisplay: () => {},
        updateProfileDisplay: () => {},
        updateBoosterState: () => {},
        toggleDeadlockBanner: () => {},
        toggleModal: () => {},
        showToast: () => {},
        showHintBadge: () => {},
        hideHintBadge: () => {}
    };

    const mockAudio = {
        playSelect: () => {},
        playFlight: () => {},
        playClink: () => {},
        playError: () => { errorCalls++; },
        playBoltComplete: () => {},
        playWin: () => {}
    };

    const mockFeedback = {
        triggerSelect: () => {},
        triggerLand: () => {},
        triggerError: () => {},
        triggerBoltComplete: () => {},
        triggerMysteryReveal: () => {},
        triggerVictory: () => {}
    };

    const mockStorage = {
        saveLastLevelPlayed: () => {},
        getProfile: async () => ({}),
        saveProfile: async () => ({})
    };

    const mockSolver = {
        getHint: async () => ({ hasHint: false }),
        checkDeadlock: async () => ({ isDeadlock: false })
    };

    const mockLevelRepo = {
        getLevel: () => ({ id: 1, titleFa: 'مرحله ۱', minMoves: 8, bolts: [['TURQUOISE'], []] }),
        getColorHex: () => 0x00d2d3
    };

    const useCases = new GameUseCases({
        store,
        rules: NutSortRules,
        config: GameConfig,
        view3d: mockView3D,
        viewHUD: mockHUD,
        audio: mockAudio,
        feedback: mockFeedback,
        storage: mockStorage,
        solver: mockSolver,
        levelRepo: mockLevelRepo,
        scheduler: (fn, delay) => setTimeout(fn, delay)
    });

    store.resetBoardForLevel(1, 'مرحله ۱', 8, [['TURQUOISE'], []]);

    useCases.selectBolt(0);
    assert.strictEqual(store.getSnapshot().selectedBoltIndex, 0);

    for (let i = 0; i < 50; i++) {
        useCases.selectBolt(i % 2);
    }

    const snapshot = store.getSnapshot();
    assert.strictEqual(snapshot.bolts.length, 2, 'Board must maintain exact 2 bolts');
    assert(snapshot.movesCount <= 1, 'Moves count cannot exceed 1 under race condition stress');
});

// -----------------------------------------------------------------------------
// Test Group 6: ArvanCloud Edge Bundle Integrity
// -----------------------------------------------------------------------------
console.log('\n🌐 Group 6: ArvanCloud Edge Computing Bundle Verification');

test('Edge Worker bundle dist/arvan-edge-bundle.js exists and is non-empty', () => {
    const bundlePath = path.join(__dirname, '..', 'dist', 'arvan-edge-bundle.js');
    assert(fs.existsSync(bundlePath), 'Bundle file must exist');
    const stat = fs.statSync(bundlePath);
    assert(stat.size > 500000, `Bundle size must be substantial (${stat.size} bytes)`);
});

test('Edge Worker bundle contains all clean architecture modules including new adapters', () => {
    const bundlePath = path.join(__dirname, '..', 'dist', 'arvan-edge-bundle.js');
    const content = fs.readFileSync(bundlePath, 'utf8');

    assert(content.includes('js/core/config.js'), 'Must contain config.js');
    assert(content.includes('js/core/rules.js'), 'Must contain rules.js');
    assert(content.includes('js/core/state.js'), 'Must contain state.js');
    assert(content.includes('js/adapters/feedbackAdapter.js'), 'Must contain feedbackAdapter.js');
    assert(content.includes('js/adapters/levelRepository.js'), 'Must contain levelRepository.js');
    assert(content.includes('js/adapters/hudView.js'), 'Must contain hudView.js');
    assert(content.includes('js/usecases/gameUseCases.js'), 'Must contain gameUseCases.js');
    assert(content.includes('GameStateStore'), 'Must contain GameStateStore');
    assert(content.includes('NutSortRules'), 'Must contain NutSortRules');
    assert(content.includes('GameUseCases'), 'Must contain GameUseCases');
});

console.log('\n====================================================================');
console.log(`🎉 ALL ${passedTests} TEXTBOOK CLEAN ARCHITECTURE TESTS PASSED!`);
console.log('====================================================================\n');

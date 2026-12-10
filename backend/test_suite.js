// Automated CI Verification & Test Suite for Persian Nut Sort Game
// Zero-dependency test runner suitable for GitHub Actions CI and local testing

const http = require('http');
const path = require('path');
const fs = require('fs');

const NutSortSolver = require('./solver.js');
const LevelGenerator = require('./levelGenerator.js');
const storage = require('./storage.js');
const NutSortRules = require('../js/core/rules.js');
const { PRESET_LEVELS, getLevel } = require('../js/levels.js');

let passedTests = 0;
let totalTests = 0;

function assert(condition, message) {
    totalTests++;
    if (!condition) {
        console.error(`❌ FAIL: ${message}`);
        throw new Error(`Assertion failed: ${message}`);
    }
    passedTests++;
    console.log(`  ✓ ${message}`);
}

async function runTestSuite() {
    console.log('====================================================');
    console.log('👑 Persian Royal Nut Sort - Automated Test Suite');
    console.log('====================================================\n');

    // ------------------------------------------------------------------------
    // Suite 1: File Integrity & Syntax
    // ------------------------------------------------------------------------
    console.log('📦 Test Suite 1: Critical Files & Asset Integrity');
    const essentialFiles = [
        'index.html',
        'styles.css',
        'README.md',
        'js/three.min.js',
        'js/core/config.js',
        'js/core/rules.js',
        'js/core/state.js',
        'js/audio.js',
        'js/levels.js',
        'js/api.js',
        'js/nut.js',
        'js/bolt.js',
        'js/fx.js',
        'js/scene.js',
        'js/adapters/feedbackAdapter.js',
        'js/adapters/levelRepository.js',
        'js/adapters/hudView.js',
        'js/usecases/gameUseCases.js',
        'js/game.js',
        'backend/server.js',
        'backend/solver.js',
        'backend/levelGenerator.js',
        'backend/storage.js',
        'backend/data/db.json'
    ];

    essentialFiles.forEach(relPath => {
        const fullPath = path.join(__dirname, '..', relPath);
        assert(fs.existsSync(fullPath), `File exists: ${relPath}`);
        const stat = fs.statSync(fullPath);
        assert(stat.size > 0, `File is non-empty: ${relPath} (${stat.size} bytes)`);
    });

    // ------------------------------------------------------------------------
    // Suite 2: Math Puzzle Solver Engine (A* / Graph Search)
    // ------------------------------------------------------------------------
    console.log('\n🧠 Test Suite 2: A* Puzzle Solver & Deadlock Engine');
    const solver = new NutSortSolver(4);

    // Goal state verification
    const goalState = [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE'],
        []
    ];
    assert(solver.isGoal(goalState), 'Correctly identifies goal state as solved');

    const nonGoalState = [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE', 'POMEGRANATE'],
        ['POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE', 'TURQUOISE'],
        []
    ];
    assert(!solver.isGoal(nonGoalState), 'Correctly identifies non-goal state');

    // Simple 1-move puzzle solution
    const oneMovePuzzle = [
        ['TURQUOISE', 'TURQUOISE', 'TURQUOISE'],
        ['TURQUOISE'],
        ['POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE', 'POMEGRANATE']
    ];
    const solution = solver.solve(oneMovePuzzle);
    assert(solution.solvable === true, 'A* solver solves 1-move puzzle');
    assert(solution.path.length === 1, 'Solution requires exactly 1 optimal move');
    assert(solution.path[0].count > 0, 'Move transfers top batch');

    // Hint engine
    const hintRes = solver.getHint(oneMovePuzzle);
    assert(hintRes.hasHint === true, 'Hint engine produces valid hint');
    assert(hintRes.optimalMove && hintRes.optimalMove.color === 'TURQUOISE', 'Hint identifies optimal move color');

    // Deadlock detection on unmovable configuration
    const deadlockState = [
        ['TURQUOISE', 'POMEGRANATE', 'SAFFRON', 'LAPIS'],
        ['LAPIS', 'SAFFRON', 'POMEGRANATE', 'TURQUOISE']
    ]; // Full bolts with different colors and no empty bolt
    const moves = solver.getLegalMoves(deadlockState);
    assert(moves.length === 0, 'Deadlock state detected: 0 legal moves available');

    const competingEmptyMoves = solver.getLegalMoves([
        ['TURQUOISE', 'SAFFRON'],
        ['POMEGRANATE', 'LAPIS'],
        []
    ]).filter(move => move.to === 2);
    assert(competingEmptyMoves.length === 2, 'Solver keeps one empty-target move for every possible source');

    // Every shipped level must satisfy the victory invariants and have a real
    // solution. This prevents orphan colors from silently blocking progression.
    PRESET_LEVELS.forEach(level => {
        const validation = NutSortRules.validateLevelLayout(level.bolts, 4);
        assert(validation.valid, `Preset level ${level.id} has complete color groups`);

        const presetSolution = solver.solve(level.bolts, 500000);
        assert(presetSolution.solvable === true, `Preset level ${level.id} is mathematically solvable`);
    });

    // ------------------------------------------------------------------------
    // Suite 3: Solvable Procedural Level Generator
    // ------------------------------------------------------------------------
    console.log('\n🎲 Test Suite 3: Solvable Level Generator & Persian Digits');
    const generator = new LevelGenerator(4);

    [1, 4, 8, 15].forEach(lvlNum => {
        const lvl = generator.generateInfiniteLevel(lvlNum);
        assert(lvl.levelNumber === lvlNum, `Level ${lvlNum} generated with correct levelNumber`);
        assert(lvl.bolts.length >= 3, `Level ${lvlNum} has sufficient bolts (${lvl.bolts.length})`);
        assert(typeof lvl.titleFa === 'string' && lvl.titleFa.length > 0, `Level ${lvlNum} has Persian title: "${lvl.titleFa}"`);

        // Check mathematical solvability
        const sol = solver.solve(lvl.bolts);
        assert(sol.solvable === true, `Procedurally generated level ${lvlNum} is mathematically solvable (${sol.path.length} moves)`);
    });

    // Browser levels use a separate deterministic generator. Level 28 was a
    // concrete regression that previously opened in an immediate deadlock.
    [10, 28, 51, 77, 101].forEach(lvlNum => {
        const lvl = getLevel(lvlNum);
        const validation = NutSortRules.validateLevelLayout(lvl.bolts, 4);
        assert(validation.valid, `Browser level ${lvlNum} preserves complete color groups`);

        const sol = solver.solve(lvl.bolts, 500000);
        assert(sol.solvable === true, `Browser level ${lvlNum} is guaranteed solvable`);
    });

    // ------------------------------------------------------------------------
    // Suite 4: Storage & Player Profile Persistence
    // ------------------------------------------------------------------------
    console.log('\n💾 Test Suite 4: Player Profile Storage & Progress Persistence');
    const prevProfile = storage.getProfile();
    assert(typeof prevProfile === 'object', 'Storage returns valid profile object');

    // Update profile
    const testName = 'امیرکبیر سلطنتی';
    const updated = storage.updateProfile({
        name: testName,
        lastLevelPlayed: 9,
        highestLevel: 14
    });
    assert(updated.name === testName, 'Profile name persisted correctly');
    assert(updated.lastLevelPlayed === 9, 'Last level played persisted correctly');
    assert(updated.highestLevel === 14, 'Highest level persisted correctly');

    // Verify leaderboard sync
    const leaderboard = storage.getLeaderboard();
    const userEntry = leaderboard.find(l => l.name && l.name.includes('(شما)'));
    assert(userEntry && userEntry.name.includes(testName), `Leaderboard entry synced with player name: "${userEntry.name}"`);

    // ------------------------------------------------------------------------
    // Suite 5: HTTP REST API & Static Server Endpoints
    // ------------------------------------------------------------------------
    console.log('\n🌐 Test Suite 5: REST API & Static Asset Server Endpoints');

    const { fork } = require('child_process');
    let spawnedServer = null;

    // Helper for HTTP requests
    function testRequest(urlPath, options = {}) {
        return new Promise((resolve, reject) => {
            const req = http.request({
                hostname: 'localhost',
                port: 8085,
                path: urlPath,
                method: options.method || 'GET',
                headers: options.headers || {}
            }, res => {
                let data = '';
                res.on('data', chunk => data += chunk);
                res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
            });
            req.on('error', reject);
            if (options.body) req.write(options.body);
            req.end();
        });
    }

    try {
        // Ensure server is up
        try {
            await testRequest('/api/health');
        } catch (e) {
            spawnedServer = fork(path.join(__dirname, 'server.js'), [], {
                env: { ...process.env, PORT: '8085' },
                stdio: 'ignore'
            });
            await new Promise(r => setTimeout(r, 800));
        }

        // 1. Health API
        const health = await testRequest('/api/health');
        assert(health.status === 200, 'GET /api/health returns 200 OK');
        const healthJson = JSON.parse(health.body);
        assert(healthJson.status === 'online', 'Health endpoint status is "online"');

        // 2. Profile API
        const profileRes = await testRequest('/api/profile');
        assert(profileRes.status === 200, 'GET /api/profile returns 200 OK');
        const profJson = JSON.parse(profileRes.body);
        assert(profJson.name === testName, 'GET /api/profile returns updated player name');

        // 3. Solver Hint API
        const hintApiRes = await testRequest('/api/solver/hint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bolts: oneMovePuzzle })
        });
        assert(hintApiRes.status === 200, 'POST /api/solver/hint returns 200 OK');
        const hintJson = JSON.parse(hintApiRes.body);
        assert(hintJson.hasHint === true, 'POST /api/solver/hint returns hasHint: true');

        // 4. Deadlock API
        const deadlockApiRes = await testRequest('/api/solver/check-deadlock', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bolts: deadlockState })
        });
        assert(deadlockApiRes.status === 200, 'POST /api/solver/check-deadlock returns 200 OK');
        const dlJson = JSON.parse(deadlockApiRes.body);
        assert(dlJson.isDeadlock === true, 'POST /api/solver/check-deadlock identifies deadlock correctly');

        // 5. Static Files Serving
        const htmlRes = await testRequest('/');
        assert(htmlRes.status === 200, 'GET / returns 200 OK (index.html)');
        assert(htmlRes.body.includes('مهره‌چین سلطنتی پارسی'), 'index.html contains Persian title');

        const cssRes = await testRequest('/styles.css');
        assert(cssRes.status === 200, 'GET /styles.css returns 200 OK');

        const jsRes = await testRequest('/js/game.js');
        assert(jsRes.status === 200, 'GET /js/game.js returns 200 OK');
    } catch (e) {
        console.error('❌ Server test failed:', e);
        throw e;
    } finally {
        if (spawnedServer) {
            spawnedServer.kill();
        }
    }

    console.log('\n====================================================');
    console.log(`🎉 ALL TESTS PASSED! (${passedTests}/${totalTests} assertions)`);
    console.log('====================================================\n');
}

runTestSuite().catch(err => {
    console.error('Test suite failed:', err);
    process.exit(1);
});

// Build Script for ArvanCloud Edge Computing Bundle
// Packages all static assets (HTML, CSS, Three.js, Game Logic, A* Solver) into a single standalone Edge Worker file.

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

if (!fs.existsSync(DIST_DIR)) {
    fs.mkdirSync(DIST_DIR, { recursive: true });
}

console.log('📦 Bundling Persian Royal Nut Sort 3D for ArvanCloud Edge Computing...\n');

// 1. Read all files
const filesToBundle = {
    '/': { path: 'index.html', type: 'text/html; charset=utf-8' },
    '/index.html': { path: 'index.html', type: 'text/html; charset=utf-8' },
    '/styles.css': { path: 'styles.css', type: 'text/css; charset=utf-8' },
    '/js/three.min.js': { path: 'js/three.min.js', type: 'application/javascript; charset=utf-8' },
    '/js/core/config.js': { path: 'js/core/config.js', type: 'application/javascript; charset=utf-8' },
    '/js/core/deviceProfile.js': { path: 'js/core/deviceProfile.js', type: 'application/javascript; charset=utf-8' },
    '/js/core/rules.js': { path: 'js/core/rules.js', type: 'application/javascript; charset=utf-8' },
    '/js/core/state.js': { path: 'js/core/state.js', type: 'application/javascript; charset=utf-8' },
    '/js/audio.js': { path: 'js/audio.js', type: 'application/javascript; charset=utf-8' },
    '/js/levels.js': { path: 'js/levels.js', type: 'application/javascript; charset=utf-8' },
    '/js/api.js': { path: 'js/api.js', type: 'application/javascript; charset=utf-8' },
    '/js/nut.js': { path: 'js/nut.js', type: 'application/javascript; charset=utf-8' },
    '/js/bolt.js': { path: 'js/bolt.js', type: 'application/javascript; charset=utf-8' },
    '/js/fx.js': { path: 'js/fx.js', type: 'application/javascript; charset=utf-8' },
    '/js/scene.js': { path: 'js/scene.js', type: 'application/javascript; charset=utf-8' },
    '/js/adapters/feedbackAdapter.js': { path: 'js/adapters/feedbackAdapter.js', type: 'application/javascript; charset=utf-8' },
    '/js/adapters/levelRepository.js': { path: 'js/adapters/levelRepository.js', type: 'application/javascript; charset=utf-8' },
    '/js/adapters/hudView.js': { path: 'js/adapters/hudView.js', type: 'application/javascript; charset=utf-8' },
    '/js/usecases/gameUseCases.js': { path: 'js/usecases/gameUseCases.js', type: 'application/javascript; charset=utf-8' },
    '/js/game.js': { path: 'js/game.js', type: 'application/javascript; charset=utf-8' }
};

const solverCode = fs.readFileSync(path.join(ROOT_DIR, 'backend', 'solver.js'), 'utf8')
    .replace('module.exports = NutSortSolver;', '');

const assetsObject = {};

for (const [route, info] of Object.entries(filesToBundle)) {
    const fullPath = path.join(ROOT_DIR, info.path);
    if (!fs.existsSync(fullPath)) {
        console.warn('⚠️ Warning: file ' + info.path + ' does not exist, skipping.');
        continue;
    }

    const content = fs.readFileSync(fullPath, 'utf8');
    assetsObject[route] = {
        content: content,
        type: info.type
    };
    console.log('  ✓ Bundled: ' + route + ' (' + info.path + ')');
}

// 2. Generate the Edge Worker script lines
const lines = [
    '/**',
    ' * Persian Royal Nut Sort 3D - ArvanCloud Edge Computing Worker Bundle',
    ' * Generated automatically for ArvanCloud Edge Computing (r1ec / arvan ec deploy)',
    ' * Zero external servers required - runs 100% on ArvanCloud V8 Edge Network!',
    ' */',
    '',
    '// 1. Math Puzzle Solver Engine (Embedded for edge-side computation)',
    solverCode,
    '',
    'const edgeSolver = new NutSortSolver(4);',
    '',
    '// 2. Embedded Static Assets Map',
    'const STATIC_ASSETS = ' + JSON.stringify(assetsObject) + ';',
    '',
    '// Helper: Response with JSON',
    'function jsonResponse(data, status = 200) {',
    '    return new Response(JSON.stringify(data), {',
    '        status: status,',
    '        headers: {',
    "            'Content-Type': 'application/json; charset=utf-8',",
    "            'Access-Control-Allow-Origin': '*',",
    "            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',",
    "            'Access-Control-Allow-Headers': 'Content-Type, Authorization',",
    "            'Cache-Control': 'no-cache'",
    '        }',
    '    });',
    '}',
    '',
    '// 3. Request Handler',
    'async function handleRequest(request) {',
    '    const url = new URL(request.url);',
    '    const pathname = url.pathname;',
    '',
    '    // CORS Preflight',
    "    if (request.method === 'OPTIONS') {",
    '        return new Response(null, {',
    '            status: 204,',
    '            headers: {',
    "                'Access-Control-Allow-Origin': '*',",
    "                'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',",
    "                'Access-Control-Allow-Headers': 'Content-Type, Authorization'",
    '            }',
    '        });',
    '    }',
    '',
    "    // --- API ROUTES (Executed at the Edge!) ---",
    "    if (pathname.startsWith('/api/')) {",
    "        if (pathname === '/api/health') {",
    '            return jsonResponse({',
    "                status: 'online',",
    "                service: 'ArvanCloud Edge Computing',",
    "                engine: 'NutSort A* Graph Solver',",
    "                version: '2.0.0-royal',",
    "                edgePoP: request.headers.get('CF-Ray') || request.headers.get('arvan-ray') || 'edge-tehran'",
    '            });',
    '        }',
    '',
    "        if (pathname === '/api/solver/hint' && request.method === 'POST') {",
    '            try {',
    '                const body = await request.json();',
    '                if (body && Array.isArray(body.bolts)) {',
    '                    const hint = edgeSolver.getHint(body.bolts);',
    '                    return jsonResponse(hint);',
    '                }',
    '            } catch (e) {',
    '                return jsonResponse({ error: e.message }, 400);',
    '            }',
    '        }',
    '',
    "        if (pathname === '/api/solver/check-deadlock' && request.method === 'POST') {",
    '            try {',
    '                const body = await request.json();',
    '                if (body && Array.isArray(body.bolts)) {',
    '                    const legalMoves = edgeSolver.getLegalMoves(body.bolts);',
    '                    const isDeadlock = (legalMoves.length === 0) && !edgeSolver.isGoal(body.bolts);',
    '                    return jsonResponse({ isDeadlock, legalMovesCount: legalMoves.length });',
    '                }',
    '            } catch (e) {',
    '                return jsonResponse({ error: e.message }, 400);',
    '            }',
    '        }',
    '',
    "        if (pathname === '/api/profile') {",
    '            return jsonResponse({',
    "                name: 'استاد پارسی',",
    "                title: 'شاگرد زرگر',",
    '                level: 1,',
    '                coins: 500,',
    '                stars: 12',
    '            });',
    '        }',
    '',
    "        if (pathname === '/api/profile/save' && request.method === 'POST') {",
    '            try {',
    '                const body = await request.json();',
    '                return jsonResponse(body);',
    '            } catch (e) {',
    '                return jsonResponse({ success: true });',
    '            }',
    '        }',
    '',
    "        if (pathname === '/api/rewards/win' && request.method === 'POST') {",
    '            try {',
    '                const body = await request.json();',
    '                const stars = Math.min(3, Math.max(1, Number(body && body.stars) || 3));',
    '                return jsonResponse({ success: true, coinsEarned: stars * 50, xpEarned: stars * 35 });',
    '            } catch (e) {',
    '                return jsonResponse({ success: true, coinsEarned: 150, xpEarned: 105 });',
    '            }',
    '        }',
    '',
    "        if (pathname === '/api/leaderboard') {",
    '            return jsonResponse([',
    "                { rank: 1, name: 'شاهین اصفهانی', stars: 128, level: 42, title: 'معمار سلطنتی' },",
    "                { rank: 2, name: 'نگین شیرازی', stars: 114, level: 38, title: 'استاد میناکار' },",
    "                { rank: 3, name: 'آرش کیانی', stars: 95, level: 32, title: 'استاد قلم‌زنی' },",
    "                { rank: 4, name: 'استاد پارسی (شما)', stars: 12, level: 4, title: 'شاگرد زرگر' }",
    '            ]);',
    '        }',
    '    }',
    '',
    '    // --- STATIC ASSETS (Served with High-Speed Edge Caching) ---',
    "    const cleanPath = (pathname === '' || pathname === '/') ? '/' : pathname;",
    '    const asset = STATIC_ASSETS[cleanPath];',
    '',
    '    if (asset) {',
    '        return new Response(asset.content, {',
    '            status: 200,',
    '            headers: {',
    "                'Content-Type': asset.type,",
    "                'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',",
    "                'Pragma': 'no-cache',",
    "                'Expires': '0'",
    '            }',
    '        });',
    '    }',
    '',
    '    // Fallback: Serve index.html for single-page routing',
    "    const fallback = STATIC_ASSETS['/'];",
    '    if (fallback) {',
    '        return new Response(fallback.content, {',
    '            status: 200,',
    '            headers: {',
    "                'Content-Type': fallback.type,",
    "                'Cache-Control': 'no-cache, no-store, must-revalidate, max-age=0',",
    "                'Pragma': 'no-cache',",
    "                'Expires': '0'",
    '            }',
    '        });',
    '    }',
    '',
    "    return new Response('404 Not Found on ArvanCloud Edge', { status: 404 });",
    '}',
    '',
    '// 4. ArvanCloud Edge Computing Listener Entrypoint',
    "addEventListener('fetch', event => {",
    '    event.respondWith(handleRequest(event.request));',
    '});'
];

const outputPath = path.join(DIST_DIR, 'arvan-edge-bundle.js');
fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');

const stat = fs.statSync(outputPath);
console.log('\n✨ ArvanCloud Edge Bundle successfully created!');
console.log('📁 File: ' + outputPath);
console.log('📊 Size: ' + (stat.size / 1024).toFixed(1) + ' KB');
console.log('🚀 Ready to deploy with:');
console.log('   arvan ec deploy -f dist/arvan-edge-bundle.js <project-name>');

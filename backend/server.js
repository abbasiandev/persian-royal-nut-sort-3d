// Persian Nut Sort High-Performance REST API & Static Web Server
// Built with native Node.js (Zero external npm dependencies required)

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const NutSortSolver = require('./solver.js');
const LevelGenerator = require('./levelGenerator.js');
const storage = require('./storage.js');

const PORT = process.env.PORT || 8085;
const PUBLIC_DIR = path.join(__dirname, '..');

const solver = new NutSortSolver(4);
const generator = new LevelGenerator(4);

// MIME types
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav'
};

function sendJSON(res, statusCode, data) {
    res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end(JSON.stringify(data));
}

function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => {
            body += chunk.toString();
            if (body.length > 1e6) { // 1MB limit
                req.destroy();
                reject(new Error('Payload Too Large'));
            }
        });
        req.on('end', () => {
            try {
                resolve(body ? JSON.parse(body) : {});
            } catch (e) {
                reject(new Error('Invalid JSON format'));
            }
        });
        req.on('error', reject);
    });
}

function serveStatic(req, res, pathname) {
    let safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, '');
    if (safePath === '/' || safePath === '') safePath = '/index.html';

    const filePath = path.join(PUBLIC_DIR, safePath);

    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('404 Not Found');
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': stats.size,
            'Cache-Control': 'no-cache'
        });

        const stream = fs.createReadStream(filePath);
        stream.pipe(res);
    });
}

const server = http.createServer(async (req, res) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        });
        res.end();
        return;
    }

    const parsedUrl = url.parse(req.url, true);
    const { pathname, query } = parsedUrl;

    try {
        // --- API ROUTES ---
        if (pathname.startsWith('/api/')) {
            // 1. Health check
            if (pathname === '/api/health') {
                return sendJSON(res, 200, {
                    status: 'online',
                    version: '2.0.0-royal',
                    engine: 'NutSort A* Graph Engine',
                    uptimeSeconds: Math.floor(process.uptime())
                });
            }

            // 2. User Profile
            if (pathname === '/api/profile' && req.method === 'GET') {
                return sendJSON(res, 200, storage.getProfile());
            }

            if (pathname === '/api/profile/save' && req.method === 'POST') {
                const body = await parseBody(req);
                const updated = storage.updateProfile(body);
                return sendJSON(res, 200, updated);
            }

            // 3. Solver: Full Solution
            if (pathname === '/api/solver/solve' && req.method === 'POST') {
                const body = await parseBody(req);
                if (!body.bolts || !Array.isArray(body.bolts)) {
                    return sendJSON(res, 400, { error: 'Missing or invalid "bolts" array' });
                }
                const solution = solver.solve(body.bolts);
                return sendJSON(res, 200, solution);
            }

            // 4. Solver: Next Move Hint
            if (pathname === '/api/solver/hint' && req.method === 'POST') {
                const body = await parseBody(req);
                if (!body.bolts || !Array.isArray(body.bolts)) {
                    return sendJSON(res, 400, { error: 'Missing or invalid "bolts" array' });
                }
                const hint = solver.getHint(body.bolts);
                return sendJSON(res, 200, hint);
            }

            // 5. Solver: Real-time Deadlock Check
            if (pathname === '/api/solver/check-deadlock' && req.method === 'POST') {
                const body = await parseBody(req);
                const isDeadlock = solver.checkDeadlock(body.bolts || []);
                const moves = solver.getLegalMoves(body.bolts || []);
                return sendJSON(res, 200, { isDeadlock, legalMovesCount: moves.length });
            }

            // 6. Level Generator (Dynamic balanced level & Infinite level)
            if (pathname === '/api/generate' && req.method === 'GET') {
                const levelNum = parseInt(query.level, 10);
                if (!isNaN(levelNum) && levelNum >= 1) {
                    const level = generator.generateInfiniteLevel(levelNum);
                    return sendJSON(res, 200, level);
                }

                const colorsCount = parseInt(query.colors) || 4;
                const emptyBolts = parseInt(query.emptyBolts) || 2;
                const difficulty = query.difficulty || 'MEDIUM';
                const hasMystery = query.mystery === 'true';

                const level = generator.generateLevel({
                    colorsCount,
                    emptyBolts,
                    difficulty,
                    hasMysteryNuts: hasMystery
                });
                return sendJSON(res, 200, level);
            }

            // 7. Daily Royal Challenge
            if (pathname === '/api/daily' && req.method === 'GET') {
                const dateParam = query.date || new Date().toISOString().slice(0, 10);
                const challenge = generator.generateDaily(dateParam);
                return sendJSON(res, 200, challenge);
            }

            // 8. Leaderboard
            if (pathname === '/api/leaderboard' && req.method === 'GET') {
                return sendJSON(res, 200, storage.getLeaderboard());
            }

            // 9. Shop & Customization
            if (pathname === '/api/shop' && req.method === 'GET') {
                return sendJSON(res, 200, {
                    items: storage.getShopItems(),
                    coins: storage.getProfile().coins
                });
            }

            if (pathname === '/api/shop/buy' && req.method === 'POST') {
                const body = await parseBody(req);
                const result = storage.buyItem(body.itemId);
                return sendJSON(res, result.success ? 200 : 400, result);
            }

            // 10. Rewards on level win
            if (pathname === '/api/rewards/win' && req.method === 'POST') {
                const body = await parseBody(req);
                const stars = body.stars || 3;
                const coinsEarned = stars * 50;
                const xpEarned = stars * 35;

                const newCoins = storage.addCoins(coinsEarned);
                const xpStatus = storage.addXP(xpEarned);

                return sendJSON(res, 200, {
                    coinsEarned,
                    xpEarned,
                    totalCoins: newCoins,
                    ...xpStatus
                });
            }

            return sendJSON(res, 404, { error: 'Unknown API endpoint' });
        }

        // --- STATIC FILE SERVING ---
        serveStatic(req, res, pathname);

    } catch (err) {
        console.error('Server error:', err);
        sendJSON(res, 500, { error: err.message });
    }
});

server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🏰 Persian Royal Nut Sort Server running on port ${PORT}`);
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`✨ REST API active with A* Mathematical Solver Engine`);
    console.log(`=======================================================`);
});

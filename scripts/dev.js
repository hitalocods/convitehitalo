import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import rsvpsHandler from '../api/rsvps.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

try {
    process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
    // .env is optional when environment variables are already provided
}

const PORT = Number(process.env.PORT) || 3000;

const STATIC = new Map([
    ['/', { file: 'index.html', type: 'text/html; charset=utf-8' }],
    ['/index.html', { file: 'index.html', type: 'text/html; charset=utf-8' }],
    ['/hitalo.jpeg', { file: 'hitalo.jpeg', type: 'image/jpeg' }]
]);

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);

    if (url.pathname === '/api/rsvps') {
        res.status = code => {
            res.statusCode = code;
            return res;
        };
        res.json = obj => {
            if (!res.headersSent) {
                res.setHeader('Content-Type', 'application/json; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store');
            }
            res.end(JSON.stringify(obj));
        };
        return rsvpsHandler(req, res);
    }

    const entry = STATIC.get(url.pathname);
    if (!entry) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('Not Found');
    }

    try {
        const data = await fs.readFile(path.join(ROOT, entry.file));
        res.statusCode = 200;
        res.setHeader('Content-Type', entry.type);
        res.end(data);
    } catch {
        res.statusCode = 500;
        res.end('Internal Server Error');
    }
});

server.listen(PORT, () => {
    console.log(`Convite do Hitalo rodando em http://localhost:${PORT}`);
});

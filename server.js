import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import rsvpsHandler from './api/rsvps.js';

try {
    process.loadEnvFile('.env');
} catch {
    // .env is optional when environment variables are already provided
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);

let cachedIndex = null;
let cachedImg = null;

function getIndexHtml() {
    if (IS_VERCEL && cachedIndex) return cachedIndex;
    const buf = fs.readFileSync(path.join(__dirname, 'index.html'));
    if (IS_VERCEL) cachedIndex = buf;
    return buf;
}

function getHitaloImg() {
    if (IS_VERCEL && cachedImg) return cachedImg;
    const buf = fs.readFileSync(path.join(__dirname, 'hitalo.jpeg'));
    if (IS_VERCEL) cachedImg = buf;
    return buf;
}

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

    if (url.pathname === '/favicon.ico') {
        res.statusCode = 204;
        return res.end();
    }

    try {
        if (url.pathname === '/' || url.pathname === '/index.html') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            return res.end(getIndexHtml());
        }

        if (url.pathname === '/hitalo.jpeg') {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'image/jpeg');
            res.setHeader('Cache-Control', 'public, max-age=86400');
            return res.end(getHitaloImg());
        }

        res.statusCode = 404;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('Not Found');
    } catch (err) {
        console.error('Static route error:', url.pathname, err);
        res.statusCode = 500;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        return res.end('Internal Server Error');
    }
});

server.listen(PORT, () => {
    console.log(`Convite do Hitalo rodando em http://localhost:${PORT}`);
});

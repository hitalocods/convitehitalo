import { neon } from '@neondatabase/serverless';

let tableReadyPromise = null;

function sendJson(res, status, payload) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(payload));
}

async function ensureTable(sql) {
    if (!tableReadyPromise) {
        tableReadyPromise = sql`
            CREATE TABLE IF NOT EXISTS rsvps (
                id BIGSERIAL PRIMARY KEY,
                nome TEXT NOT NULL,
                resp TEXT NOT NULL CHECK (resp IN ('sim', 'nao')),
                qtd INTEGER NOT NULL DEFAULT 1 CHECK (qtd >= 0 AND qtd <= 20),
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `.catch(err => {
            tableReadyPromise = null;
            throw err;
        });
    }
    await tableReadyPromise;
}

async function readBody(req) {
    if (req.body && typeof req.body === 'object') return req.body;
    if (typeof req.body === 'string') {
        return req.body ? JSON.parse(req.body) : {};
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    return raw ? JSON.parse(raw) : {};
}

function mapRow(r) {
    return {
        id: String(r.id),
        n: r.nome,
        resp: r.resp,
        q: Number(r.qtd),
        at: r.created_at
    };
}

export default async function handler(req, res) {
    const conn = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!conn) {
        return sendJson(res, 500, { ok: false, error: 'DATABASE_URL não configurada.' });
    }

    const sql = neon(conn);

    try {
        await ensureTable(sql);

        if (req.method === 'GET') {
            const rows = await sql`
                SELECT id, nome, resp, qtd, created_at
                FROM rsvps
                ORDER BY created_at DESC, id DESC
            `;
            return sendJson(res, 200, { ok: true, items: rows.map(mapRow) });
        }

        if (req.method === 'POST') {
            let body;
            try {
                body = await readBody(req);
            } catch {
                return sendJson(res, 400, { ok: false, error: 'JSON inválido.' });
            }

            const nome = String(body?.n ?? body?.nome ?? '').trim().slice(0, 60);
            const resp = body?.resp === 'nao' ? 'nao' : body?.resp === 'sim' ? 'sim' : null;
            if (nome.length < 2 || !resp) {
                return sendJson(res, 400, { ok: false, error: 'Informe um nome válido e a resposta.' });
            }

            const rawQtd = Number.parseInt(body?.q ?? body?.qtd ?? 1, 10);
            const qtd = resp === 'sim' ? Math.max(1, Math.min(8, Number.isFinite(rawQtd) ? rawQtd : 1)) : 0;

            const inserted = await sql`
                INSERT INTO rsvps (nome, resp, qtd)
                VALUES (${nome}, ${resp}, ${qtd})
                RETURNING id, nome, resp, qtd, created_at
            `;
            return sendJson(res, 201, { ok: true, item: mapRow(inserted[0]) });
        }

        if (req.method === 'DELETE') {
            const url = new URL(req.url || '/', 'http://localhost');
            const all = url.searchParams.get('all');
            if (all === '1') {
                await sql`DELETE FROM rsvps`;
                return sendJson(res, 200, { ok: true });
            }

            const idStr = url.searchParams.get('id') || '';
            if (!/^\d+$/.test(idStr)) {
                return sendJson(res, 400, { ok: false, error: 'ID inválido.' });
            }
            await sql`DELETE FROM rsvps WHERE id = ${idStr}`;
            return sendJson(res, 200, { ok: true });
        }

        res.setHeader('Allow', 'GET, POST, DELETE');
        return sendJson(res, 405, { ok: false, error: 'Método não permitido.' });
    } catch (err) {
        console.error('API /api/rsvps error:', err);
        return sendJson(res, 500, { ok: false, error: 'Erro ao acessar o banco de dados.' });
    }
}

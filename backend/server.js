// TinyLink backend server implementing the exact spec
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());
app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));

// Simple request logger
app.use((req, res, next) => {
	console.log(req.method, req.path);
	next();
});

// Create shared pg Pool using explicit PG env vars
const pool = new Pool({
	host: process.env.PGHOST,
	port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : undefined,
	database: process.env.PGDATABASE,
	user: process.env.PGUSER,
	password: process.env.PGPASSWORD,
	ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
});

pool.on('error', (err) => {
	console.error('Postgres pool error', err);
});

// SQL to create table (keeps same schema as spec)
const CREATE_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS url_shortener (
	id BIGSERIAL PRIMARY KEY,
	code VARCHAR(8) UNIQUE NOT NULL CHECK (code ~ '^[A-Za-z0-9]{6,8}$'),
	target_url TEXT NOT NULL,
	total_clicks INTEGER NOT NULL DEFAULT 0,
	last_clicked_at TIMESTAMPTZ,
	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
	updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

// Ensure table exists on startup (helpful for local/dev)
async function ensureTable() {
	await pool.query(CREATE_TABLE_SQL);
}

// --- Routes ---

// Healthcheck
app.get('/healthz', async (req, res) => {
	try {
		await pool.query('SELECT 1');
		return res.status(200).json({ ok: true, version: '1.0' });
	} catch (err) {
		console.error('Healthcheck DB error', err);
		return res.status(500).json({ ok: false });
	}
});

// POST /api/links
app.post('/api/links', async (req, res) => {
	const { targetUrl, code } = req.body || {};

	if (!targetUrl) {
		return res.status(400).json({ error: 'Invalid targetUrl' });
	}

	// validate URL
	try {
		const u = new URL(targetUrl);
		if (u.protocol !== 'http:' && u.protocol !== 'https:') {
			return res.status(400).json({ error: 'Invalid targetUrl' });
		}
	} catch (err) {
		return res.status(400).json({ error: 'Invalid targetUrl' });
	}

	const codeRe = /^[A-Za-z0-9]{6,8}$/;
	if (code && !codeRe.test(code)) {
		return res.status(400).json({ error: 'Code must be 6-8 characters and contain only A-Z, a-z, 0-9' });
	}

	try {
		let finalCode = code;

		if (!finalCode) {
			// generate up to 10 unique candidates
			const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
			const rand = (n) => {
				let out = '';
				for (let i = 0; i < n; i++) out += chars[Math.floor(Math.random() * chars.length)];
				return out;
			};
			for (let attempt = 0; attempt < 10; attempt++) {
				const cand = rand(6); // generate 6-char code; 6-8 allowed
				const exists = await pool.query('SELECT 1 FROM url_shortener WHERE code = $1', [cand]);
				if (exists.rowCount === 0) { finalCode = cand; break; }
			}
			if (!finalCode) {
				// as a fallback, try a random 8-char
				finalCode = chars.split('').sort(() => 0.5 - Math.random()).slice(0, 8).join('');
			}
		} else {
			// if code provided, check uniqueness quickly
			const exists = await pool.query('SELECT 1 FROM url_shortener WHERE code = $1', [finalCode]);
			if (exists.rowCount > 0) {
				return res.status(409).json({ error: 'Code already exists' });
			}
		}

		const insertSql = `INSERT INTO url_shortener (code, target_url) VALUES ($1, $2) RETURNING id, code, target_url, total_clicks, last_clicked_at, created_at, updated_at`;
		const inserted = await pool.query(insertSql, [finalCode, targetUrl]);
		return res.status(201).json(inserted.rows[0]);
	} catch (err) {
		// unique violation (concurrent) -> 409
		if (err && err.code === '23505') {
			return res.status(409).json({ error: 'Code already exists' });
		}
		console.error('POST /api/links error', err);
		return res.status(500).json({ error: 'Internal server error' });
	}
});

// GET /api/links
app.get('/api/links', async (req, res) => {
	const { search } = req.query || {};
	try {
		let q = `SELECT id, code, target_url, total_clicks, last_clicked_at, created_at, updated_at FROM url_shortener`;
		const params = [];
		if (search) {
			q += ` WHERE code ILIKE $1 OR target_url ILIKE $1`;
			params.push(`%${search}%`);
		}
		q += ` ORDER BY created_at DESC`;
		const r = await pool.query(q, params);
		return res.json(r.rows);
	} catch (err) {
		console.error('GET /api/links error', err);
		return res.status(500).json({ error: 'Internal server error' });
	}
});

// GET /api/links/:code
app.get('/api/links/:code', async (req, res) => {
	const { code } = req.params;
	try {
		const r = await pool.query(`SELECT id, code, target_url, total_clicks, last_clicked_at, created_at, updated_at FROM url_shortener WHERE code = $1`, [code]);
		if (r.rowCount === 0) return res.status(404).json({ error: 'Link not found' });
		return res.json(r.rows[0]);
	} catch (err) {
		console.error('GET /api/links/:code error', err);
		return res.status(500).json({ error: 'Internal server error' });
	}
});

// DELETE /api/links/:code
app.delete('/api/links/:code', async (req, res) => {
	const { code } = req.params;
	try {
		const d = await pool.query('DELETE FROM url_shortener WHERE code = $1 RETURNING id', [code]);
		if (d.rowCount === 0) return res.status(404).json({ error: 'Link not found' });
		return res.status(204).send();
	} catch (err) {
		console.error('DELETE /api/links/:code error', err);
		return res.status(500).json({ error: 'Internal server error' });
	}
});

// Redirect route (must be last so it doesn't conflict with /api, /healthz)
app.get('/:code', async (req, res) => {
	const { code } = req.params;
	// ensure not matching reserved prefixes and matches code pattern
	if (!/^[A-Za-z0-9]{6,8}$/.test(code)) {
		return res.status(404).send('Not found');
	}
	try {
		const u = await pool.query(`UPDATE url_shortener SET total_clicks = total_clicks + 1, last_clicked_at = NOW(), updated_at = NOW() WHERE code = $1 RETURNING target_url`, [code]);
		if (u.rowCount === 0) return res.status(404).send('Not found');
		const target = u.rows[0].target_url;
		return res.redirect(302, target);
	} catch (err) {
		console.error('Redirect error', err);
		return res.status(500).send('Server error');
	}
});

// Start server after ensuring DB
(async () => {
	try {
		await ensureTable();
		app.listen(PORT, () => {
			console.log(`Server listening on port ${PORT}`);
		});
	} catch (err) {
		console.error('Failed to start server', err);
		process.exit(1);
	}
})();


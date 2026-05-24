// ReTool — a marketplace for machine shops to list and trade cutting tools.
//
// Stack: Node + Express + node:sqlite (built-in, no native build) + multer + Anthropic SDK.
// No accounts: shops are identified by email (lite identity).
//
// Requires Node.js v22.5 or newer.
// Run:  npm install && npm start
// Env:  ANTHROPIC_API_KEY (required for auto-fill), PORT (optional, default 3000)

require('dotenv').config();

const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');

// Use Node's built-in SQLite. No native build required.
let DatabaseSync;
try {
  ({ DatabaseSync } = require('node:sqlite'));
} catch (e) {
  console.error('\nCould not load node:sqlite.');
  console.error('You need Node.js v22.5 or newer. Run `node --version` to check.');
  console.error('Install/upgrade at https://nodejs.org/ (LTS recommended).');
  console.error('On Node 22.5–22.x you may need: node --experimental-sqlite server.js\n');
  process.exit(1);
}

const PORT = parseInt(process.env.PORT || '3000', 10);
const ROOT = __dirname;
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const DB_PATH = path.join(ROOT, 'data.db');
const ANTHROPIC_MODEL = process.env.ANTHROPIC_MODEL || 'claude-haiku-4-5-20251001';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------- Database ----------
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS tools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_name        TEXT NOT NULL,
    shop_email       TEXT NOT NULL,
    manufacturer     TEXT NOT NULL,
    part_number      TEXT,
    edp              TEXT,
    tool_type        TEXT,
    application      TEXT,
    material         TEXT,
    coating          TEXT,
    flutes           INTEGER,
    diameter         TEXT,
    length_overall   TEXT,
    length_of_cut    TEXT,
    shank_diameter   TEXT,
    condition        TEXT,
    quantity         INTEGER DEFAULT 1,
    asking_price     TEXT,
    trade_preferences TEXT,
    notes            TEXT,
    photo_filename   TEXT,
    ai_filled        INTEGER DEFAULT 0,
    status           TEXT DEFAULT 'available',
    created_at       TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_tools_manufacturer ON tools(manufacturer);
  CREATE INDEX IF NOT EXISTS idx_tools_part_number  ON tools(part_number);
  CREATE INDEX IF NOT EXISTS idx_tools_shop_email   ON tools(shop_email);

  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id     INTEGER NOT NULL REFERENCES tools(id) ON DELETE CASCADE,
    from_shop_name TEXT NOT NULL,
    from_email     TEXT NOT NULL,
    to_email       TEXT NOT NULL,
    body           TEXT NOT NULL,
    read_at        TEXT,
    created_at     TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_messages_to_email   ON messages(to_email);
  CREATE INDEX IF NOT EXISTS idx_messages_from_email ON messages(from_email);
  CREATE INDEX IF NOT EXISTS idx_messages_listing    ON messages(listing_id);
`);

// ---------- Anthropic ----------
const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// ---------- Express ----------
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(ROOT, 'public')));
app.use('/uploads', express.static(UPLOAD_DIR));

// ---------- File uploads ----------
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const safe = file.originalname.replace(/[^a-z0-9._-]/gi, '_');
      cb(null, `${Date.now()}_${Math.round(Math.random() * 1e6)}_${safe}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image uploads are allowed.'));
  },
});

// ---------- Helpers ----------
function normalizeEmail(s) {
  return String(s || '').trim().toLowerCase();
}
function requireFields(obj, fields) {
  const missing = fields.filter((f) => !obj[f] || String(obj[f]).trim() === '');
  if (missing.length) return `Missing required fields: ${missing.join(', ')}`;
  return null;
}
function toIntOrNull(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : null;
}
function numify(v) { return typeof v === 'bigint' ? Number(v) : v; }

function publicListing(row) {
  if (!row) return null;
  return {
    id: numify(row.id),
    shop_name: row.shop_name,
    shop_email: row.shop_email,
    manufacturer: row.manufacturer,
    part_number: row.part_number,
    edp: row.edp,
    tool_type: row.tool_type,
    application: row.application,
    material: row.material,
    coating: row.coating,
    flutes: numify(row.flutes),
    diameter: row.diameter,
    length_overall: row.length_overall,
    length_of_cut: row.length_of_cut,
    shank_diameter: row.shank_diameter,
    condition: row.condition,
    quantity: numify(row.quantity),
    asking_price: row.asking_price,
    trade_preferences: row.trade_preferences,
    notes: row.notes,
    photo_url: row.photo_filename ? `/uploads/${row.photo_filename}` : null,
    ai_filled: !!row.ai_filled,
    status: row.status,
    created_at: row.created_at,
  };
}

// ---------- Listings API ----------
app.get('/api/listings', (req, res) => {
  const { q, manufacturer, tool_type, status } = req.query;
  const where = [];
  const params = {};
  where.push('status = @status');
  params.status = status || 'available';
  if (q) {
    where.push(`(
      LOWER(manufacturer)   LIKE @q OR
      LOWER(part_number)    LIKE @q OR
      LOWER(edp)            LIKE @q OR
      LOWER(tool_type)      LIKE @q OR
      LOWER(application)    LIKE @q OR
      LOWER(notes)          LIKE @q OR
      LOWER(material)       LIKE @q
    )`);
    params.q = `%${String(q).toLowerCase()}%`;
  }
  if (manufacturer) { where.push('LOWER(manufacturer) = @manufacturer'); params.manufacturer = String(manufacturer).toLowerCase(); }
  if (tool_type)   { where.push('LOWER(tool_type) = @tool_type');         params.tool_type   = String(tool_type).toLowerCase();   }

  const rows = db.prepare(`
    SELECT * FROM tools WHERE ${where.join(' AND ')}
    ORDER BY datetime(created_at) DESC LIMIT 200
  `).all(params);
  res.json({ listings: rows.map(publicListing) });
});

app.get('/api/listings/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Listing not found' });
  res.json({ listing: publicListing(row) });
});

app.post('/api/listings', upload.single('photo'), (req, res) => {
  const b = req.body || {};
  const err = requireFields(b, ['shop_name', 'shop_email', 'manufacturer']);
  if (err) return res.status(400).json({ error: err });
  if (!b.part_number && !b.edp) return res.status(400).json({ error: 'Provide a part number or EDP.' });

  const info = db.prepare(`
    INSERT INTO tools (
      shop_name, shop_email, manufacturer, part_number, edp,
      tool_type, application, material, coating, flutes,
      diameter, length_overall, length_of_cut, shank_diameter,
      condition, quantity, asking_price, trade_preferences, notes,
      photo_filename, ai_filled
    ) VALUES (
      @shop_name, @shop_email, @manufacturer, @part_number, @edp,
      @tool_type, @application, @material, @coating, @flutes,
      @diameter, @length_overall, @length_of_cut, @shank_diameter,
      @condition, @quantity, @asking_price, @trade_preferences, @notes,
      @photo_filename, @ai_filled
    )
  `).run({
    shop_name: b.shop_name.trim(),
    shop_email: normalizeEmail(b.shop_email),
    manufacturer: b.manufacturer.trim(),
    part_number: b.part_number?.trim() || null,
    edp: b.edp?.trim() || null,
    tool_type: b.tool_type?.trim() || null,
    application: b.application?.trim() || null,
    material: b.material?.trim() || null,
    coating: b.coating?.trim() || null,
    flutes: toIntOrNull(b.flutes),
    diameter: b.diameter?.trim() || null,
    length_overall: b.length_overall?.trim() || null,
    length_of_cut: b.length_of_cut?.trim() || null,
    shank_diameter: b.shank_diameter?.trim() || null,
    condition: b.condition?.trim() || null,
    quantity: toIntOrNull(b.quantity) ?? 1,
    asking_price: b.asking_price?.trim() || null,
    trade_preferences: b.trade_preferences?.trim() || null,
    notes: b.notes?.trim() || null,
    photo_filename: req.file ? req.file.filename : null,
    ai_filled: b.ai_filled === 'true' || b.ai_filled === true ? 1 : 0,
  });
  const row = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ listing: publicListing(row) });
});

app.delete('/api/listings/:id', (req, res) => {
  const email = normalizeEmail(req.query.email);
  if (!email) return res.status(400).json({ error: 'email query param required' });
  const row = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Listing not found' });
  if (row.shop_email !== email) return res.status(403).json({ error: 'Email does not match the listing owner.' });
  db.prepare('DELETE FROM tools WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.post('/api/listings/:id/status', (req, res) => {
  const { email, status } = req.body || {};
  const allowed = ['available', 'traded', 'removed'];
  if (!allowed.includes(status)) return res.status(400).json({ error: `status must be one of ${allowed.join(', ')}` });
  const row = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: 'Listing not found' });
  if (row.shop_email !== normalizeEmail(email)) return res.status(403).json({ error: 'Email does not match the listing owner.' });
  db.prepare('UPDATE tools SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  res.json({ ok: true });
});

// ---------- AI auto-fill (with web search) ----------
// Set WEB_SEARCH=false in .env to disable searching and use the model's
// training knowledge only (faster + cheaper, less accurate).
const WEB_SEARCH_ENABLED = process.env.WEB_SEARCH !== 'false';

app.post('/api/autofill', async (req, res) => {
  const { manufacturer, part_number, edp } = req.body || {};
  if (!manufacturer || (!part_number && !edp)) {
    return res.status(400).json({ error: 'manufacturer and (part_number or edp) are required.' });
  }
  if (!anthropic) {
    return res.status(503).json({
      error: 'ANTHROPIC_API_KEY is not set on the server. Add it to .env and restart to enable auto-fill.',
    });
  }

  const searchHint = WEB_SEARCH_ENABLED
    ? `You have a web_search tool. USE IT to find the actual product page. Good search targets:
- The manufacturer's own catalog page (e.g., harveytool.com, kennametal.com, sandvik.coromant.com)
- Major distributors: MSC Industrial, Travers Tool, McMaster-Carr, Zoro, Grainger
Search with the manufacturer name + part number. Read the page and extract specs as listed.
If the first search doesn't find the exact part, try another phrasing or a different distributor.`
    : 'Use your training knowledge.';

  const prompt = `You are a machinist's reference assistant. Look up the specifications of this cutting tool.

Manufacturer: ${manufacturer}
Part number: ${part_number || '(not provided)'}
EDP / item code: ${edp || '(not provided)'}

${searchHint}

Also try to find the NEW retail price (manufacturer suggested or a major distributor's list price). The user can decide what to charge based on actual condition; we just need a reference.

When you are done searching, respond with ONLY a single JSON object as your FINAL message (no prose around it, no markdown fences). Use null for any field you genuinely don't know — do NOT guess.

{
  "tool_type": string | null,
  "application": string | null,
  "material": string | null,
  "coating": string | null,
  "flutes": integer | null,
  "diameter": string | null,
  "length_overall": string | null,
  "length_of_cut": string | null,
  "shank_diameter": string | null,
  "new_retail_estimate": string | null,   // e.g. "$28 (MSC)", "$15–$22", "$140/box of 10". Include currency & whether it's per-each or per-pack. Null if not findable.
  "value_basis": string | null,            // 1 short sentence on where the price came from (e.g. "MSC list price, single unit").
  "confidence": "high" | "medium" | "low",
  "source_url": string | null,
  "notes": string | null
}`;

  try {
    const apiOpts = {
      model: ANTHROPIC_MODEL,
      max_tokens: 2500,
      messages: [{ role: 'user', content: prompt }],
    };
    if (WEB_SEARCH_ENABLED) {
      apiOpts.tools = [{
        type: 'web_search_20250305',
        name: 'web_search',
        max_uses: 5,
      }];
    }

    const resp = await anthropic.messages.create(apiOpts);

    // Concatenate all text blocks Claude returned. With web search the response
    // may contain server_tool_use and web_search_tool_result blocks interleaved.
    const fullText = (resp.content || [])
      .filter(c => c.type === 'text')
      .map(c => c.text)
      .join('\n')
      .trim();

    // Find the last JSON object in the text — Claude should put it at the end.
    const objects = [...fullText.matchAll(/\{[\s\S]*?\}(?=\s*$|\s*[^,\]\}])/g)];
    let jsonCandidate = null;
    if (objects.length) {
      jsonCandidate = objects[objects.length - 1][0];
    } else {
      // Fallback: greedy match from first '{' to last '}'
      const start = fullText.indexOf('{');
      const end = fullText.lastIndexOf('}');
      if (start !== -1 && end > start) jsonCandidate = fullText.slice(start, end + 1);
    }

    if (!jsonCandidate) {
      return res.status(502).json({
        error: 'AI did not return JSON.',
        raw: fullText.slice(0, 800),
      });
    }
    jsonCandidate = jsonCandidate.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

    let parsed;
    try { parsed = JSON.parse(jsonCandidate); }
    catch (e) {
      return res.status(502).json({
        error: 'AI returned an unparseable JSON object.',
        raw: jsonCandidate.slice(0, 800),
      });
    }

    if (parsed.flutes !== null && parsed.flutes !== undefined) {
      const n = parseInt(parsed.flutes, 10);
      parsed.flutes = Number.isFinite(n) ? n : null;
    }

    // Collect any URLs Claude actually fetched, for transparency.
    const searched = [];
    for (const block of resp.content || []) {
      if (block.type === 'server_tool_use' && block.name === 'web_search' && block.input?.query) {
        searched.push({ query: block.input.query });
      }
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const r of block.content) {
          if (r.type === 'web_search_result' && r.url) {
            searched.push({ url: r.url, title: r.title || null });
          }
        }
      }
    }

    res.json({
      specs: parsed,
      model: ANTHROPIC_MODEL,
      web_search_used: WEB_SEARCH_ENABLED,
      search_trail: searched.slice(0, 10),
    });
  } catch (e) {
    console.error('Autofill error:', e);
    res.status(500).json({ error: e.message || 'Autofill failed.' });
  }
});

// ---------- Messaging API ----------
app.post('/api/messages', (req, res) => {
  const { listing_id, from_shop_name, from_email, body } = req.body || {};
  const err = requireFields(req.body || {}, ['listing_id', 'from_shop_name', 'from_email', 'body']);
  if (err) return res.status(400).json({ error: err });
  const listing = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(listing_id));
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const fromEmail = normalizeEmail(from_email);
  if (fromEmail === listing.shop_email) {
    return res.status(400).json({ error: "You can't message your own listing." });
  }
  const info = db.prepare(`
    INSERT INTO messages (listing_id, from_shop_name, from_email, to_email, body)
    VALUES (@listing_id, @from_shop_name, @from_email, @to_email, @body)
  `).run({
    listing_id: Number(listing_id),
    from_shop_name: String(from_shop_name).trim(),
    from_email: fromEmail,
    to_email: listing.shop_email,
    body: String(body).trim(),
  });
  res.status(201).json({ id: numify(info.lastInsertRowid) });
});

app.post('/api/messages/reply', (req, res) => {
  const { listing_id, my_email, my_shop_name, other_email, body } = req.body || {};
  const err = requireFields(req.body || {}, ['listing_id', 'my_email', 'my_shop_name', 'other_email', 'body']);
  if (err) return res.status(400).json({ error: err });
  const listing = db.prepare('SELECT * FROM tools WHERE id = ?').get(Number(listing_id));
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const me = normalizeEmail(my_email);
  const other = normalizeEmail(other_email);
  if (me !== listing.shop_email && other !== listing.shop_email) {
    return res.status(400).json({ error: 'Reply must involve the listing owner.' });
  }
  const info = db.prepare(`
    INSERT INTO messages (listing_id, from_shop_name, from_email, to_email, body)
    VALUES (@listing_id, @from_shop_name, @from_email, @to_email, @body)
  `).run({
    listing_id: Number(listing_id),
    from_shop_name: String(my_shop_name).trim(),
    from_email: me,
    to_email: other,
    body: String(body).trim(),
  });
  res.status(201).json({ id: numify(info.lastInsertRowid) });
});

app.get('/api/inbox', (req, res) => {
  const email = normalizeEmail(req.query.email);
  if (!email) return res.status(400).json({ error: 'email query param required' });
  const rows = db.prepare(`
    SELECT m.*, t.manufacturer, t.part_number, t.edp, t.shop_name AS listing_shop_name, t.shop_email AS listing_shop_email
    FROM messages m LEFT JOIN tools t ON t.id = m.listing_id
    WHERE m.from_email = @email OR m.to_email = @email
    ORDER BY datetime(m.created_at) ASC
  `).all({ email });

  const threads = new Map();
  for (const m of rows) {
    const other = m.from_email === email ? m.to_email : m.from_email;
    const key = `${m.listing_id}::${other}`;
    if (!threads.has(key)) {
      threads.set(key, {
        listing_id: numify(m.listing_id),
        listing_summary: m.manufacturer
          ? `${m.manufacturer} ${m.part_number || m.edp || ''}`.trim()
          : '(listing deleted)',
        other_email: other,
        other_shop_name:
          other === m.listing_shop_email
            ? m.listing_shop_name
            : (m.from_email === other ? m.from_shop_name : null),
        messages: [],
        last_at: m.created_at,
        unread: 0,
      });
    }
    const t = threads.get(key);
    if (!t.other_shop_name && m.from_email === other) t.other_shop_name = m.from_shop_name;
    t.messages.push({
      id: numify(m.id),
      from_email: m.from_email,
      from_shop_name: m.from_shop_name,
      body: m.body,
      created_at: m.created_at,
      is_mine: m.from_email === email,
      read_at: m.read_at,
    });
    t.last_at = m.created_at;
    if (m.to_email === email && !m.read_at) t.unread += 1;
  }
  res.json({ threads: Array.from(threads.values()).sort((a, b) => new Date(b.last_at) - new Date(a.last_at)) });
});

app.post('/api/inbox/mark-read', (req, res) => {
  const email = normalizeEmail(req.body.email);
  const { listing_id, other_email } = req.body || {};
  if (!email || !listing_id || !other_email) {
    return res.status(400).json({ error: 'email, listing_id, other_email required' });
  }
  db.prepare(`
    UPDATE messages SET read_at = datetime('now')
    WHERE listing_id = ? AND to_email = ? AND from_email = ? AND read_at IS NULL
  `).run(Number(listing_id), email, normalizeEmail(other_email));
  res.json({ ok: true });
});

// ---------- Static page routes ----------
app.get(['/', '/browse'], (_req, res) => res.sendFile(path.join(ROOT, 'public', 'index.html')));
app.get('/post',    (_req, res) => res.sendFile(path.join(ROOT, 'public', 'post.html')));
app.get('/listing', (_req, res) => res.sendFile(path.join(ROOT, 'public', 'listing.html')));
app.get('/inbox',   (_req, res) => res.sendFile(path.join(ROOT, 'public', 'inbox.html')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(400).json({ error: err.message || 'Request failed.' });
});

app.listen(PORT, () => {
  console.log(`ReTool listening on http://localhost:${PORT}`);
  if (!anthropic) console.log('  (ANTHROPIC_API_KEY not set — AI auto-fill will be disabled.)');
});

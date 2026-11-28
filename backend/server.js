const http = require('node:http');
const path = require('node:path');
const { readFile, stat } = require('node:fs/promises');

const PORT = Number(process.env.PORT || 4174);
const maxUploadBytes = 24 * 1024 * 1024;
const distRoot = path.resolve(__dirname, '../frontend/dist');
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
let sql = null;

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request, maxBytes = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(new Error('Send a valid JSON request.'), { status: 400 }); }
}

async function initializeDatabase() {
  if (!process.env.DATABASE_URL) return;
  const { neon } = await import('@neondatabase/serverless');
  sql = neon(process.env.DATABASE_URL);
  await sql`CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    normalized_name TEXT GENERATED ALWAYS AS (lower(trim(name))) STORED,
    phone TEXT,
    note TEXT NOT NULL DEFAULT 'Customer',
    balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS customers_normalized_name_uidx ON customers (normalized_name)`;
  await sql`CREATE TABLE IF NOT EXISTS ledger_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('credit', 'payment')),
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    note TEXT NOT NULL DEFAULT '',
    transcript TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'en',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`SELECT 1`;
}

async function handleCustomers(request, response) {
  if (!sql) return sendJson(response, 503, { error: 'Neon is not configured. Add DATABASE_URL to .env and restart the API.' });
  if (request.method === 'GET') {
    const customers = await sql`SELECT id, name, phone, note, balance::float8 AS balance, created_at FROM customers ORDER BY lower(name)`;
    return sendJson(response, 200, { customers });
  }
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  const body = await readJson(request);
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!name || name.length > 64) return sendJson(response, 400, { error: 'Enter a customer name between 1 and 64 characters.' });
  if (phone.length > 20) return sendJson(response, 400, { error: 'Phone number must be 20 characters or fewer.' });
  const inserted = await sql`INSERT INTO customers (name, phone) VALUES (${name}, ${phone || null}) ON CONFLICT (normalized_name) DO NOTHING RETURNING id, name, phone, note, balance::float8 AS balance, created_at`;
  if (!inserted.length) return sendJson(response, 409, { error: 'That customer already exists in the khata.' });
  return sendJson(response, 201, { customer: inserted[0] });
}

async function handleEntries(request, response) {
  if (!sql) return sendJson(response, 503, { error: 'Neon is not configured. Add DATABASE_URL to .env and restart the API.' });
  if (request.method === 'GET') {
    const entries = await sql`SELECT e.id, e.customer_id AS "customerId", c.name AS "customerName", e.entry_type AS type, e.amount::float8 AS amount, e.note, e.transcript, e.language, e.created_at AS "createdAt" FROM ledger_entries e JOIN customers c ON c.id=e.customer_id ORDER BY e.created_at DESC LIMIT 100`;
    return sendJson(response, 200, { entries });
  }
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  const body = await readJson(request);
  const type = body.type;
  const amount = Number(body.amount);
  const language = body.language === 'hi' ? 'hi' : 'en';
  if (!['credit', 'payment'].includes(type) || !Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) {
    return sendJson(response, 400, { error: 'Entry must have a valid type and amount.' });
  }
  let customer;
  if (body.customerId) {
    [customer] = await sql`SELECT id, name, balance::float8 AS balance FROM customers WHERE id=${body.customerId}`;
  } else if (typeof body.name === 'string' && body.name.trim() && type === 'credit') {
    const name = body.name.trim().replace(/\s+/g, ' ');
    [customer] = await sql`INSERT INTO customers (name) VALUES (${name}) ON CONFLICT (normalized_name) DO UPDATE SET name=EXCLUDED.name RETURNING id, name, balance::float8 AS balance`;
  }
  if (!customer) return sendJson(response, 404, { error: 'Customer khata not found. Add the customer before recording a payment.' });
  const inserted = await sql`
    WITH updated_customer AS (
      UPDATE customers
      SET balance = balance + CASE WHEN ${type} = 'credit' THEN (${amount}::numeric) ELSE -(${amount}::numeric) END
      WHERE id=${customer.id} AND (${type} = 'credit' OR balance >= ${amount})
      RETURNING id, balance
    ), inserted_entry AS (
      INSERT INTO ledger_entries (customer_id, entry_type, amount, note, transcript, language)
      SELECT id, ${type}, ${amount}, ${String(body.note || '').slice(0, 140)}, ${String(body.transcript || '').slice(0, 500)}, ${language}
      FROM updated_customer
      RETURNING id, customer_id, entry_type, amount, note, transcript, language, created_at
    )
    SELECT inserted_entry.id, inserted_entry.customer_id AS "customerId", ${customer.name} AS "customerName",
      inserted_entry.entry_type AS type, inserted_entry.amount::float8 AS amount, inserted_entry.note,
      inserted_entry.transcript, inserted_entry.language, inserted_entry.created_at AS "createdAt",
      updated_customer.balance::float8 AS balance
    FROM inserted_entry JOIN updated_customer ON updated_customer.id=inserted_entry.customer_id`;
  if (!inserted.length) return sendJson(response, 409, { error: `${customer.name} does not have enough outstanding credit for that payment.` });
  return sendJson(response, 201, { entry: inserted[0] });
}

async function transcribeAudio({ body, contentType, apiKey = process.env.GROQ_API_KEY, fetchImpl = fetch }) {
  if (!apiKey) return { status: 503, data: { error: 'Groq is not configured. Add GROQ_API_KEY to .env and restart the API.' } };
  if (!contentType?.toLowerCase().startsWith('multipart/form-data; boundary=')) return { status: 400, data: { error: 'The recording upload was incomplete. Please record again.' } };
  try {
    const upstream = await fetchImpl('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': contentType },
      body,
      signal: AbortSignal.timeout(60_000),
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) return { status: upstream.status === 401 ? 502 : upstream.status, data: { error: upstream.status === 401 ? 'Groq rejected the API key. Check GROQ_API_KEY in .env.' : result.error?.message || 'Groq could not transcribe that recording.' } };
    const data = { text: result.text || '' };
    const probabilities = Array.isArray(result.segments)
      ? result.segments.map(segment => Number(segment.no_speech_prob)).filter(Number.isFinite)
      : [];
    if (probabilities.length) data.noSpeechProbability = probabilities.reduce((sum, value) => sum + value, 0) / probabilities.length;
    return { status: 200, data };
  } catch (error) {
    console.error('Groq transcription transport failed:', error.name, error.cause?.code || 'no-cause-code');
    return { status: 502, data: { error: error.name === 'TimeoutError' ? 'Transcription took too long. Check your internet connection and try again.' : 'Could not reach Groq. Check your internet connection and try again.' } };
  }
}

async function handleTranscription(request, response) {
  const contentType = request.headers['content-type'] || '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data; boundary=')) return sendJson(response, 400, { error: 'The recording upload was incomplete. Please record again.' });
  if (Number(request.headers['content-length']) > maxUploadBytes) { request.resume(); return sendJson(response, 413, { error: 'Recording is too large. Keep voice entries under 30 seconds.' }); }
  const chunks = [];
  let size = 0;
  let oversized = false;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxUploadBytes) { oversized = true; chunks.length = 0; continue; }
    if (!oversized) chunks.push(chunk);
  }
  if (oversized) return sendJson(response, 413, { error: 'Recording is too large. Keep voice entries under 30 seconds.' });
  const result = await transcribeAudio({ body: Buffer.concat(chunks), contentType });
  return sendJson(response, result.status, result.data);
}

async function serveStatic(request, response, pathname) {
  let filePath = path.resolve(distRoot, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`);
  const relative = path.relative(distRoot, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) filePath = path.join(distRoot, 'index.html');
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) filePath = path.join(filePath, 'index.html');
    const content = await readFile(filePath);
    response.writeHead(200, { 'Content-Type': mimeTypes[path.extname(filePath)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Frontend build not found. Run npm run build or use npm run dev.');
  }
}

async function createServer() {
  try {
    await initializeDatabase();
    console.log(sql ? 'Neon schema is ready.' : 'Neon is not configured. Set DATABASE_URL to enable customer and ledger storage.');
  }
  catch (error) { console.error(`Neon setup failed: ${error.message}`); sql = null; }
  return http.createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    try {
      if (pathname === '/api/health' && request.method === 'GET') return sendJson(response, 200, { ok: true, databaseConfigured: Boolean(sql), groqConfigured: Boolean(process.env.GROQ_API_KEY) });
      if (pathname === '/api/customers') return await handleCustomers(request, response);
      if (pathname === '/api/entries') return await handleEntries(request, response);
      if (pathname === '/api/transcribe' && request.method === 'POST') return await handleTranscription(request, response);
      if (pathname.startsWith('/api/')) return sendJson(response, 404, { error: 'API route not found.' });
      if (request.method !== 'GET' && request.method !== 'HEAD') return sendJson(response, 405, { error: 'Method not allowed.' });
      return await serveStatic(request, response, pathname);
    } catch (error) {
      if (!response.headersSent) return sendJson(response, error.status || 500, { error: error.status ? error.message : 'The server could not complete that request.' });
      response.destroy();
    }
  });
}

if (require.main === module) {
  createServer().then(server => server.listen(PORT, '127.0.0.1', () => console.log(`Bol Khata API is running at http://127.0.0.1:${PORT}`)));
}

module.exports = { createServer, readJson, transcribeAudio };

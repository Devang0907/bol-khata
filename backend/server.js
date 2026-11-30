const http = require('node:http');
const path = require('node:path');
const { readFile, stat } = require('node:fs/promises');
const {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  readSessionToken,
  sessionCookie,
  sessionMaxAgeSeconds,
  verifyPassword,
} = require('./auth.js');

const PORT = Number(process.env.PORT || 4174);
const HOST = process.env.HOST || '127.0.0.1';
const maxUploadBytes = 24 * 1024 * 1024;
const distRoot = path.resolve(__dirname, '../frontend/dist');
const mimeTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
let sql = null;

function sendJson(response, status, data, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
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
  await sql`CREATE TABLE IF NOT EXISTS app_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    shop_name TEXT NOT NULL,
    email TEXT NOT NULL,
    email_normalized TEXT GENERATED ALWAYS AS (lower(trim(email))) STORED,
    password_salt TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS app_users_email_normalized_uidx ON app_users (email_normalized)`;
  await sql`CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON auth_sessions (expires_at)`;
  await sql`CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES app_users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    normalized_name TEXT GENERATED ALWAYS AS (lower(trim(name))) STORED,
    phone TEXT,
    note TEXT NOT NULL DEFAULT 'Customer',
    balance NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`;
  await sql`ALTER TABLE customers ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES app_users(id) ON DELETE CASCADE`;
  await sql`DROP INDEX IF EXISTS customers_normalized_name_uidx`;
  await sql`CREATE UNIQUE INDEX IF NOT EXISTS customers_owner_normalized_name_uidx ON customers (owner_id, normalized_name) WHERE owner_id IS NOT NULL`;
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

function safeUser(user) {
  return { id: user.id, name: user.name, shopName: user.shop_name, email: user.email };
}

async function getCurrentUser(request) {
  const token = readSessionToken(request.headers.cookie || '');
  if (!sql || !token) return null;
  const tokenHash = hashSessionToken(token);
  const rows = await sql`SELECT u.id, u.name, u.shop_name, u.email FROM auth_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=${tokenHash} AND s.expires_at > now()`;
  return rows[0] || null;
}

async function createLoginSession(user, response, request) {
  const token = createSessionToken();
  await sql`INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (${hashSessionToken(token)}, ${user.id}, now() + interval '30 days')`;
  const secureCookie = Boolean(request.socket.encrypted) || process.env.NODE_ENV === 'production';
  sendJson(response, 200, { user: safeUser(user) }, { 'Set-Cookie': sessionCookie(token, sessionMaxAgeSeconds, secureCookie) });
}

async function handleAuth(request, response, pathname) {
  if (!sql) return sendJson(response, 503, { error: 'Account storage is unavailable. Check the database connection.' });
  if (pathname === '/api/auth/me' && request.method === 'GET') {
    const user = await getCurrentUser(request);
    return user ? sendJson(response, 200, { user: safeUser(user) }) : sendJson(response, 401, { error: 'Sign in to continue.' });
  }
  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    const token = readSessionToken(request.headers.cookie || '');
    if (token) await sql`DELETE FROM auth_sessions WHERE token_hash=${hashSessionToken(token)}`;
    const secureCookie = Boolean(request.socket.encrypted) || process.env.NODE_ENV === 'production';
    return sendJson(response, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0, secureCookie) });
  }
  if (pathname === '/api/auth/signup' && request.method === 'POST') {
    const body = await readJson(request);
    const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    const shopName = typeof body.shopName === 'string' ? body.shopName.trim().replace(/\s+/g, ' ') : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (name.length < 2 || name.length > 80 || shopName.length < 2 || shopName.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email) || email.length > 254 || password.length < 8 || password.length > 128) {
      return sendJson(response, 400, { error: 'Enter your name, shop name, valid email, and a password of at least 8 characters.' });
    }
    const { salt, hash } = await hashPassword(password);
    let inserted;
    try {
      inserted = await sql`INSERT INTO app_users (name, shop_name, email, password_salt, password_hash) VALUES (${name}, ${shopName}, ${email}, ${salt}, ${hash}) RETURNING id, name, shop_name, email`;
    } catch (error) {
      if (error.code === '23505') return sendJson(response, 409, { error: 'An account with this email already exists.' });
      throw error;
    }
    const [count] = await sql`SELECT count(*)::int AS count FROM app_users`;
    if (count.count === 1) await sql`UPDATE customers SET owner_id=${inserted[0].id} WHERE owner_id IS NULL`;
    return createLoginSession(inserted[0], response, request);
  }
  if (pathname === '/api/auth/login' && request.method === 'POST') {
    const body = await readJson(request);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const [user] = await sql`SELECT id, name, shop_name, email, password_salt, password_hash FROM app_users WHERE email_normalized=${email}`;
    if (!user || !(await verifyPassword(password, user.password_salt, user.password_hash))) return sendJson(response, 401, { error: 'Email or password is incorrect.' });
    return createLoginSession(user, response, request);
  }
  return sendJson(response, 404, { error: 'Auth route not found.' });
}

async function handleCustomers(request, response, user) {
  if (!sql) return sendJson(response, 503, { error: 'Neon is not configured. Add DATABASE_URL to .env and restart the API.' });
  if (request.method === 'GET') {
    const customers = await sql`SELECT id, name, phone, note, balance::float8 AS balance, created_at FROM customers WHERE owner_id=${user.id} ORDER BY lower(name)`;
    return sendJson(response, 200, { customers });
  }
  if (request.method !== 'POST') return sendJson(response, 405, { error: 'Method not allowed.' });
  const body = await readJson(request);
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!name || name.length > 64) return sendJson(response, 400, { error: 'Enter a customer name between 1 and 64 characters.' });
  if (phone.length > 20) return sendJson(response, 400, { error: 'Phone number must be 20 characters or fewer.' });
  const inserted = await sql`INSERT INTO customers (owner_id, name, phone) VALUES (${user.id}, ${name}, ${phone || null}) ON CONFLICT (owner_id, normalized_name) WHERE owner_id IS NOT NULL DO NOTHING RETURNING id, name, phone, note, balance::float8 AS balance, created_at`;
  if (!inserted.length) return sendJson(response, 409, { error: 'That customer already exists in the khata.' });
  return sendJson(response, 201, { customer: inserted[0] });
}

async function handleEntries(request, response, user) {
  if (!sql) return sendJson(response, 503, { error: 'Neon is not configured. Add DATABASE_URL to .env and restart the API.' });
  if (request.method === 'GET') {
    const entries = await sql`SELECT e.id, e.customer_id AS "customerId", c.name AS "customerName", e.entry_type AS type, e.amount::float8 AS amount, e.note, e.transcript, e.language, e.created_at AS "createdAt" FROM ledger_entries e JOIN customers c ON c.id=e.customer_id WHERE c.owner_id=${user.id} ORDER BY e.created_at DESC LIMIT 100`;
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
    [customer] = await sql`SELECT id, name, balance::float8 AS balance FROM customers WHERE id=${body.customerId} AND owner_id=${user.id}`;
  } else if (typeof body.name === 'string' && body.name.trim() && type === 'credit') {
    const name = body.name.trim().replace(/\s+/g, ' ');
    [customer] = await sql`INSERT INTO customers (owner_id, name) VALUES (${user.id}, ${name}) ON CONFLICT (owner_id, normalized_name) WHERE owner_id IS NOT NULL DO UPDATE SET name=EXCLUDED.name RETURNING id, name, balance::float8 AS balance`;
  }
  if (!customer) return sendJson(response, 404, { error: 'Customer khata not found. Add the customer before recording a payment.' });
  const inserted = await sql`
    WITH updated_customer AS (
      UPDATE customers
      SET balance = balance + CASE WHEN ${type} = 'credit' THEN (${amount}::numeric) ELSE -(${amount}::numeric) END
      WHERE id=${customer.id} AND owner_id=${user.id} AND (${type} = 'credit' OR balance >= ${amount})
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
    if (!path.extname(pathname)) {
      try {
        const index = await readFile(path.join(distRoot, 'index.html'));
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
        return response.end(request.method === 'HEAD' ? undefined : index);
      } catch {}
    }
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
      if (pathname.startsWith('/api/auth/')) return await handleAuth(request, response, pathname);
      if (pathname === '/api/customers' || pathname === '/api/entries') {
        const user = await getCurrentUser(request);
        if (!user) return sendJson(response, 401, { error: 'Sign in to use your ledger.' });
        if (pathname === '/api/customers') return await handleCustomers(request, response, user);
        return await handleEntries(request, response, user);
      }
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
  createServer().then(server => server.listen(PORT, HOST, () => console.log(`Bol Khata API is running at http://${HOST}:${PORT}`)));
}

module.exports = { createServer, readJson, transcribeAudio };

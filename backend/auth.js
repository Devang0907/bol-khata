const { createHash, randomBytes, scrypt: scryptCallback, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(scryptCallback);
const passwordBytes = 64;
const sessionMaxAgeSeconds = 60 * 60 * 24 * 30;

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, passwordBytes);
  return { salt, hash: hash.toString('hex') };
}

async function verifyPassword(password, salt, storedHash) {
  if (!salt || !storedHash || !/^[a-f0-9]{128}$/iu.test(storedHash)) return false;
  const actual = await scrypt(password, salt, passwordBytes);
  const expected = Buffer.from(storedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function createSessionToken() {
  return randomBytes(32).toString('base64url');
}

function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function readSessionToken(cookieHeader = '') {
  const entry = cookieHeader.split(';').map(value => value.trim()).find(value => value.startsWith('bol_khata_session='));
  return entry ? entry.slice('bol_khata_session='.length) : '';
}

function sessionCookie(token, maxAge = sessionMaxAgeSeconds, secure = false) {
  return `bol_khata_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

module.exports = {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  readSessionToken,
  sessionCookie,
  sessionMaxAgeSeconds,
  verifyPassword,
};

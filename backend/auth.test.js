const test = require('node:test');
const assert = require('node:assert/strict');
const { createSessionToken, hashPassword, hashSessionToken, readSessionToken, sessionCookie, verifyPassword } = require('./auth.js');

test('password hashes verify without storing or returning the password', async () => {
  const stored = await hashPassword('shopkeeper-secret');
  assert.notEqual(stored.hash, 'shopkeeper-secret');
  assert.equal(await verifyPassword('shopkeeper-secret', stored.salt, stored.hash), true);
  assert.equal(await verifyPassword('wrong-password', stored.salt, stored.hash), false);
});

test('session token cookies are HttpOnly and only the token hash is stable', () => {
  const token = createSessionToken();
  assert.equal(token.length > 32, true);
  assert.equal(hashSessionToken(token), hashSessionToken(token));
  assert.ok(sessionCookie(token).includes('HttpOnly; Path=/;'));
  assert.equal(readSessionToken(`other=value; ${sessionCookie(token)}`), token);
});

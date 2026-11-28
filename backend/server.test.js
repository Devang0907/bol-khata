const test = require('node:test');
const assert = require('node:assert/strict');
const { transcribeAudio } = require('./server.js');

test('transcription gives a setup message when Groq is not configured', async () => {
  let called = false;
  const result = await transcribeAudio({
    body: Buffer.from('audio'),
    contentType: 'multipart/form-data; boundary=x',
    apiKey: '',
    fetchImpl: async () => { called = true; },
  });
  assert.equal(result.status, 503);
  assert.match(result.data.error, /GROQ_API_KEY/);
  assert.equal(called, false);
});

test('transcription forwards multipart audio privately to Groq', async () => {
  let request;
  const body = Buffer.from('--boundary\r\naudio');
  const result = await transcribeAudio({
    body,
    contentType: 'multipart/form-data; boundary=boundary',
    apiKey: 'test-key',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200, json: async () => ({ text: 'Sita ko 180 udhaar', segments: [{ no_speech_prob: 0.1 }, { no_speech_prob: 0.3 }] }) };
    },
  });
  assert.equal(request.url, 'https://api.groq.com/openai/v1/audio/transcriptions');
  assert.equal(request.options.headers.Authorization, 'Bearer test-key');
  assert.equal(request.options.body, body);
  assert.deepEqual(result, { status: 200, data: { text: 'Sita ko 180 udhaar', noSpeechProbability: 0.2 } });
});

test('transcription rejects non-multipart uploads', async () => {
  const result = await transcribeAudio({ body: Buffer.from('audio'), contentType: 'audio/webm', apiKey: 'test-key' });
  assert.equal(result.status, 400);
});

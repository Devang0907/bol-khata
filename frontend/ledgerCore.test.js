import test from 'node:test';
import assert from 'node:assert/strict';
import { languageCopy, parseEntry } from './src/ledgerCore.js';

test('Hindi credit phrase keeps the customer name and parses Devanagari amount', () => {
  assert.deepEqual(parseEntry('सीता को १८० रुपये उधार'), {
    name: 'सीता', amount: 180, type: 'credit', transcript: 'सीता को १८० रुपये उधार',
  });
});

test('Hindi repayment phrase keeps the customer name and payment direction', () => {
  const result = parseEntry('सीता से १८० रुपये जमा');
  assert.equal(result.name, 'सीता');
  assert.equal(result.amount, 180);
  assert.equal(result.type, 'payment');
});

test('English phrases are parsed without Hindi name changes', () => {
  const result = parseEntry('Sita paid 180 rupees');
  assert.equal(result.name, 'Sita');
  assert.equal(result.type, 'payment');
  assert.equal(result.amount, 180);
});

test('parses compound English amounts instead of stopping at the first scale', () => {
  assert.equal(parseEntry('Ravi credit two hundred fifty rupees').amount, 250);
  assert.equal(parseEntry('Mina five thousand two hundred rupees').amount, 5200);
});

test('removes common spoken ledger words from the customer name', () => {
  const result = parseEntry('Ravi, add 250 rupees Udhar.');
  assert.equal(result.name, 'Ravi');
  assert.equal(result.amount, 250);
  assert.equal(result.type, 'credit');
});

test('keeps a heard amount reviewable when Whisper drops the customer name', () => {
  const result = parseEntry('add 250 rupees Udhaar');
  assert.equal(result.error, 'name');
  assert.equal(result.name, '');
  assert.equal(result.amount, 250);
});

test('keeps a heard customer reviewable when Whisper drops the amount', () => {
  const result = parseEntry('Ravi Udhaar');
  assert.equal(result.error, 'amount');
  assert.equal(result.name, 'Ravi');
  assert.equal(result.amount, '');
});

test('parses compound Hindi number words and keeps the customer name', () => {
  const result = parseEntry('रीना से पाँच सौ रुपये जमा');
  assert.equal(result.name, 'रीना');
  assert.equal(result.amount, 500);
  assert.equal(result.type, 'payment');
  assert.equal(parseEntry('मीना को पच्चीस रुपये उधार').amount, 25);
});

test('combines numeric digits with lakh and thousand scales', () => {
  assert.equal(parseEntry('Ravi ko 1 lakh 50 thousand udhaar').amount, 150000);
});

test('the spoken confirmation copy follows the selected language', () => {
  assert.match(languageCopy.hi.askCredit('सीता', 180), /सीता के खाते/);
  assert.match(languageCopy.en.askCredit('Sita', 180), /Add 180 rupees/);
});

test('spoken money uses one explicit currency word and never the rupee symbol', () => {
  for (const text of [
    languageCopy.en.askCredit('Rohan', 140), languageCopy.en.saved('Rohan', 140),
    languageCopy.hi.askCredit('रोहन', 140), languageCopy.hi.saved('रोहन', 140),
  ]) {
    assert.doesNotMatch(text, /₹/);
    assert.equal((text.match(/rupees|रुपये/gu) || []).length, 1);
  }
});

test('amount-first number plus name is a credit without ledger cue words', () => {
  assert.deepEqual(parseEntry('120 Devang'), {
    name: 'Devang', amount: 120, type: 'credit', transcript: '120 Devang',
  });
  assert.deepEqual(parseEntry('१२० देवांग'), {
    name: 'देवांग', amount: 120, type: 'credit', transcript: '१२० देवांग',
  });
  assert.equal(parseEntry('एक सौ बीस देवांग').amount, 120);
});

test('amount-first phrase needs an explicit cue to become a payment', () => {
  assert.equal(parseEntry('120 Devang').type, 'credit');
  assert.equal(parseEntry('120 Devang jama').type, 'payment');
});

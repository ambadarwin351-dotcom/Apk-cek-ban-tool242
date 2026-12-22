'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { CodeStore, normalizePhone } = require('../store');

function makeStore(start = 1_800_000_000_000) {
  let t = start;
  let n = 0;
  const store = new CodeStore({
    now: () => t,
    randomInt: (min, max) => {
      n += 1;
      return (123450 + n * 7) % (max - min) + min;   // codes déterministes
    },
  });
  return { store, advance: (ms) => { t += ms; }, set: (v) => { t = v; } };
}

test('normalizePhone accepte 8 à 15 chiffres, refuse le reste', () => {
  assert.equal(normalizePhone('+242 06 514 1056'), '242065141056');
  assert.equal(normalizePhone('00242065141056'), '242065141056');
  assert.equal(normalizePhone('1234567'), '');
  assert.equal(normalizePhone('abcdef'), '');
  assert.equal(normalizePhone('1234567890123456'), '');
});

test('code à 6 chiffres, valable 5 minutes', () => {
  const { store, advance } = makeStore();
  const r = store.request('242065141056');
  assert.equal(r.ok, true);
  assert.match(r.code, /^\d{6}$/);
  assert.equal(r.ttlSec, 300);

  const wrong = r.code === '000000' ? '111111' : '000000';
  const bad = store.verify('242065141056', wrong);
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'bad_code');
  assert.equal(bad.attemptsLeft, 2);

  advance(4 * 60 * 1000 + 59 * 1000);
  assert.deepEqual(store.verify('242065141056', r.code), { ok: true });
  // le code est consommé
  assert.equal(store.verify('242065141056', r.code).error, 'no_code');
});

test('code expiré après 5 minutes', () => {
  const { store, advance } = makeStore();
  const r = store.request('242065141056');
  advance(5 * 60 * 1000);
  assert.deepEqual(store.verify('242065141056', r.code), { ok: false, error: 'expired' });
});

test('3 essais maximum puis code annulé', () => {
  const { store } = makeStore();
  const r = store.request('242065141056');
  const wrong = r.code === '000000' ? '111111' : '000000';
  assert.equal(store.verify('242065141056', wrong).attemptsLeft, 2);
  assert.equal(store.verify('242065141056', wrong).attemptsLeft, 1);
  const third = store.verify('242065141056', wrong);
  assert.equal(third.ok, false);
  assert.equal(third.error, 'too_many_attempts');
  // même le bon code ne passe plus
  assert.equal(store.verify('242065141056', r.code).error, 'no_code');
});

test('1 demande par minute et par numéro', () => {
  const { store, advance } = makeStore();
  const r1 = store.request('242065141056');
  assert.equal(r1.ok, true);
  const r2 = store.request('242065141056');
  assert.equal(r2.ok, false);
  assert.equal(r2.error, 'rate_limited');
  assert.equal(r2.retryAfter, 60);

  // un AUTRE numéro n'est pas bloqué
  assert.equal(store.request('242069999999').ok, true);

  advance(30 * 1000);
  const r3 = store.request('242065141056');
  assert.equal(r3.error, 'rate_limited');
  assert.equal(r3.retryAfter, 30);

  advance(30 * 1000);
  const r4 = store.request('242065141056');
  assert.equal(r4.ok, true);
  assert.match(r4.code, /^\d{6}$/);
});

test('cancel permet de redemander immédiatement (échec d’envoi WhatsApp)', () => {
  const { store } = makeStore();
  const r1 = store.request('242065141056');
  store.cancel('242065141056');
  assert.equal(store.verify('242065141056', r1.code).error, 'no_code');
  const r2 = store.request('242065141056');
  assert.equal(r2.ok, true);
});

test('mauvais format de code refusé sans consommer d’essai', () => {
  const { store } = makeStore();
  const r = store.request('242065141056');
  assert.equal(store.verify('242065141056', '12ab').error, 'bad_code_format');
  assert.equal(store.verify('242065141056', '12345').error, 'bad_code_format');
  assert.deepEqual(store.verify('242065141056', r.code), { ok: true });
});

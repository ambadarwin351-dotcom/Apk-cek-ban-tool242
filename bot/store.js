'use strict';
/* store.js — codes de vérification dentsu_cek (stockés côté serveur, en mémoire).
 *
 * Règles :
 *   - code à 6 chiffres, valable 5 minutes ;
 *   - 3 essais maximum (au 3e mauvais code, le code est annulé) ;
 *   - 1 demande par minute et par numéro.
 *
 * Rien n'est écrit sur disque : un redémarrage du bot efface les codes en cours
 * (l'utilisateur n'a qu'à redemander un code).
 */
const crypto = require('node:crypto');

const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_MS = 60 * 1000;
const MAX_ATTEMPTS = 3;
const PHONE_RE = /^[1-9]\d{7,14}$/;   // 8 à 15 chiffres, format international sans « + »

function normalizePhone(raw) {
  let d = String(raw == null ? '' : raw).replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  return PHONE_RE.test(d) ? d : '';
}

function normalizeCode(raw) {
  return String(raw == null ? '' : raw).replace(/\D/g, '');
}

function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

class CodeStore {
  constructor(opts = {}) {
    this.now = opts.now || (() => Date.now());
    this.ttlMs = opts.ttlMs || CODE_TTL_MS;
    this.resendMs = opts.resendMs || RESEND_MS;
    this.maxAttempts = opts.maxAttempts || MAX_ATTEMPTS;
    this.randomInt = opts.randomInt || ((min, max) => crypto.randomInt(min, max));
    this.entries = new Map();   // phone -> { code, expiresAt, attempts, lastRequestAt }
  }

  /** Crée un nouveau code pour ce numéro (ou refuse : trop tôt / numéro invalide). */
  request(rawPhone) {
    const phone = normalizePhone(rawPhone);
    if (!phone) return { ok: false, error: 'bad_phone' };

    const now = this.now();
    const prev = this.entries.get(phone);
    if (prev && now - prev.lastRequestAt < this.resendMs) {
      return {
        ok: false,
        error: 'rate_limited',
        retryAfter: Math.max(1, Math.ceil((this.resendMs - (now - prev.lastRequestAt)) / 1000)),
      };
    }

    const code = String(this.randomInt(0, 1000000)).padStart(6, '0');
    this.entries.set(phone, {
      code,
      expiresAt: now + this.ttlMs,
      attempts: 0,
      lastRequestAt: now,
    });
    this.prune();
    return { ok: true, phone, code, expiresAt: now + this.ttlMs, ttlSec: Math.round(this.ttlMs / 1000) };
  }

  /** L'envoi WhatsApp a échoué : le code n'a jamais été reçu → on l'annule et on autorise un nouvel essai immédiat. */
  cancel(rawPhone) {
    const phone = normalizePhone(rawPhone);
    if (phone) this.entries.delete(phone);
  }

  /** Vérifie le code saisi. Renvoie { ok: true } ou { ok: false, error, attemptsLeft? }. */
  verify(rawPhone, rawCode) {
    const phone = normalizePhone(rawPhone);
    if (!phone) return { ok: false, error: 'bad_phone' };
    const code = normalizeCode(rawCode);
    if (!/^\d{6}$/.test(code)) return { ok: false, error: 'bad_code_format' };

    const now = this.now();
    const e = this.entries.get(phone);
    if (!e) return { ok: false, error: 'no_code' };
    if (e.expiresAt <= now) {
      this.entries.delete(phone);
      return { ok: false, error: 'expired' };
    }
    if (e.attempts >= this.maxAttempts) {
      this.entries.delete(phone);
      return { ok: false, error: 'too_many_attempts', attemptsLeft: 0 };
    }
    if (!safeEqual(code, e.code)) {
      e.attempts += 1;
      if (e.attempts >= this.maxAttempts) {
        this.entries.delete(phone);
        return { ok: false, error: 'too_many_attempts', attemptsLeft: 0 };
      }
      return { ok: false, error: 'bad_code', attemptsLeft: this.maxAttempts - e.attempts };
    }
    this.entries.delete(phone);
    return { ok: true };
  }

  /** Retire les entrées dont le code est expiré et hors délai de renvoi. */
  prune() {
    const now = this.now();
    for (const [phone, e] of this.entries) {
      if (e.expiresAt + this.resendMs <= now) this.entries.delete(phone);
    }
  }

  get size() {
    this.prune();
    return this.entries.size;
  }
}

module.exports = {
  CodeStore,
  normalizePhone,
  normalizeCode,
  CODE_TTL_MS,
  RESEND_MS,
  MAX_ATTEMPTS,
};

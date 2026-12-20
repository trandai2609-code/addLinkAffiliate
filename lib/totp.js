'use strict';
// Mã 6 số đổi mỗi 30 giây (TOTP, RFC 6238) cho xác thực 2 bước của quản trị.
// Dùng được với Google Authenticator, Microsoft Authenticator, Authy, 1Password… Không cần thư viện ngoài.
const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;   // giây
const DIGITS = 6;

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(s) {
  const clean = String(s).toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const i = ALPHABET.indexOf(ch);
    if (i < 0) throw new Error('Khóa TOTP không hợp lệ.');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function hotp(key, counter, digits = DIGITS) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** digits).padStart(digits, '0');
}

const counterAt = (now = Date.now()) => Math.floor(now / 1000 / STEP);
const generateSecret = () => base32Encode(crypto.randomBytes(20));
const codeAt = (secret, now = Date.now()) => hotp(base32Decode(secret), counterAt(now));

// Kiểm tra mã: chấp nhận lệch ±1 bước (đồng hồ điện thoại sai vài chục giây).
// Trả về bước (counter) khớp, hoặc -1. Mã đã dùng (bước <= lastCounter) bị từ chối để không dùng lại được.
function verify(secret, code, { window = 1, now = Date.now(), lastCounter = -1 } = {}) {
  code = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return -1;
  const key = base32Decode(secret);
  const c = counterAt(now);
  for (let d = -window; d <= window; d++) {
    const ctr = c + d;
    if (ctr <= lastCounter) continue;
    const a = Buffer.from(hotp(key, ctr)), b = Buffer.from(code);
    if (crypto.timingSafeEqual(a, b)) return ctr;
  }
  return -1;
}

// Chuỗi để app xác thực quét (qua mã QR)
const uri = ({ secret, label, issuer }) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(label)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`;

module.exports = { generateSecret, verify, uri, codeAt, hotp, base32Encode, base32Decode, counterAt };

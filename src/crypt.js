// -----------------------------------------------------------------------------
// Unix crypt(3) schemes needed by the GL.iNet login.
//
// The router answers the `challenge` call with a salt and the algorithm the
// firmware expects (1 = MD5-crypt, 5 = SHA-256-crypt, 6 = SHA-512-crypt): the
// password is hashed with crypt(3) before being mixed with the nonce. Node has
// no crypt(), and the integration has no dependency but the SDK, so the three
// schemes are written here (the tests compare them with `openssl passwd`).
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

const ITOA64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

const digest = (algorithm, ...parts) => {
  const hash = createHash(algorithm);
  for (const part of parts) hash.update(part);
  return hash.digest();
};

// `count` characters of the 6-bit alphabet, least significant bits first.
function to64(value, count) {
  let out = '';
  let rest = value;
  for (let i = 0; i < count; i += 1) {
    out += ITOA64[rest & 0x3f];
    rest >>>= 6;
  }
  return out;
}

const triple = (bytes, a, b, c, count = 4) =>
  to64((bytes[a] << 16) | (bytes[b] << 8) | bytes[c], count);

// `length` bytes made of `block` repeated as needed.
function repeatTo(block, length) {
  const out = Buffer.alloc(length);
  for (let i = 0; i < length; i += 1) out[i] = block[i % block.length];
  return out;
}

/** MD5-crypt: `$1$salt$hash`. */
export function md5Crypt(password, rawSalt) {
  const pw = Buffer.from(password);
  const salt = Buffer.from(rawSalt.slice(0, 8));
  const magic = Buffer.from('$1$');

  const alt = digest('md5', pw, salt, pw);
  const parts = [pw, magic, salt];
  for (let remaining = pw.length; remaining > 0; remaining -= 16) {
    parts.push(alt.subarray(0, Math.min(16, remaining)));
  }
  for (let bits = pw.length; bits > 0; bits >>= 1) {
    parts.push(bits & 1 ? Buffer.from([0]) : pw.subarray(0, 1));
  }
  let final = digest('md5', ...parts);

  for (let i = 0; i < 1000; i += 1) {
    const round = [i & 1 ? pw : final];
    if (i % 3) round.push(salt);
    if (i % 7) round.push(pw);
    round.push(i & 1 ? final : pw);
    final = digest('md5', ...round);
  }

  const encoded =
    triple(final, 0, 6, 12) +
    triple(final, 1, 7, 13) +
    triple(final, 2, 8, 14) +
    triple(final, 3, 9, 15) +
    triple(final, 4, 10, 5) +
    to64(final[11], 2);
  return `$1$${salt.toString()}$${encoded}`;
}

// Byte order of the final encoding of each SHA-crypt variant (Drepper's spec).
const SHA256_ORDER = [
  [0, 10, 20],
  [21, 1, 11],
  [12, 22, 2],
  [3, 13, 23],
  [24, 4, 14],
  [15, 25, 5],
  [6, 16, 26],
  [27, 7, 17],
  [18, 28, 8],
  [9, 19, 29],
];
const SHA512_ORDER = [
  [0, 21, 42],
  [22, 43, 1],
  [44, 2, 23],
  [3, 24, 45],
  [25, 46, 4],
  [47, 5, 26],
  [6, 27, 48],
  [28, 49, 7],
  [50, 8, 29],
  [9, 30, 51],
  [31, 52, 10],
  [53, 11, 32],
  [12, 33, 54],
  [34, 55, 13],
  [56, 14, 35],
  [15, 36, 57],
  [37, 58, 16],
  [59, 17, 38],
  [18, 39, 60],
  [40, 61, 19],
  [62, 20, 41],
];

function shaCrypt({ algorithm, id, order, tail }, password, rawSalt) {
  const pw = Buffer.from(password);
  const salt = Buffer.from(rawSalt.slice(0, 16));

  const alt = digest(algorithm, pw, salt, pw);
  const size = alt.length;
  const parts = [pw, salt];
  for (let remaining = pw.length; remaining > 0; remaining -= size) {
    parts.push(alt.subarray(0, Math.min(size, remaining)));
  }
  for (let bits = pw.length; bits > 0; bits >>= 1) {
    parts.push(bits & 1 ? alt : pw);
  }
  let final = digest(algorithm, ...parts);

  const dp = digest(algorithm, ...Array.from({ length: pw.length }, () => pw));
  const p = repeatTo(dp, pw.length);
  const ds = digest(algorithm, ...Array.from({ length: 16 + final[0] }, () => salt));
  const s = repeatTo(ds, salt.length);

  for (let i = 0; i < 5000; i += 1) {
    const round = [i & 1 ? p : final];
    if (i % 3) round.push(s);
    if (i % 7) round.push(p);
    round.push(i & 1 ? final : p);
    final = digest(algorithm, ...round);
  }

  const encoded = order.map(([a, b, c]) => triple(final, a, b, c)).join('') + tail(final);
  return `$${id}$${salt.toString()}$${encoded}`;
}

const SHA256 = {
  algorithm: 'sha256',
  id: 5,
  order: SHA256_ORDER,
  tail: (f) => to64((f[31] << 8) | f[30], 3),
};
const SHA512 = { algorithm: 'sha512', id: 6, order: SHA512_ORDER, tail: (f) => to64(f[63], 2) };

export const sha256Crypt = (password, salt) => shaCrypt(SHA256, password, salt);
export const sha512Crypt = (password, salt) => shaCrypt(SHA512, password, salt);

/**
 * crypt(3) of the scheme the router announced.
 * @param {number} alg 1 (MD5), 5 (SHA-256) or 6 (SHA-512)
 */
export function cryptPassword(alg, password, salt) {
  switch (Number(alg)) {
    case 1:
      return md5Crypt(password, salt);
    case 5:
      return sha256Crypt(password, salt);
    case 6:
      return sha512Crypt(password, salt);
    default:
      throw new Error(`Unsupported password algorithm: ${alg}`);
  }
}

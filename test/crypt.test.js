import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cryptPassword } from '../src/crypt.js';

// Fixed vectors (`openssl passwd -<alg> -salt abcdefgh secret-password`), so the
// schemes stay checked on a machine without openssl.
const VECTORS = [
  [1, '$1$abcdefgh$G1rWkzQZaNXFbmsyUqQjb0'],
  [5, '$5$abcdefgh$zztCOTdC1Mfwg8HwcL33XdiRad6JCjiaMUQWjhFbrA9'],
  [
    6,
    '$6$abcdefgh$sEQ3fYBbP6Gae7RPKFdfyCNlCgTrlr4RxXAbDDEnSnU8ATd0ey9RoWwzylNa4EDOK74B/quhMLpYV4f1r5It40',
  ],
];

test('crypt schemes match openssl passwd', (t) => {
  let hasOpenssl = true;
  try {
    execFileSync('openssl', ['version']);
  } catch {
    hasOpenssl = false;
  }
  if (!hasOpenssl) {
    t.skip('openssl is not installed');
    return;
  }
  for (const alg of [1, 5, 6]) {
    for (const password of ['a', 'secret-password', 'a-much-longer-password-than-sixteen-chars']) {
      const expected = execFileSync(
        'openssl',
        ['passwd', `-${alg}`, '-salt', 'abcdefgh', password],
        { encoding: 'utf8' },
      ).trim();
      assert.equal(cryptPassword(alg, password, 'abcdefgh'), expected, `alg ${alg}`);
    }
  }
});

test('an unknown algorithm is refused', () => {
  assert.throws(() => cryptPassword(2, 'x', 'salt'), /Unsupported/);
});

test('the fixed vectors hold', () => {
  for (const [alg, expected] of VECTORS) {
    assert.equal(cryptPassword(alg, 'secret-password', 'abcdefgh'), expected);
  }
});

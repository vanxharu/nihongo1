import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { cleanRelease, validActionsToken, OIDC_AUDIENCE, PART_BYTES } from '../src/server/appRelease';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const keys = [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }];
const now = Date.now();
const good = {
  iss: 'https://token.actions.githubusercontent.com', aud: OIDC_AUDIENCE, repository: 'vanxharu/nihongo1', ref: 'refs/heads/main',
  workflow_ref: 'vanxharu/nihongo1/.github/workflows/android-native.yml@refs/heads/main', exp: now / 1000 + 300, nbf: now / 1000 - 10,
};
const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
const token = (claims: object, head: object = { alg: 'RS256', kid: 'k1' }) => {
  const data = `${b64(head)}.${b64(claims)}`;
  return `${data}.${sign('RSA-SHA256', Buffer.from(data), privateKey).toString('base64url')}`;
};

test('phát hành app: chỉ nhận token của workflow Android trên main', () => {
  assert.equal(validActionsToken(token(good), keys, now), true);
  for (const bad of [{ iss: 'https://evil.example' }, { aud: 'khac' }, { repository: 'ai-do/nihongo1' }, { ref: 'refs/pull/9/merge' },
    { workflow_ref: 'vanxharu/nihongo1/.github/workflows/ci.yml@refs/heads/main' }, { exp: now / 1000 - 1 }, { exp: undefined }])
    assert.equal(validActionsToken(token({ ...good, ...bad }), keys, now), false, JSON.stringify(bad));
  assert.equal(validActionsToken(token(good, { alg: 'none', kid: 'k1' }), keys, now), false);
  assert.equal(validActionsToken(token(good, { alg: 'RS256', kid: 'k2' }), keys, now), false);
  const [h, , s] = token(good).split('.');
  assert.equal(validActionsToken(`${h}.${b64({ ...good, exp: good.exp + 9999 })}.${s}`, keys, now), false);
  assert.equal(validActionsToken('', keys, now), false);
});

test('phát hành app: thông tin phiên bản phải khớp nhau', () => {
  const r = { versionCode: 26122303, versionName: '26.12.23.03', size: PART_BYTES * 5 + 1, sha256: 'a'.repeat(64), count: 6 };
  assert.deepEqual(cleanRelease({ ...r, thua: 1 }), r);
  for (const bad of [{ versionCode: 26122304 }, { versionName: '26.12.23' }, { count: 5 }, { size: 0 }, { sha256: 'x' }])
    assert.equal(cleanRelease({ ...r, ...bad }), null, JSON.stringify(bad));
  assert.equal(cleanRelease(null), null);
});

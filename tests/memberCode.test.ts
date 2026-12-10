import test from 'node:test';
import assert from 'node:assert/strict';
import { newMemberCode } from '../src/db/users';

test('member code is 12 random digits without a leading zero', () => {
  const codes = new Set(Array.from({ length: 2000 }, newMemberCode));
  for (const c of codes) assert.match(c, /^[1-9]\d{11}$/);
  assert.ok(codes.size > 1990);
});

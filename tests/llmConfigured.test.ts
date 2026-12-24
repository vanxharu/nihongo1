import test from 'node:test';
import assert from 'node:assert/strict';
import { hasLlm, userLlmMiddleware } from '../src/server/llm';

test('AI được coi là đã cấu hình khi có bất kỳ key nào, không chỉ Gemini', () => {
  const names = ['GROQ_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY'];
  const saved = names.map(n => process.env[n]);
  try {
    names.forEach(n => delete process.env[n]);
    assert.equal(hasLlm(), false);
    userLlmMiddleware({ headers: { 'x-llm-key': 'gsk_test' } }, {}, () => assert.equal(hasLlm(), true));
    process.env.GROQ_API_KEY = 'x';
    assert.equal(hasLlm(), true);
  } finally { names.forEach((n, i) => { if (saved[i] === undefined) delete process.env[n]; else process.env[n] = saved[i]; }); }
});

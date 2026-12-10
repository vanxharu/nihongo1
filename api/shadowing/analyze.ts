import { shadowingAnalyze } from '../../src/server/shadowing.js';
import { withUserLlm } from '../../src/server/llm.js';
import { limited } from '../../src/server/rateLimit.js';
import { vipOnly } from '../../src/server/vipGate.js';
// Standalone function (skips the Express gates): Shadowing is VIP-only and calls Gemini, so check both here.
export default limited(30, 'analyze', vipOnly('Shadowing', withUserLlm(shadowingAnalyze)));

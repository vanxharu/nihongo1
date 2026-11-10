import { shadowingAnalyze } from '../../src/server/shadowing.js';
import { withUserLlm } from '../../src/server/llm.js';
import { limited } from '../../src/server/rateLimit.js';
// Single-sentence analysis calls Gemini without sign-in, so it needs its own limit outside the Express app.
export default limited(30, 'analyze', withUserLlm(shadowingAnalyze));

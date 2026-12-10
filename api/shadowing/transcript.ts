import { shadowingTranscript } from '../../src/server/shadowing.js';
import { limited } from '../../src/server/rateLimit.js';
import { vipOnly } from '../../src/server/vipGate.js';
// Caption provider calls cost quota; Shadowing is VIP-only.
export default limited(30, 'transcript', vipOnly('Shadowing', shadowingTranscript));

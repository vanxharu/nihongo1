import { shadowingPrepare } from '../../src/server/shadowingPrepare.js';
import { withUserLlm } from '../../src/server/llm.js';
import { vipOnly } from '../../src/server/vipGate.js';
export default vipOnly('Shadowing', withUserLlm(shadowingPrepare));

/**
 * export-parity-vectors.js
 *
 * Writes the same expected verdicts twice:
 *   firmware/test/parity_vectors.h          for the native C++ test
 *   web-dashboard/src/utils/parityVectors.json  for the Vitest test
 *
 * Both files come from one computation over models/rf-model.json, so the two
 * implementations can only pass by producing the model's answer. A stale copy
 * is caught by scripts/check-model-sync.js.
 */

const fs = require('fs');
const {
  PARITY_HEADER_PATH,
  PARITY_JSON_PATH,
  loadModel,
  buildVectors,
  renderParityHeader,
  renderParityJson,
} = require('./lib/rf-model');

const model = loadModel();
const cases = buildVectors(model);

fs.writeFileSync(PARITY_HEADER_PATH, renderParityHeader(cases));
fs.writeFileSync(PARITY_JSON_PATH, renderParityJson(cases));

console.log(`Generated: ${PARITY_HEADER_PATH}`);
console.log(`Generated: ${PARITY_JSON_PATH}`);
console.log(`  Cases: ${cases.length}`);

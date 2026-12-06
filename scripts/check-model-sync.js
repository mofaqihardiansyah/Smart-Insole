/**
 * check-model-sync.js
 *
 * Fails when the firmware header, the web copy of the model, or the parity
 * vectors no longer match models/rf-model.json.
 *
 * This is the gate that makes "the device, the web app, and the model agree" a
 * check rather than a hope. Run it after touching the model, the exporter, or
 * either inference implementation:
 *
 *   node scripts/check-model-sync.js
 */

const fs = require('fs');
const {
  WEB_MODEL_PATH,
  HEADER_PATH,
  PARITY_HEADER_PATH,
  PARITY_JSON_PATH,
  loadModel,
  flattenModel,
  treeOffsets,
  buildVectors,
  renderParityHeader,
  renderParityJson,
} = require('./lib/rf-model');

const failures = [];

const fail = (message) => failures.push(message);

const model = loadModel();
const trees = flattenModel(model);
const expectedNodes = trees.flat();
const expectedOffsets = treeOffsets(trees);

// ── 1. The web copy must be byte-identical ───────────────────
const source = fs.readFileSync(require('./lib/rf-model').MODEL_PATH);
const webCopy = fs.readFileSync(WEB_MODEL_PATH);
if (!source.equals(webCopy)) {
  fail(
    `${WEB_MODEL_PATH} differs from models/rf-model.json; ` +
      'copy the model instead of editing either copy'
  );
}

// ── 2. Header metadata ──────────────────────────────────────
const header = fs.readFileSync(HEADER_PATH, 'utf8');
const defineValue = (name) => {
  const match = header.match(new RegExp(`^#define\\s+${name}\\s+(\\S+)`, 'm'));
  return match ? match[1] : null;
};

const meta = [
  ['RF_NUM_TREES', model.trees.length],
  ['RF_TOTAL_NODES', expectedNodes.length],
  ['WARNING_PEAK_KPA', model.rule.warningKpa],
];

for (const [name, expected] of meta) {
  const actual = defineValue(name);
  if (actual === null) {
    fail(`${name} is missing from ${HEADER_PATH}`);
  } else if (Number(actual) !== Number(expected)) {
    fail(`${name}: header has ${actual}, model has ${expected}`);
  }
}

// ── 3. Tree offsets ─────────────────────────────────────────
const offsetsMatch = header.match(
  /static const uint16_t RF_TREE_OFFSETS\[\d+\] = \{([^}]*)\}/
);
if (!offsetsMatch) {
  fail('RF_TREE_OFFSETS is missing from the header');
} else {
  const actual = offsetsMatch[1]
    .split(',')
    .map((value) => Number(value.trim()))
    .filter((value) => !Number.isNaN(value));
  if (
    actual.length !== expectedOffsets.length ||
    actual.some((value, index) => value !== expectedOffsets[index])
  ) {
    fail(
      `RF_TREE_OFFSETS: header has [${actual.join(', ')}], ` +
        `model has [${expectedOffsets.join(', ')}]`
    );
  }
}

// ── 4. Every node ───────────────────────────────────────────
const nodePattern =
  /\{\s*\.isLeaf=(-?\d+),\s*\.feature=(-?\d+),\s*\.threshold=([^,]+),\s*\.leftIdx=(\d+),\s*\.rightIdx=(\d+),\s*\.safeCount=(\d+),\s*\.warningCount=(\d+)\s*\}/g;

const headerNodes = [];
for (const match of header.matchAll(nodePattern)) {
  headerNodes.push({
    isLeaf: Number(match[1]),
    feature: Number(match[2]),
    threshold: Number(match[3]),
    leftIdx: Number(match[4]),
    rightIdx: Number(match[5]),
    safeCount: Number(match[6]),
    warningCount: Number(match[7]),
  });
}

if (headerNodes.length !== expectedNodes.length) {
  fail(
    `header has ${headerNodes.length} nodes, model flattens to ${expectedNodes.length}`
  );
} else {
  const fields = [
    'isLeaf',
    'feature',
    'threshold',
    'leftIdx',
    'rightIdx',
    'safeCount',
    'warningCount',
  ];
  for (let i = 0; i < expectedNodes.length; i++) {
    for (const field of fields) {
      if (headerNodes[i][field] !== expectedNodes[i][field]) {
        fail(
          `node ${i} ${field}: header has ${headerNodes[i][field]}, ` +
            `model has ${expectedNodes[i][field]}`
        );
      }
    }
  }
}

// ── 5. Every child index must stay inside its own tree ─────
// A tree-local index written into a flat array is a silently wrong forest:
// each tree after the first walks into tree 0. The gate states the invariant
// directly, so it still holds if the exporter is ever rewritten.
{
  const offsets = expectedOffsets;
  trees.forEach((tree, index) => {
    const start = offsets[index];
    const end = start + tree.length;
    for (let i = 0; i < tree.length; i++) {
      const node = tree[i];
      if (node.isLeaf) continue;
      for (const [name, child] of [
        ['leftIdx', node.leftIdx],
        ['rightIdx', node.rightIdx],
      ]) {
        if (child < start || child >= end) {
          fail(
            `tree ${index} node ${i} ${name}=${child} points outside ` +
              `[${start}, ${end})`
          );
        }
      }
    }
  });
}

// ── 6. Parity vectors must be current ───────────────────────
const cases = buildVectors(model);
const expectedHeader = renderParityHeader(cases);
const expectedJson = renderParityJson(cases);

if (!fs.existsSync(PARITY_HEADER_PATH)) {
  fail(`${PARITY_HEADER_PATH} is missing; run scripts/export-parity-vectors.js`);
} else if (fs.readFileSync(PARITY_HEADER_PATH, 'utf8') !== expectedHeader) {
  fail(`${PARITY_HEADER_PATH} is stale; run scripts/export-parity-vectors.js`);
}

if (!fs.existsSync(PARITY_JSON_PATH)) {
  fail(`${PARITY_JSON_PATH} is missing; run scripts/export-parity-vectors.js`);
} else if (fs.readFileSync(PARITY_JSON_PATH, 'utf8') !== expectedJson) {
  fail(`${PARITY_JSON_PATH} is stale; run scripts/export-parity-vectors.js`);
}

// ── Report ──────────────────────────────────────────────────
if (failures.length > 0) {
  console.error(`Model drift detected (${failures.length}):`);
  for (const message of failures) console.error(`  - ${message}`);
  process.exit(1);
}

console.log(
  `Model in sync: ${model.trees.length} trees, ${expectedNodes.length} nodes, ` +
    `${cases.length} parity cases, warning at ${model.rule.warningKpa} kPa.`
);

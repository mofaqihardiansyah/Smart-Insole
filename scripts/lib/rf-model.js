/**
 * rf-model.js — one reader and one flattening of models/rf-model.json.
 *
 * The exporter, the parity-vector generator, and the drift check all need the
 * same tree order and the same inference. Keeping that in one module is what
 * makes "the header matches the model" a fact rather than three scripts that
 * happen to agree today.
 *
 * Inference here mirrors web-dashboard/src/utils/randomForestRisk.ts in double
 * precision, because the vectors it produces are the expected values for both
 * the web test and the native C++ test.
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const MODEL_PATH = path.join(ROOT, 'models', 'rf-model.json');
const WEB_MODEL_PATH = path.join(ROOT, 'web-dashboard', 'src', 'utils', 'rf-model.json');
const HEADER_PATH = path.join(ROOT, 'firmware', 'include', 'rf-model-data.h');
const PARITY_HEADER_PATH = path.join(ROOT, 'firmware', 'test', 'parity_vectors.h');
const PARITY_JSON_PATH = path.join(ROOT, 'web-dashboard', 'src', 'utils', 'parityVectors.json');

/** Score bands. Same numbers as SCORE_BANDS in randomForestRisk.ts. */
const SCORE_BANDS = Object.freeze({ safeMax: 47, warningMax: 74 });

function loadModel() {
  return JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8'));
}

/**
 * Flatten one JSON tree into the node array the firmware walks (BFS-ish:
 * parent first, then left subtree, then right subtree).
 */
function flattenTree(tree) {
  const nodes = [];

  function serialize(node) {
    const idx = nodes.length;

    if (node.leaf) {
      nodes.push({
        isLeaf: 1,
        feature: -1,
        threshold: 0.0,
        leftIdx: 0,
        rightIdx: 0,
        safeCount: node.counts.safe || 0,
        warningCount: node.counts.warning || 0,
      });
      return idx;
    }

    nodes.push(null);
    const leftIdx = serialize(node.left);
    const rightIdx = serialize(node.right);

    nodes[idx] = {
      isLeaf: 0,
      feature: node.feature === 'peak' ? 0 : 1,
      threshold: node.threshold,
      leftIdx,
      rightIdx,
      safeCount: 0,
      warningCount: 0,
    };
    return idx;
  }

  serialize(tree);
  return nodes;
}

function flattenModel(model) {
  const trees = model.trees.map(flattenTree);
  const offsets = treeOffsets(trees);

  // Child indices are local to a tree while flattening. The firmware walks one
  // flat array, so rebase them onto that array here; a local index written into
  // the header would send every tree after the first into tree 0's nodes.
  trees.forEach((tree, index) => {
    const base = offsets[index];
    if (base === 0) return;
    for (const node of tree) {
      if (node.isLeaf) continue;
      node.leftIdx += base;
      node.rightIdx += base;
    }
  });

  return trees;
}

/** Starting index of each tree's block in the flat node array. */
function treeOffsets(trees) {
  const offsets = [];
  let total = 0;
  for (const tree of trees) {
    offsets.push(total);
    total += tree.length;
  }
  return offsets;
}

function predictTree(tree, sample) {
  if (tree.leaf) return tree.counts;
  return sample[tree.feature] <= tree.threshold
    ? predictTree(tree.left, sample)
    : predictTree(tree.right, sample);
}

function vote(model, sample) {
  const totals = { safe: 0, warning: 0 };
  for (const tree of model.trees) {
    const counts = predictTree(tree, sample);
    totals.safe += counts.safe || 0;
    totals.warning += counts.warning || 0;
  }
  return totals;
}

function scoreFromVotes(totals, level) {
  const total = totals.safe + totals.warning;
  const proportion = total > 0 ? totals[level] / total : 0;

  if (level === 'warning') {
    return Math.min(
      SCORE_BANDS.warningMax,
      Math.max(SCORE_BANDS.safeMax + 1, Math.round(48 + proportion * 27))
    );
  }
  return Math.min(SCORE_BANDS.safeMax, Math.max(0, Math.round(proportion * 48)));
}

/**
 * One verdict for a peak pressure (kPa) and a duration (seconds).
 * Duration is converted to 10 Hz samples, the unit the trees were trained on.
 */
function infer(model, peakKpa, sustainedSeconds) {
  const totals = vote(model, {
    peak: peakKpa,
    sustained: Math.round(sustainedSeconds * 10),
  });
  const level = peakKpa >= model.rule.warningKpa ? 'warning' : 'safe';
  return {
    level,
    score: scoreFromVotes(totals, level),
    safeVotes: totals.safe,
    warningVotes: totals.warning,
  };
}

/** Every split threshold for one feature, so the grid can avoid exact ties. */
function thresholdsFor(model, feature) {
  const found = new Set();
  const walk = (node) => {
    if (node.leaf) return;
    if (node.feature === feature) found.add(node.threshold);
    walk(node.left);
    walk(node.right);
  };
  model.trees.forEach(walk);
  return [...found];
}

/**
 * The fixed input grid both clients are tested against.
 *
 * A value within 1e-6 of a split is skipped: float32 on the ESP32 and double in
 * JS can disagree exactly at the boundary, and a gate that fails on rounding
 * noise teaches nothing.
 */
function buildVectors(model) {
  const peakThresholds = thresholdsFor(model, 'peak');
  const ambiguous = (value, limits) =>
    limits.some((limit) => Math.abs(value - limit) <= 1e-6);

  const cases = [];
  for (let i = 0; i <= 160; i++) {
    const peak = i * 0.5;
    if (ambiguous(peak, peakThresholds)) continue;
    for (const sustained of [0, 1, 2, 5, 10, 30]) {
      cases.push({ peak, sustained, ...infer(model, peak, sustained) });
    }
  }
  return cases;
}

function renderParityHeader(cases) {
  const lines = [];
  lines.push('/**');
  lines.push(' * parity_vectors.h — Auto-generated expected verdicts.');
  lines.push(' *');
  lines.push(' * Source: models/rf-model.json, produced by');
  lines.push(' * scripts/export-parity-vectors.js. The web test reads the same cases');
  lines.push(' * from src/utils/parityVectors.json, so an inference that drifts on');
  lines.push(' * either side fails here.');
  lines.push(' *');
  lines.push(' * DO NOT EDIT — regenerate with: node scripts/export-parity-vectors.js');
  lines.push(' */');
  lines.push('');
  lines.push('#ifndef PARITY_VECTORS_H');
  lines.push('#define PARITY_VECTORS_H');
  lines.push('');
  lines.push('struct ParityCase {');
  lines.push('  float peak;');
  lines.push('  float sustainedSeconds;');
  lines.push('  int level;  // 0=safe, 1=warning');
  lines.push('  int score;');
  lines.push('  int safeVotes;');
  lines.push('  int warningVotes;');
  lines.push('};');
  lines.push('');
  lines.push(`static const ParityCase PARITY_CASES[${cases.length}] = {`);
  for (const c of cases) {
    lines.push(
      `  { ${c.peak.toFixed(1)}f, ${c.sustained.toFixed(1)}f, ${
        c.level === 'warning' ? 1 : 0
      }, ${c.score}, ${c.safeVotes}, ${c.warningVotes} },`
    );
  }
  lines.push('};');
  lines.push('');
  lines.push(`static const int PARITY_CASE_COUNT = ${cases.length};`);
  lines.push('');
  lines.push('#endif // PARITY_VECTORS_H');
  lines.push('');
  return lines.join('\n');
}

function renderParityJson(cases) {
  return `${JSON.stringify(
    {
      generatedFrom: 'models/rf-model.json',
      generatedBy: 'scripts/export-parity-vectors.js',
      cases,
    },
    null,
    2
  )}\n`;
}

module.exports = {
  ROOT,
  MODEL_PATH,
  WEB_MODEL_PATH,
  HEADER_PATH,
  PARITY_HEADER_PATH,
  PARITY_JSON_PATH,
  SCORE_BANDS,
  loadModel,
  flattenTree,
  flattenModel,
  treeOffsets,
  infer,
  thresholdsFor,
  buildVectors,
  renderParityHeader,
  renderParityJson,
};

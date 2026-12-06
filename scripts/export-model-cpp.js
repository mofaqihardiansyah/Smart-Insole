/**
 * export-model-cpp.js
 *
 * Converts models/rf-model.json → firmware/include/rf-model-data.h
 *
 * Output format: flat array of nodes. Each tree is serialized as:
 *   [root_node, left_child, right_child, ...]
 *
 * Node struct:
 *   Internal: { isLeaf=0, feature, threshold, leftIdx, rightIdx }
 *   Leaf:     { isLeaf=1, feature=-1, threshold=0, safeCount, warningCount }
 */

const fs = require('fs');
const { HEADER_PATH, loadModel, flattenModel, treeOffsets: offsetsOf } = require('./lib/rf-model');

const outPath = HEADER_PATH;

const model = loadModel();

// Flatten all trees. The order is the contract the firmware walks, so it lives
// in scripts/lib/rf-model.js and nothing here re-implements it.
const allTrees = flattenModel(model);
const treeOffsets = offsetsOf(allTrees);
const totalNodes = treeOffsets[treeOffsets.length - 1] + allTrees[allTrees.length - 1].length;

// Generate header file.
const lines = [];
lines.push('/**');
lines.push(' * rf-model-data.h — Auto-generated RF model data.');
lines.push(' *');
lines.push(` * Generated from: models/rf-model.json (v${model.version})`);
lines.push(` * Trees: ${model.trees.length}, Total nodes: ${totalNodes}`);
lines.push(' * DO NOT EDIT — regenerate with: node scripts/export-model-cpp.js');
lines.push(' */');
lines.push('');
lines.push('#ifndef RF_MODEL_DATA_H');
lines.push('#define RF_MODEL_DATA_H');
lines.push('');
lines.push('#include <stdint.h>');
lines.push('');
lines.push('// Feature indices');
lines.push('#define FEATURE_PEAK     0');
lines.push('#define FEATURE_SUSTAINED 1');
lines.push('');
lines.push('// Batas Aman/Waspada. Satu angka, diekspor dari models/rf-model.json');
lines.push('// supaya firmware tidak bisa menyimpang dari model dan web.');
lines.push(`#define WARNING_PEAK_KPA    ${model.rule.warningKpa}`);
lines.push('');
lines.push('// Model metadata');
lines.push(`#define RF_NUM_TREES    ${model.trees.length}`);
lines.push(`#define RF_TOTAL_NODES  ${totalNodes}`);
lines.push('');
lines.push('// Tree node: internal or leaf');
lines.push('typedef struct {');
lines.push('  uint8_t  isLeaf;       // 1=leaf, 0=internal');
lines.push('  int8_t   feature;      // 0=peak, 1=sustained, -1=N/A (leaf)');
lines.push('  float    threshold;    // split threshold');
lines.push('  uint16_t leftIdx;      // index into RF_NODES (internal only)');
lines.push('  uint16_t rightIdx;     // index into RF_NODES (internal only)');
// Votes are raw leaf counts. SMOTE balances the training set to ~77k per
// class, which overflows a uint16_t leaf; the count is exact and small enough
// that 32 bits costs nothing at 20 stumps.
lines.push('  uint32_t safeCount;    // vote count (leaf only)');
lines.push('  uint32_t warningCount; // vote count (leaf only)');
lines.push('} RfNode;');
lines.push('');
lines.push('// Tree offsets into the flat node array');
lines.push(`static const uint16_t RF_TREE_OFFSETS[${allTrees.length}] = {`);
lines.push('  ' + treeOffsets.join(', '));
lines.push('};');
lines.push('');

// Generate node array.
lines.push(`static const RfNode RF_NODES[${totalNodes}] = {`);
for (let t = 0; t < allTrees.length; t++) {
  const tree = allTrees[t];
  lines.push(`  // Tree ${t} (offset ${treeOffsets[t]})`);
  for (let i = 0; i < tree.length; i++) {
    const n = tree[i];
    const parts = [
      `.isLeaf=${n.isLeaf}`,
      `.feature=${n.feature}`,
      `.threshold=${n.threshold}`,
      `.leftIdx=${n.leftIdx}`,
      `.rightIdx=${n.rightIdx}`,
      `.safeCount=${n.safeCount}`,
      `.warningCount=${n.warningCount}`,
    ];
    lines.push(`  { ${parts.join(', ')} },${i === tree.length - 1 ? '' : ''}`);
  }
}
lines.push('};');
lines.push('');
lines.push('#endif // RF_MODEL_DATA_H');
lines.push('');

fs.writeFileSync(outPath, lines.join('\n'));
console.log(`Generated: ${outPath}`);
console.log(`  Trees: ${allTrees.length}`);
console.log(`  Total nodes: ${totalNodes}`);
console.log(`  File size: ${fs.statSync(outPath).size} bytes`);

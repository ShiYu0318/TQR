const TRI = require('../src/js/tri_core.js');
const ref = require('./fixtures/js_ref.json');
TRI.setTables(require('../src/js/qr_tables.json'));
let bad = 0;
for (const [v, R] of Object.entries(ref.struct)) {
  const S = TRI.structure(+v, 'H');
  const cmp = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const ok = cmp(Array.from(S.func), R.func) && cmp(Array.from(S.cw), R.cw) && cmp(Array.from(S.blk), R.blk) && cmp(Array.from(S.cap), R.cap) && cmp(Array.from(S.fclass), R.fclass);
  if (!ok) bad++;
  console.log(`v${v}: structure ${ok ? 'matches Python' : 'MISMATCH'}`);
}
// every error-correction level: codeword placement, block assignment and correctable errors per block
// (fixture from tests/make_level_ref.py)
const levels = require('./fixtures/js_ref_levels.json');
let levelBad = 0;
for (const [key, R] of Object.entries(levels)) {
  const S = TRI.structure(+key.slice(0, -1), key.slice(-1));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  if (!(same(Array.from(S.cw), R.cw) && same(Array.from(S.blk), R.blk) && same(Array.from(S.cap), R.cap))) { levelBad++; console.log(`${key}: MISMATCH`); }
}
console.log(`levels L/M/Q/H: ${Object.keys(levels).length - levelBad}/${Object.keys(levels).length} structures match Python`);
bad += levelBad;

// centre-logo overlay: same codewords broken and same block budgets as Python; every view still certified
// (fixture from tests/make_overlay_ref.py)
const ov = require('./fixtures/js_ref_overlay.json');
const U8 = a => Uint8Array.from(a);
const ovRes = TRI.generate({qr: ov.qr.map(U8), version: ov.version, level: 'H', mode: '3qr', method: 'bridge+strut', budget: ov.budget,
                            overlays: ov.qr.map(() => ({region: U8(ov.region), pixels: U8(ov.pixels)}))});
const sameArr = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const ovOk = ovRes.evals.every((e, i) => e.ok && sameArr(e.logoBlocks, ov.logo_blocks[i]) && sameArr(Array.from(e.budget), ov.block_budget[i]));
console.log(`centre logo: logo breaks ${JSON.stringify(ovRes.evals.map(e => e.logoBlocks))}, budgets ${JSON.stringify(ovRes.evals.map(e => Array.from(e.budget)))}, ` +
            `cert=[${ovRes.evals.map(e => e.ok)}] ${ovOk ? 'matches Python' : 'MISMATCH'}`);
if (!ovOk) bad++;
const qr = ref.demo.qr.map(a => Uint8Array.from(a));
for (const [mode, method, relaxed] of [['3qr','dust',false],['3qr','strut',false],['3qr','bridge',false],['3qr','bridge+strut',false],['3qr','bridge',true],['3qr','free',false]]) {
  const r = TRI.generate({qr, version: ref.demo.version, level: 'H', mode, method, relaxed, budget: 0.5});
  console.log(mode, method + (relaxed ? '(relaxed)' : ''), `cubes=${r.cubes} struts=${r.struts} pieces=${r.pieces} main=${r.mainShare.toFixed(2)} cert=[${r.evals.map(e => e.ok)}] blocks=${JSON.stringify(r.evals.map(e => e.blockErrors))} func=${r.evals.map(e=>e.funcErrors)} ${r.ms}ms`);
}
// the exact sculptures Python makes from the same matrices, cube for cube and strut for strut
// (fixture from tests/make_solver_ref.py)
for (const R of require('./fixtures/js_ref_solver.json')) {
  const r = TRI.generate({qr: R.qr.map(s => Uint8Array.from(s, Number)), version: R.version, level: 'H', mode: R.mode, method: R.method, budget: 0.5});
  const cubes = []; r.V.forEach((x, i) => { if (x) cubes.push(i); });
  const ok = sameArr(cubes, R.cubes) && sameArr(r.E.flat(), R.struts.flat()) && r.printedPieces === R.printed_pieces &&
    r.strutViews.every((s, i) => s ? s.findersClean && sameArr([s.finderCrossings, s.separatorCrossings], R.crossings[i]) : R.crossings[i] === null);
  console.log(`${R.mode} ${R.method} v${R.version}: ${r.cubes} cubes, ${r.struts} struts, ${r.printedPieces} printed piece(s) ${ok ? 'matches Python' : 'MISMATCH'}`);
  if (!ok) bad++;
}
process.exit(bad ? 1 : 0);

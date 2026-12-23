/* Tri-view silhouette QR solver (browser / worker / node). Mirrors tri.py + qrstruct.py.
   Images are flat arrays indexed i*n+j with (i,j) = (x,y) top, (x,z) front, (y,z) side.
   Cells are indexed x*n*n + y*n + z. */
var TRI = (function () {
  "use strict";
  var TABLES = null;                       // {rs: {"3H": [[total,data],...]}, align: {"3": [6,22]}}
  var INF = 1e9, FAR = 0x7fffffff;

  function setTables(t) { TABLES = t; }

  // ------------------------------------------------------------ QR structure + certificate
  function functionClasses(version) {
    var n = 17 + 4 * version, L = new Int8Array(n * n), r, c;
    function fill(r0, r1, c0, c1, val) {
      for (r = Math.max(r0, 0); r < Math.min(r1, n); r++) for (c = Math.max(c0, 0); c < Math.min(c1, n); c++) L[r * n + c] = val;
    }
    [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (p) {
      fill(p[0] - 1, p[0] + 8, p[1] - 1, p[1] + 8, 2);
      fill(p[0], p[0] + 7, p[1], p[1] + 7, 1);
    });
    for (c = 8; c < n - 8; c++) { L[6 * n + c] = 3; L[c * n + 6] = 3; }
    var pos = TABLES.align[String(version)] || [];
    pos.forEach(function (ar) {
      pos.forEach(function (ac) {
        if ((ar < 9 && ac < 9) || (ar < 9 && ac > n - 10) || (ar > n - 10 && ac < 9)) return;
        fill(ar - 2, ar + 3, ac - 2, ac + 3, 4);
      });
    });
    function fmt(rr, cc) { if (L[rr * n + cc] !== 1) L[rr * n + cc] = 5; }
    for (c = 0; c < 9; c++) { fmt(8, c); fmt(c, 8); }
    for (c = n - 8; c < n; c++) { fmt(8, c); fmt(c, 8); }
    if (version >= 7) { for (r = 0; r < 6; r++) for (c = n - 11; c < n - 8; c++) { fmt(r, c); fmt(c, r); } }
    L[(n - 8) * n + 8] = 6;
    return L;
  }

  var P_TABLE = {"1L": 3, "1M": 2, "1Q": 1, "1H": 1, "2L": 2, "3L": 1};

  function structure(version, level) {
    var n = 17 + 4 * version, fclass = functionClasses(version), func = new Uint8Array(n * n), i;
    for (i = 0; i < n * n; i++) func[i] = fclass[i] > 0 ? 1 : 0;
    var blocks = TABLES.rs[version + level], ndata = [], nec = [], total = 0;
    blocks.forEach(function (b) { ndata.push(b[1]); nec.push(b[0] - b[1]); total += b[0]; });
    var blk = [], maxd = Math.max.apply(null, ndata), maxe = Math.max.apply(null, nec), bi;
    for (i = 0; i < maxd; i++) for (bi = 0; bi < ndata.length; bi++) if (i < ndata[bi]) blk.push(bi);
    for (i = 0; i < maxe; i++) for (bi = 0; bi < nec.length; bi++) if (i < nec[bi]) blk.push(bi);
    var cw = new Int32Array(n * n).fill(-1), j = 0, col = n - 1, up = true, r, k;
    while (col > 0) {
      if (col === 6) col--;
      for (k = 0; k < n; k++) {
        r = up ? n - 1 - k : k;
        [col, col - 1].forEach(function (cc) {
          if (!func[r * n + cc]) { cw[r * n + cc] = j < total * 8 ? (j >> 3) : -2; j++; }
        });
      }
      up = !up; col -= 2;
    }
    var p = P_TABLE[version + level] || 0;
    return {n: n, version: version, level: level, func: func, fclass: fclass, cw: cw, blk: Int32Array.from(blk),
            cap: Int32Array.from(nec.map(function (e) { return Math.floor((e - p) / 2); })), total: total, nec: nec};
  }

  function certificate(P, T, S) {
    var n2 = T.length, bad = new Uint8Array(S.total), funcErr = 0, wrong = 0, i;
    for (i = 0; i < n2; i++) {
      if (P[i] === T[i]) continue;
      wrong++;
      if (S.func[i]) funcErr++;
      else if (S.cw[i] >= 0) bad[S.cw[i]] = 1;
    }
    var per = new Int32Array(S.cap.length), badCount = 0;
    for (i = 0; i < S.total; i++) if (bad[i]) { per[S.blk[i]]++; badCount++; }
    var ok = funcErr === 0;
    for (i = 0; i < per.length; i++) if (per[i] > S.cap[i]) ok = false;
    return {ok: ok, funcErrors: funcErr, blockErrors: Array.from(per), cap: Array.from(S.cap), wrong: wrong, badCodewords: badCount};
  }

  // ------------------------------------------------------------ views
  function makeView(kind, T, S, opts) {
    opts = opts || {};
    var n = Math.round(Math.sqrt(T.length)), v = {kind: kind, T: T, S: S, n: n}, i;
    if (kind === "qr") {
      v.func = S.func; v.cw = S.cw; v.fclass = S.fclass;
      v.budgetFrac = opts.budget == null ? 0.5 : opts.budget;
      v.budget = Array.from(S.cap).map(function (c) { return Math.floor(v.budgetFrac * c + 1e-9); });
    } else {
      v.func = new Uint8Array(n * n); v.cw = new Int32Array(n * n).fill(-1); v.fclass = new Int8Array(n * n);
    }
    var allow = opts.allowFunc || [];
    v.benign = new Uint8Array(n * n);
    for (i = 0; i < n * n; i++) v.benign[i] = (v.func[i] && allow.indexOf(v.fclass[i]) >= 0) ? 1 : 0;
    v.funcCost = opts.funcCost || 4.0;
    v.accepted = new Uint8Array(n * n);
    v.Tqr = T;                          // certificate reference; differs from T only under an overlay
    v.preBad = null;                    // codewords an overlay (centre logo) already breaks
    v.keepLight = null;                 // overlay pixels that must stay light (bridges go around them)
    if (kind === "logo") {
      var white = 0; for (i = 0; i < n * n; i++) if (!T[i]) white++;
      v.logoBudget = Math.floor((opts.logoBudget == null ? 0.1 : opts.logoBudget) * white);
    } else v.logoBudget = 0;
    return v;
  }

  // Show `pixels` inside `region` (a centre logo) instead of the QR there; function modules are never overridden.
  // Codewords the overlay breaks count as errors from the start; bridges may use budgetFrac of the capacity LEFT:
  //   budget = logoErrors + floor(budgetFrac * (cap - logoErrors)).  The certificate always uses the original QR.
  function overlay(v, region, pixels) {
    var n2 = v.T.length, T = new Uint8Array(v.T), keep = new Uint8Array(n2), pre = new Uint8Array(v.S.total), i, b;
    for (i = 0; i < n2; i++) if (region[i] && !v.func[i]) { T[i] = pixels[i] ? 1 : 0; keep[i] = pixels[i] ? 0 : 1; }
    for (i = 0; i < n2; i++) if (T[i] !== v.T[i] && v.cw[i] >= 0) pre[v.cw[i]] = 1;
    var preBlk = new Int32Array(v.S.cap.length);
    for (i = 0; i < v.S.total; i++) if (pre[i]) preBlk[v.S.blk[i]]++;
    for (b = 0; b < preBlk.length; b++) if (preBlk[b] > v.S.cap[b]) throw new Error("LOGO_TOO_LARGE:" + b + ":" + preBlk[b] + ":" + v.S.cap[b]);
    v.Tqr = v.T; v.T = T; v.preBad = pre; v.preBlk = preBlk; v.keepLight = keep;
    v.budget = Array.from(v.S.cap).map(function (c, b) { return preBlk[b] + Math.floor(v.budgetFrac * (c - preBlk[b]) + 1e-9); });
    return v;
  }

  function required(v) {
    if (v.kind === "wall") return new Uint8Array(v.T.length).fill(1);
    return v.T;
  }

  function viewState(v, dark) {
    if (v.kind === "qr") {
      var bad = new Uint8Array(v.S.total), i;
      for (i = 0; i < dark.length; i++) {
        var flipped = (dark[i] && !v.T[i] && !v.func[i]) || (v.accepted[i] && !dark[i]);
        if (flipped && v.cw[i] >= 0) bad[v.cw[i]] = 1;
      }
      if (v.preBad) for (i = 0; i < v.S.total; i++) if (v.preBad[i]) bad[i] = 1;
      var blkBad = new Int32Array(v.S.cap.length);
      for (i = 0; i < v.S.total; i++) if (bad[i]) blkBad[v.S.blk[i]]++;
      return {bad: bad, blkBad: blkBad};
    }
    if (v.kind === "logo") {
      var f = 0; for (var j = 0; j < dark.length; j++) if (dark[j] && !v.T[j]) f++;
      return {flips: f};
    }
    return {};
  }

  // blocks (or, for a logo, the one flip count) that a state has pushed past the budget; null if none
  function overBudget(v, st) {
    var over = null, b;
    if (v.kind === "logo" && st.flips > v.logoBudget) over = [1];
    if (v.kind === "qr") for (b = 0; b < v.budget.length; b++) if (st.blkBad[b] > v.budget[b]) { over = over || new Uint8Array(v.budget.length); over[b] = 1; }
    return over;
  }

  // Cost of darkening each pixel now, in thousandths of a codeword error. Whole numbers keep path lengths exact.
  // tight marks blocks that may take no further codeword.
  function pixelCost(v, dark, st, tight) {
    var n2 = dark.length, out = new Float64Array(n2), i;
    if (v.kind === "wall") return out;
    if (v.kind === "logo") {
      var c = st.flips < v.logoBudget && !tight[0] ? 1000 : INF;
      for (i = 0; i < n2; i++) out[i] = (dark[i] || v.T[i]) ? 0 : c;
      return out;
    }
    for (i = 0; i < n2; i++) {
      if (dark[i] || v.T[i]) { out[i] = 0; continue; }
      if (v.keepLight && v.keepLight[i]) { out[i] = INF; continue; }   // never deface the overlay
      if (v.func[i]) { out[i] = v.benign[i] ? 1000 * v.funcCost : INF; continue; }
      var k = v.cw[i];
      if (k === -2) { out[i] = 0; continue; }
      var b = v.S.blk[k];
      if (st.bad[k]) out[i] = 50;
      else if (st.blkBad[b] < v.budget[b] && !tight[b]) out[i] = 1000 + Math.floor(1000 * st.blkBad[b] / Math.max(v.budget[b], 1) + 0.5);
      else out[i] = INF;
    }
    return out;
  }

  // ------------------------------------------------------------ grid helpers
  function feasibleSet(views, n) {
    var N3 = n * n * n, V = new Uint8Array(N3), T = views.map(function (v) { return v.kind === "wall" ? null : v.T; });
    for (var x = 0; x < n; x++) for (var y = 0; y < n; y++) {
      if (T[0] && !T[0][x * n + y]) continue;
      for (var z = 0; z < n; z++) {
        if (T[1] && !T[1][x * n + z]) continue;
        if (T[2] && !T[2][y * n + z]) continue;
        V[(x * n + y) * n + z] = 1;
      }
    }
    return V;
  }

  function project(V, n) {
    var P = [new Uint8Array(n * n), new Uint8Array(n * n), new Uint8Array(n * n)];
    for (var x = 0; x < n; x++) for (var y = 0; y < n; y++) for (var z = 0; z < n; z++) {
      if (!V[(x * n + y) * n + z]) continue;
      P[0][x * n + y] = 1; P[1][x * n + z] = 1; P[2][y * n + z] = 1;
    }
    return P;
  }

  function label(V, n) {
    var N3 = n * n * n, lab = new Int32Array(N3), K = 0, stack = new Int32Array(N3), sizes = [0];
    for (var s = 0; s < N3; s++) {
      if (!V[s] || lab[s]) continue;
      K++; var top = 0, size = 0; stack[top++] = s; lab[s] = K;
      while (top) {
        var c = stack[--top]; size++;
        var z = c % n, y = ((c / n) | 0) % n, x = (c / (n * n)) | 0;
        var nb = [x > 0 ? c - n * n : -1, x < n - 1 ? c + n * n : -1, y > 0 ? c - n : -1, y < n - 1 ? c + n : -1, z > 0 ? c - 1 : -1, z < n - 1 ? c + 1 : -1];
        for (var q = 0; q < 6; q++) { var d = nb[q]; if (d >= 0 && V[d] && !lab[d]) { lab[d] = K; stack[top++] = d; } }
      }
      sizes.push(size);
    }
    return {lab: lab, K: K, sizes: sizes};
  }

  function components(V, n) {
    var L = label(V, n), tot = 0, mx = 0;
    for (var k = 1; k <= L.K; k++) { tot += L.sizes[k]; if (L.sizes[k] > mx) mx = L.sizes[k]; }
    return {pieces: L.K, mainShare: tot ? mx / tot : 0};
  }

  // binary min-heap keyed by float
  function Heap(cap) { this.k = new Float64Array(cap); this.v = new Int32Array(cap); this.n = 0; }
  Heap.prototype.push = function (key, val) {
    if (this.n >= this.k.length) {
      var k2 = new Float64Array(this.k.length * 2), v2 = new Int32Array(this.k.length * 2);
      k2.set(this.k); v2.set(this.v); this.k = k2; this.v = v2;
    }
    var i = this.n++, K = this.k, Vv = this.v;
    while (i > 0) { var p = (i - 1) >> 1; if (K[p] <= key) break; K[i] = K[p]; Vv[i] = Vv[p]; i = p; }
    K[i] = key; Vv[i] = val;
  };
  Heap.prototype.pop = function () {
    var K = this.k, Vv = this.v, topv = Vv[0], topk = K[0], lastk = K[--this.n], lastv = Vv[this.n], i = 0, n = this.n;
    while (true) {
      var l = 2 * i + 1; if (l >= n) break;
      var r = l + 1, m = (r < n && K[r] < K[l]) ? r : l;
      if (K[m] >= lastk) break;
      K[i] = K[m]; Vv[i] = Vv[m]; i = m;
    }
    K[i] = lastk; Vv[i] = lastv;
    this.lastKey = topk;
    return topv;
  };

  // Distances from the solid over the n^3 grid, where entering a cell costs the sum of its three pixel costs + 1. All costs
  // are small whole numbers, so a circular bucket queue (Dial) replaces a heap. The arrays are kept between searches.
  function cellSearch(n) {
    var N3 = n * n * n, n2 = n * n, dist = new Int32Array(N3).fill(FAR), buckets = [], c0, c1, c2;
    function put(cell, d) { dist[cell] = d; buckets[d & (buckets.length - 1)].push(cell); }
    function relax(cell, x, y, z, d) {
      if (dist[cell] <= d + 1) return 0;
      var nd = d + 1 + c0[x * n + y] + c1[x * n + z] + c2[y * n + z];
      if (nd >= INF || nd >= dist[cell]) return 0;
      put(cell, nd);
      return 1;
    }
    return {
      dist: dist,
      reset: function (costs) {
        dist.fill(FAR);
        c0 = costs[0]; c1 = costs[1]; c2 = costs[2];
        var longest = 1;                               // the ring must be longer than any single step
        costs.forEach(function (c) { var m = 0; for (var p = 0; p < n2; p++) if (c[p] < INF && c[p] > m) m = c[p]; longest += m; });
        var size = 1; while (size <= longest) size *= 2;
        while (buckets.length < size) buckets.push([]);
      },
      // Settle cells in order of distance, starting from `sources`. visit(cell, d) sees each settled cell once;
      // enough(d) may end the search before distance d. Unfinished distances are forgotten.
      run: function (sources, visit, enough) {
        var pending = sources.length, d, i, b;
        for (i = 0; i < sources.length; i++) put(sources[i], 0);
        for (d = 0; pending > 0; d++) {
          b = buckets[d & (buckets.length - 1)];
          if (!b.length) continue;
          if (enough(d)) break;
          for (i = 0; i < b.length; i++) {             // every step is at least 1 long: b does not grow here
            var u = b[i];
            pending--;
            if (dist[u] !== d) continue;               // reached by a shorter way since
            visit(u, d);
            var z = u % n, y = ((u / n) | 0) % n, x = (u / n2) | 0;
            if (x > 0) pending += relax(u - n2, x - 1, y, z, d);
            if (y > 0) pending += relax(u - n, x, y - 1, z, d);
            if (z > 0) pending += relax(u - 1, x, y, z - 1, d);
            if (z < n - 1) pending += relax(u + 1, x, y, z + 1, d);
            if (y < n - 1) pending += relax(u + n, x, y + 1, z, d);
            if (x < n - 1) pending += relax(u + n2, x + 1, y, z, d);
          }
          b.length = 0;
        }
        if (pending > 0) buckets.forEach(function (left) {
          for (var q = 0; q < left.length; q++) if (dist[left[q]] >= d) dist[left[q]] = FAR;
          left.length = 0;
        });
      },
      // cells from `at` back to a source over exact distances, lowest index first, so ties do not depend on the search order
      walkBack: function (at) {
        var path = [];
        while (dist[at] > 0) {
          path.push(at);
          var z = at % n, y = ((at / n) | 0) % n, x = (at / n2) | 0, want = dist[at] - 1 - c0[x * n + y] - c1[x * n + z] - c2[y * n + z];
          if (x > 0 && dist[at - n2] === want) at -= n2;
          else if (y > 0 && dist[at - n] === want) at -= n;
          else if (z > 0 && dist[at - 1] === want) at -= 1;
          else if (z < n - 1 && dist[at + 1] === want) at += 1;
          else if (y < n - 1 && dist[at + n] === want) at += n;
          else at += n2;
        }
        return path;
      }
    };
  }

  // ------------------------------------------------------------ method: bridge (new)
  function solveBridge(views, n, opts) {
    opts = opts || {};
    var maxAdd = opts.maxAdd || 6, N3 = n * n * n, n2 = n * n, i, k, vi;
    var Vf = feasibleSet(views, n), L = label(Vf, n), lab = L.lab, K = L.K;
    var req = views.map(required);
    // per-component unique pixel lists (global pixel id = vi*n2 + p)
    var compPix = [], seen = new Map();
    for (k = 0; k <= K; k++) compPix.push([]);
    var mark = new Int32Array(3 * n2).fill(0);
    var compCells = []; for (k = 0; k <= K; k++) compCells.push([]);
    for (var c = 0; c < N3; c++) {
      if (!lab[c]) continue;
      compCells[lab[c]].push(c);
    }
    for (k = 1; k <= K; k++) {
      var list = compCells[k];
      for (i = 0; i < list.length; i++) {
        var cc = list[i], z = cc % n, y = ((cc / n) | 0) % n, x = (cc / n2) | 0;
        var ids = [x * n + y, n2 + x * n + z, 2 * n2 + y * n + z];
        for (var q = 0; q < 3; q++) if (mark[ids[q]] !== k) { mark[ids[q]] = k; compPix[k].push(ids[q]); }
      }
    }
    // orphans: required pixels whose ray holds no feasible cube -> accept as data error while the budget allows
    var cover = project(Vf, n), orphans = 0;
    for (vi = 0; vi < 3; vi++) {
      var ov = views[vi], ost = viewState(ov, new Uint8Array(n2));
      for (i = 0; i < n2; i++) {
        if (!req[vi][i] || cover[vi][i]) continue;
        orphans++;
        if (ov.kind !== "qr" || ov.cw[i] < 0) continue;
        var ok = ov.cw[i], obl = ov.S.blk[ok];
        if (!ost.bad[ok] && ost.blkBad[obl] >= ov.budget[obl]) continue;
        ov.accepted[i] = 1;
        if (!ost.bad[ok]) { ost.bad[ok] = 1; ost.blkBad[obl]++; }
      }
    }
    var M = new Uint8Array(N3), inM = new Uint8Array(K + 1), bridges = 0, seeds = 0, rejected = 0, tight;
    // cubes on each ray, so that a path updates the three projections without looking at the whole grid
    var rays = [new Int32Array(n2), new Int32Array(n2), new Int32Array(n2)];
    function put(cells, d) {
      for (var j = 0; j < cells.length; j++) {
        var e = cells[j], z3 = e % n, y3 = ((e / n) | 0) % n, x3 = (e / n2) | 0;
        if ((M[e] === 1) === (d > 0)) continue;
        M[e] = d > 0 ? 1 : 0;
        rays[0][x3 * n + y3] += d; rays[1][x3 * n + z3] += d; rays[2][y3 * n + z3] += d;
      }
    }
    function clearTight() { tight = views.map(function (v) { return new Uint8Array(v.kind === "qr" ? v.budget.length : 1); }); }
    clearTight();
    var search = cellSearch(n), D = search.dist, reach = new Float64Array(K + 1), start = null, unc = new Uint8Array(3 * n2);
    // start: null = nothing to search from yet, "all" = search again from the whole solid, a list = continue from these cells
    while (true) {
      var nunc = 0;
      for (vi = 0; vi < 3; vi++) for (i = 0; i < n2; i++) {
        unc[vi * n2 + i] = req[vi][i] && !rays[vi][i] && !(views[vi].kind === "qr" && views[vi].accepted[i]) ? 1 : 0;
        nunc += unc[vi * n2 + i];
      }
      if (!nunc) break;
      var gain = new Float64Array(K + 1);
      for (k = 1; k <= K; k++) { if (inM[k]) continue; var g = 0, pl = compPix[k]; for (i = 0; i < pl.length; i++) g += unc[pl[i]]; gain[k] = g; }
      var options = [];
      if (start) {
        if (start === "all") {
          search.reset(views.map(function (v, j) { return pixelCost(v, rays[j], viewState(v, rays[j]), tight[j]); }));
          reach.fill(Infinity);
          start = []; for (i = 0; i < N3; i++) if (M[i]) start.push(i);
        }
        // only options within 2.5 x the best score are used: stop once no unseen component can be one of them
        var ranked = [], at = 0, bestScore = Infinity;
        for (k = 1; k <= K; k++) if (gain[k] > 0 && reach[k] === Infinity) ranked.push(k);
        ranked.sort(function (p, q2) { return gain[q2] - gain[p]; });
        search.run(start, function (cell, d) {
          var k3 = lab[cell];
          if (!k3 || d >= reach[k3]) return;
          reach[k3] = d;
          if (gain[k3] > 0) bestScore = Math.min(bestScore, d / gain[k3]);
        }, function (d) {
          if (bestScore === Infinity) return false;
          while (at < ranked.length && reach[ranked[at]] < Infinity) at++;
          return d / Math.max(1, at < ranked.length ? gain[ranked[at]] : 1) > 2.5 * bestScore + 1e-9;
        });
        for (k = 1; k <= K; k++) if (gain[k] > 0 && reach[k] < Infinity) options.push({s: reach[k] / gain[k], comp: k, cell: -1});
        // orphan pixels: cheapest reachable cell on their ray
        for (vi = 0; vi < 3; vi++) for (i = 0; i < n2; i++) {
          if (!unc[vi * n2 + i] || cover[vi][i]) continue;
          var a = (i / n) | 0, b = i % n, bestD = FAR, bestC = -1;
          for (var t = 0; t < n; t++) {
            var cell = vi === 0 ? (a * n + b) * n + t : (vi === 1 ? (a * n + t) * n + b : (t * n + a) * n + b);
            if (D[cell] < bestD) { bestD = D[cell]; bestC = cell; }
          }
          if (bestC >= 0) options.push({s: bestD, comp: 0, cell: bestC});
        }
        options.sort(function (p, q2) { return p.s - q2.s; });
      }
      if (!options.length) {
        var bk = -1, bg = 0;
        for (k = 1; k <= K; k++) if (!inM[k] && gain[k] > bg) { bg = gain[k]; bk = k; }
        if (bk < 0) break;
        put(compCells[bk], 1); inM[bk] = 1; seeds++;
        // a new seed changes no cost, so the finished search goes on from it, unless closed blocks open again
        start = start && !tight.some(function (t2) { return t2.indexOf(1) >= 0; }) ? compCells[bk] : "all";
        clearTight(); continue;
      }
      start = "all";
      var first = options[0].s, added = 0;
      for (var oi = 0; oi < options.length; oi++) {
        var o = options[oi];
        if (added >= maxAdd || o.s > 2.5 * first + 1e-9) break;
        if (o.comp) { var cl = compCells[o.comp]; for (i = 0; D[cl[i]] !== reach[o.comp];) i++; o.cell = cl[i]; }
        var path = search.walkBack(o.cell).filter(function (c2) { return !M[c2]; });
        put(path, 1);
        // a path is priced from the state before it: check again, and take it back if it overran a budget
        var over = views.map(function (v, j) { return overBudget(v, viewState(v, rays[j])); });
        if (over[0] || over[1] || over[2]) {
          put(path, -1);
          rejected++;
          over.forEach(function (ob, j) { if (ob) for (var t2 = 0; t2 < ob.length; t2++) if (ob[t2]) tight[j][t2] = 1; });
          continue;
        }
        for (var pj = 0; pj < path.length; pj++) if (!Vf[path[pj]]) bridges++;
        if (o.comp) { put(compCells[o.comp], 1); inM[o.comp] = 1; }
        added++;
      }
      if (added) clearTight();                         // otherwise search again without the blocks that ran over
    }
    var comp = components(M, n);
    var Bmask = new Uint8Array(N3); for (i = 0; i < N3; i++) if (M[i] && !Vf[i]) Bmask[i] = 1;
    return {V: M, bridgeMask: Bmask, bridges: bridges, pieces: comp.pieces, mainShare: comp.mainShare, seeds: seeds, orphans: orphans, rejected: rejected};
  }

  // ------------------------------------------------------------ struts (Mehlhorn Steiner tree on module-corner lattice)
  // Edge weights, integers so that every path length is exact and Python and JavaScript agree. A strut along a lattice
  // edge is a line in two views and a dot in the third; what it costs depends on the module it falls on.
  var W_INSIDE = 1, W_STEP = 500, W_DOT = 1e4, W_LINE = 5e4, W_SEP_DOT = 1e5, W_SEP_LINE = 1e6, W_RING_DOT = 1e7, W_RING_LINE = 1e8;
  var AXES = [[0, 1], [0, 2], [1, 2]];          // voxel axes (row, column) of each view

  // top-left module of each 7x7 finder of a QR view, in the view's current orientation
  function finderCorners(v) {
    var n = v.n, out = [];
    [0, n - 7].forEach(function (r) { [0, n - 7].forEach(function (c) { if (v.fclass[r * n + c] === 1) out.push([r, c]); }); });
    return out;
  }

  // The only places where struts may cross the white ring of each finder: two lines flush with the two edges of the dark
  // core, on its first-row side (side 0) or first-column side (side 1). Anything inside the ring has to cross it to be
  // held at all, and ZXing copes with this symmetric pair far more often than with a single line.
  function ringGates(v, side) {
    var out = [];
    finderCorners(v).forEach(function (f) {
      if (side === 0) out.push([f[0] + 1, f[1] + 2], [f[0] + 1, f[1] + 5]);
      else out.push([f[0] + 2, f[1] + 1], [f[0] + 5, f[1] + 1]);
    });
    return out;
  }

  // line cost along each image axis, dot cost, extra cost of a line's far end
  function strutPixelCosts(v, side) {
    var n = v.n, n2 = n * n, line = [new Int32Array(n2), new Int32Array(n2)], dot = new Int32Array(n2), far = new Int32Array(n2), i, d;
    if (v.kind === "wall") return {line: line, dot: dot, far: far};
    var cls = function (r, c) { return r < 0 || c < 0 || r >= n || c >= n ? 0 : v.fclass[r * n + c]; };
    for (i = 0; i < n2; i++) {
      if (v.T[i]) continue;
      var f = v.kind === "qr" ? v.fclass[i] : 0, r = (i / n) | 0, c = i % n;
      far[i] = f === 1 ? W_RING_DOT : f === 2 ? W_SEP_DOT : 0;
      dot[i] = far[i] || W_DOT;
      line[0][i] = line[1][i] = f === 1 ? W_RING_LINE : f === 2 ? W_SEP_LINE : W_LINE;
      // one cheap way over each separator: in line with the timing pattern, between two dark modules
      if (f === 2) for (d = 0; d < 2; d++) {
        var a = d ? cls(r, c - 1) : cls(r - 1, c), b = d ? cls(r, c + 1) : cls(r + 1, c);
        if ((a === 3 && b === 1) || (a === 1 && b === 3)) { line[d][i] = W_LINE; far[i] = 0; }
      }
    }
    if (v.kind === "qr") ringGates(v, side).forEach(function (g) {
      var p = g[0] * n + g[1], q = p + (side === 0 ? n : 1);
      line[side][p] = 0;                       // both lines are always built, so using them again costs nothing
      dot[p] = far[p] = dot[q] = far[q] = 0;
    });
    return {line: line, dot: dot, far: far};
  }

  // Does a strut end at module corner (x, y, z) share a face with a cube? It sits in that cell, against its low faces.
  function touches(V, n, u) {
    var z = u % n, y = ((u / n) | 0) % n, x = (u / (n * n)) | 0;
    return !!(V[u] || (x > 0 && V[u - n * n]) || (y > 0 && V[u - n]) || (z > 0 && V[u - 1]));
  }

  function unionFind(size) {
    var parent = new Int32Array(size); for (var k = 0; k < size; k++) parent[k] = k;
    function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
    return {find: find, union: function (a, b) { var ra = find(a), rb = find(b); if (ra === rb) return false; parent[ra] = rb; return true; }};
  }

  // Steiner tree for one choice of ring side; {stray: edges on a ring outside its pair, cost, edges}
  function strutTree(V, views, n, L, side) {
    var n2 = n * n, N3 = n2 * n, lab = L.lab, K = L.K, stride = [n2, n, 1], i, k, ax, vi, u, v;
    var W = stride.map(function () { return new Int32Array(N3); });      // W[ax][u]: edge from corner u one step along ax
    views.forEach(function (vw, vi2) {
      var c = strutPixelCosts(vw, side), a0 = AXES[vi2][0], a1 = AXES[vi2][1], other = 3 - a0 - a1;
      for (var r = 0; r < n; r++) for (var q = 0; q < n; q++) {
        var p = r * n + q, l0 = c.line[0][p] + (r < n - 1 ? c.far[p + n] : 0), l1 = c.line[1][p] + (q < n - 1 ? c.far[p + 1] : 0), dt = c.dot[p];
        for (var d = 0, at = r * stride[a0] + q * stride[a1]; d < n; d++, at += stride[other]) { W[a0][at] += l0; W[a1][at] += l1; W[other][at] += dt; }
      }
    });
    function coord(c, a) { return a === 0 ? (c / n2) | 0 : a === 1 ? ((c / n) | 0) % n : c % n; }
    for (ax = 0; ax < 3; ax++) for (u = 0; u < N3; u++) {
      if (V[u] && coord(u, ax) < n - 1 && V[u + stride[ax]]) W[ax][u] = W_INSIDE; else W[ax][u] += W_STEP;
    }
    // the two lines over each ring, each at the depth where it is cheapest and its ends touch material
    var forced = [];
    for (vi = 0; vi < 3; vi++) {
      if (views[vi].kind !== "qr") continue;
      var a0 = AXES[vi][0], a1 = AXES[vi][1], other = 3 - a0 - a1;
      ax = AXES[vi][side];
      ringGates(views[vi], side).forEach(function (g) {
        var best = Infinity, bu = -1;
        for (var d = 0; d < n; d++) {
          var u2 = g[0] * stride[a0] + g[1] * stride[a1] + d * stride[other];
          var c = W[ax][u2] + W_LINE * ((touches(V, n, u2) ? 0 : 1) + (touches(V, n, u2 + stride[ax]) ? 0 : 1));
          if (c < best) { best = c; bu = u2; }
        }
        forced.push([bu, bu + stride[ax]]);
      });
    }
    // terminals: the first cell of each piece and both ends of each forced line
    var labelOf = new Map(), uf = unionFind(K + 1 + 2 * forced.length), nxt = K + 1, seen = new Uint8Array(K + 1);
    for (i = 0; i < N3; i++) if (lab[i] && !seen[lab[i]]) { seen[lab[i]] = 1; labelOf.set(i, lab[i]); }
    forced.forEach(function (e) {
      e.forEach(function (t) {
        if (!labelOf.has(t)) labelOf.set(t, nxt++);
        if (lab[t]) uf.union(labelOf.get(t), lab[t]);
      });
      uf.union(labelOf.get(e[0]), labelOf.get(e[1]));
    });
    var dist = new Float64Array(N3).fill(Infinity), done = new Uint8Array(N3), order = new Int32Array(N3), no = 0, h = new Heap(1 << 16);
    labelOf.forEach(function (_, t) { dist[t] = 0; h.push(0, t); });
    while (h.n) {
      u = h.pop(); if (done[u] || h.lastKey > dist[u]) continue;
      done[u] = 1; order[no++] = u;
      for (ax = 0; ax < 3; ax++) {
        var cu = coord(u, ax), st = stride[ax], nd;
        if (cu < n - 1) { nd = dist[u] + W[ax][u]; if (nd < dist[u + st]) { dist[u + st] = nd; h.push(nd, u + st); } }
        if (cu > 0) { nd = dist[u] + W[ax][u - st]; if (nd < dist[u - st]) { dist[u - st] = nd; h.push(nd, u - st); } }
      }
    }
    // predecessor: the lowest-index neighbour on a shortest path, so ties do not depend on the search order
    var pred = new Int32Array(N3).fill(-1), own = new Int32Array(N3);
    for (i = 0; i < no; i++) {
      u = order[i];
      if (dist[u] === 0) { own[u] = labelOf.get(u); continue; }
      var pb = -1;
      for (ax = 0; ax < 3 && pb < 0; ax++) if (coord(u, ax) > 0 && dist[u - stride[ax]] + W[ax][u - stride[ax]] === dist[u]) pb = u - stride[ax];
      for (ax = 2; ax >= 0 && pb < 0; ax--) if (coord(u, ax) < n - 1 && dist[u + stride[ax]] + W[ax][u] === dist[u]) pb = u + stride[ax];
      pred[u] = pb; own[u] = own[pb];
    }
    // best crossing edge per pair of regions, then the cheapest tree over the regions
    var bestPair = new Map(), KK = K + 1 + 2 * forced.length;
    for (u = 0; u < N3; u++) for (ax = 2; ax >= 0; ax--) {
      if (coord(u, ax) === n - 1) continue;
      v = u + stride[ax];
      if (own[u] === own[v]) continue;
      var cost = dist[u] + W[ax][u] + dist[v], lo = Math.min(own[u], own[v]), hi = Math.max(own[u], own[v]), key = lo * KK + hi, cur = bestPair.get(key);
      if (!cur || cost < cur[0]) bestPair.set(key, [cost, lo, hi, u, v]);
    }
    var cand = Array.from(bestPair.values()).sort(function (p, q2) { return p[0] - q2[0] || p[1] - q2[1] || p[2] - q2[2]; });
    var edges = new Set();
    function addEdge(p, q2) { edges.add(Math.min(p, q2) * N3 + Math.max(p, q2)); }
    forced.forEach(function (e) { addEdge(e[0], e[1]); });
    cand.forEach(function (e) {
      if (!uf.union(e[1], e[2])) return;
      addEdge(e[3], e[4]);
      [e[3], e[4]].forEach(function (s) { while (pred[s] >= 0) { addEdge(s, pred[s]); s = pred[s]; } });
    });
    var out = [], total = 0, stray = 0;
    Array.from(edges).sort(function (p, q2) { return p - q2; }).forEach(function (key2) {
      var p = Math.floor(key2 / N3), q2 = key2 - p * N3;
      if (V[p] && V[q2]) return;
      var we = W[stride.indexOf(q2 - p)][p];
      out.push([p, q2]); total += we; if (we >= W_RING_DOT) stray++;
    });
    return {stray: stray, cost: total, edges: out};
  }

  // Join all pieces of V with thin struts. Struts keep off the white modules of finders and separators, except for two
  // lines over each finder ring (see ringGates) and one over a separator, because whatever sits inside a finder cannot
  // be reached any other way. If one side of the rings still leaves a crossing elsewhere, the other side is tried.
  function connectPieces(V, views, n) {
    var L = label(V, n), best = null;
    if (L.K <= 1) return [];
    for (var side = 1; side >= 0; side--) {              // side 1 suits the usual unmirrored reading in more rotations
      var t = strutTree(V, views, n, L, side);
      if (!best || t.stray < best.stray || (t.stray === best.stray && t.cost < best.cost)) best = t;
      if (!best.stray) break;
    }
    return best.edges;
  }

  // What each QR view shows once the struts are drawn, width being their share of a module (null for a wall or a logo).
  // A module reads dark if its centre or more than half of it is covered.
  function strutViews(V, E, views, n, width) {
    var n2 = n * n, w = width == null ? 0.2 : width, P = project(V, n);
    var run = AXES.map(function () { return [new Uint8Array(n2), new Uint8Array(n2)]; }), dot = AXES.map(function () { return new Uint8Array(n2); });
    E.forEach(function (e) {
      var ax = [n2, n, 1].indexOf(e[1] - e[0]), a = [(e[0] / n2) | 0, ((e[0] / n) | 0) % n, e[0] % n], b = a.slice();
      b[ax]++;
      AXES.forEach(function (pr, vi) {
        var p = a[pr[0]] * n + a[pr[1]];
        dot[vi][p] = dot[vi][b[pr[0]] * n + b[pr[1]]] = 1;
        if (pr.indexOf(ax) >= 0) run[vi][pr.indexOf(ax)][p] = 1;
      });
    });
    return views.map(function (v, vi) {
      if (v.kind !== "qr") return null;
      var shown = P[vi].slice(), ring = 0, sep = 0, i;
      for (i = 0; i < n2; i++) {
        var l0 = run[vi][0][i], l1 = run[vi][1][i];
        if ((l0 && l1 && 2 * w - w * w > 0.5) || (dot[vi][i] && w > 0.5)) shown[i] = 1;
        if ((l0 || l1) && !v.T[i] && !P[vi][i]) { if (v.fclass[i] === 1) ring++; if (v.fclass[i] === 2) sep++; }
      }
      var pairs = [ringGates(v, 0), ringGates(v, 1)];
      var clean = finderCorners(v).every(function (f, fi) {
        var here = [];
        for (var d = 0; d < 2; d++) for (var r = f[0]; r < f[0] + 7; r++) for (var c = f[1]; c < f[1] + 7; c++) {
          var p = r * n + c;
          if (run[vi][d][p] && !v.T[p] && !P[vi][p]) here.push(d * n2 + p);
        }
        return !here.length || pairs.some(function (g, d) {
          return here.length === 2 && here[0] === d * n2 + g[2 * fi][0] * n + g[2 * fi][1] && here[1] === d * n2 + g[2 * fi + 1][0] * n + g[2 * fi + 1][1];
        });
      });
      var cert = certificate(shown, v.Tqr, v.S);
      cert.finderCrossings = ring; cert.separatorCrossings = sep; cert.findersClean = clean;
      return cert;
    });
  }

  // Face-connected pieces of the finished model, struts included. A strut touches the cube it runs in and the cubes
  // against its low sides.
  function printedPieces(V, E, n) {
    var L = label(V, n), id = new Map(), n2 = n * n, uf = unionFind(L.K + 1 + 2 * E.length), roots = new Set();
    function corner(p) { if (!id.has(p)) id.set(p, L.K + 1 + id.size); return id.get(p); }
    E.forEach(function (e) {
      e.forEach(function (p) {
        var me = corner(p), z = p % n, y = ((p / n) | 0) % n, x = (p / n2) | 0;
        uf.union(me, corner(e[1]));
        [p, x > 0 ? p - n2 : -1, y > 0 ? p - n : -1, z > 0 ? p - 1 : -1].forEach(function (q) { if (q >= 0 && L.lab[q]) uf.union(L.lab[q], me); });
      });
    });
    for (var k = 1; k <= L.K + id.size; k++) roots.add(uf.find(k));
    return roots.size;
  }

  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function pruneKeepCoverage(V, n, seed) {
    var rnd = mulberry32(seed || 1), n2 = n * n, N3 = n2 * n, i;
    var P = [new Int32Array(n2), new Int32Array(n2), new Int32Array(n2)];
    var cells = [];
    for (i = 0; i < N3; i++) if (V[i]) cells.push(i);
    cells.forEach(function (c) { var z = c % n, y = ((c / n) | 0) % n, x = (c / n2) | 0; P[0][x * n + y]++; P[1][x * n + z]++; P[2][y * n + z]++; });
    var L = label(V, n), keyed = cells.map(function (c) { return [L.sizes[L.lab[c]], rnd(), c]; });
    keyed.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var out = V.slice();
    keyed.forEach(function (t) {
      var c = t[2], z = c % n, y = ((c / n) | 0) % n, x = (c / n2) | 0;
      if (P[0][x * n + y] > 1 && P[1][x * n + z] > 1 && P[2][y * n + z] > 1) { out[c] = 0; P[0][x * n + y]--; P[1][x * n + z]--; P[2][y * n + z]--; }
    });
    return out;
  }

  // ------------------------------------------------------------ method: free (min cubes, greedy)
  function withinBudget(V, views, n) {
    var P = project(V, n);
    for (var vi = 0; vi < 3; vi++) {
      var v = views[vi];
      if (v.kind === "qr") {
        var c = certificate(P[vi], v.Tqr, v.S);
        if (c.funcErrors) return false;
        for (var b = 0; b < c.blockErrors.length; b++) if (c.blockErrors[b] > v.budget[b]) return false;
      } else if (v.kind === "logo") {
        var f = 0; for (var i = 0; i < P[vi].length; i++) if (P[vi][i] && !v.T[i]) f++;
        if (f > v.logoBudget) return false;
      }
    }
    return true;
  }
  function thirdMissing(V, views, n) {
    var P = project(V, n), m = 0;
    for (var vi = 0; vi < 3; vi++) {
      var v = views[vi]; if (v.kind === "qr") continue;
      for (var i = 0; i < P[vi].length; i++) if (!P[vi][i] && (v.kind === "wall" || v.T[i])) m++;
    }
    return m;
  }

  function solveFreeGreedy(views, n, opts) {
    opts = opts || {};
    var rnd = mulberry32(opts.seed || 1), n2 = n * n, N3 = n2 * n, i;
    var Vf = feasibleSet(views, n), req = views.map(required);
    var cells = [], pid = [];
    for (i = 0; i < N3; i++) if (Vf[i]) {
      var z = i % n, y = ((i / n) | 0) % n, x = (i / n2) | 0;
      cells.push(i); pid.push([x * n + y, n2 + x * n + z, 2 * n2 + y * n + z]);
    }
    var need = new Uint8Array(3 * n2);
    for (var vi = 0; vi < 3; vi++) for (i = 0; i < n2; i++) need[vi * n2 + i] = req[vi][i] ? 1 : 0;
    var byPix = new Map();
    pid.forEach(function (ids, ci) { ids.forEach(function (p) { if (!byPix.has(p)) byPix.set(p, []); byPix.get(p).push(ci); }); });
    var gain = pid.map(function (ids) { return need[ids[0]] + need[ids[1]] + need[ids[2]]; });
    var tie = cells.map(function () { return rnd() * 0.5; });
    var chosen = new Uint8Array(cells.length);
    // bucket queue over gain 1..3
    while (true) {
      var bi = -1, bv = 0;
      for (i = 0; i < cells.length; i++) if (!chosen[i] && gain[i] > 0 && gain[i] + tie[i] > bv) { bv = gain[i] + tie[i]; bi = i; }
      if (bi < 0) break;
      chosen[bi] = 1;
      pid[bi].forEach(function (p) {
        if (!need[p]) return;
        need[p] = 0;
        byPix.get(p).forEach(function (cj) { gain[cj]--; });
      });
    }
    var V = new Uint8Array(N3);
    for (i = 0; i < cells.length; i++) if (chosen[i]) V[cells[i]] = 1;
    // redundancy removal
    var order = []; for (i = 0; i < cells.length; i++) if (chosen[i]) order.push(i);
    for (i = order.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = order[i]; order[i] = order[j]; order[j] = t; }
    var cnt = [new Int32Array(n2), new Int32Array(n2), new Int32Array(n2)];
    order.forEach(function (ci) { for (var q = 0; q < 3; q++) cnt[q][pid[ci][q] - q * n2]++; });
    order.forEach(function (ci) {
      var ids = pid[ci];
      if (cnt[0][ids[0]] > 1 && cnt[1][ids[1] - n2] > 1 && cnt[2][ids[2] - 2 * n2] > 1) {
        V[cells[ci]] = 0; for (var q = 0; q < 3; q++) cnt[q][ids[q] - q * n2]--;
      }
    });
    if (opts.useBudget !== false) {
      var before = thirdMissing(V, views, n);
      order.forEach(function (ci) {
        var c = cells[ci]; if (!V[c]) return;
        V[c] = 0;
        if (withinBudget(V, views, n) && thirdMissing(V, views, n) <= before) return;
        V[c] = 1;
      });
    }
    return V;
  }

  // ------------------------------------------------------------ evaluation
  function evaluate(V, views, n) {
    var P = project(V, n);
    return views.map(function (v, vi) {
      if (v.kind === "qr") { var c = certificate(P[vi], v.Tqr, v.S); c.budget = v.budget; c.logoBlocks = v.preBlk ? Array.from(v.preBlk) : null; return c; }
      var flips = 0, missing = 0;
      for (var i = 0; i < P[vi].length; i++) {
        if (P[vi][i] && !v.T[i] && v.kind === "logo") flips++;
        if (!P[vi][i] && (v.kind === "wall" || v.T[i])) missing++;
      }
      return {ok: missing === 0 && flips <= v.logoBudget, flips: flips, missing: missing};
    });
  }

  // ------------------------------------------------------------ logos
  function logoRaw(kind, n) {
    var out = new Uint8Array(n * n), c = (n - 1) / 2;
    for (var r = 0; r < n; r++) for (var q = 0; q < n; q++) {
      var u = (q - c) / (n / 2), v = (c - r) / (n / 2), val = false;
      if (kind === "heart") { var u2 = u * 1.25, v2 = v * 1.25 + 0.15; val = Math.pow(u2 * u2 + v2 * v2 - 1, 3) - u2 * u2 * v2 * v2 * v2 <= 0; }
      else if (kind === "star") { var ang = Math.atan2(v, u), rr = 0.45 + 0.4 * Math.abs(Math.cos(2.5 * (ang + Math.PI / 2))); val = Math.hypot(u, v) <= rr * 0.95; }
      else if (kind === "ring") { var rad = Math.hypot(u, v); val = rad <= 0.9 && rad >= 0.55; }
      out[r * n + q] = val ? 1 : 0;
    }
    return out;
  }
  function badge(raw, n) {
    var m = Math.max(1, Math.floor(n / 12)), out = new Uint8Array(n * n);
    for (var r = 0; r < n; r++) for (var q = 0; q < n; q++) {
      var frame = r < m || r >= n - m || q < m || q >= n - m;
      out[r * n + q] = (frame || !raw[r * n + q]) ? 1 : 0;
    }
    return out;
  }

  // ------------------------------------------------------------ top-level
  /* spec: {qr: [Uint8Array n*n ...] (2 or 3), version, level, mode: '3qr'|'2qr_wall'|'2qr_logo', logo: Uint8Array,
            method: 'strut'|'bridge'|'bridge+strut'|'free'|'dust', relaxed: bool, budget, logoBudget,
            strutWidth: share of a module, default 0.2} */
  function generate(spec) {
    var S = structure(spec.version, spec.level || "H"), n = S.n, t0 = Date.now();
    var opts = {budget: spec.budget, allowFunc: spec.relaxed ? [2, 3, 4] : [], logoBudget: spec.logoBudget};
    var views = spec.qr.map(function (T) { return makeView("qr", T, S, opts); });
    // spec.overlays[i] = {region, pixels} (Uint8Array n*n) puts a centre logo on QR view i
    (spec.overlays || []).forEach(function (o, i) {
      if (!o || !views[i] || views[i].kind !== "qr") return;
      try { overlay(views[i], o.region, o.pixels); } catch (e) { throw new Error(e.message + ":" + i); }   // add the view index
    });
    if (spec.mode === "2qr_wall") views.push(makeView("wall", new Uint8Array(n * n).fill(1), null, opts));
    if (spec.mode === "2qr_logo") views.push(makeView("logo", spec.logo, null, opts));
    var V, E = [], bridgeMask = null, info = {};
    if (spec.method === "dust") V = feasibleSet(views, n);
    else if (spec.method === "strut") { V = pruneKeepCoverage(feasibleSet(views, n), n, 1); E = connectPieces(V, views, n); }
    else if (spec.method === "bridge" || spec.method === "bridge+strut") {
      var r = solveBridge(views, n, {});
      V = r.V; bridgeMask = r.bridgeMask; info = {bridges: r.bridges, seeds: r.seeds, orphans: r.orphans, rejected: r.rejected};
      if (spec.method === "bridge+strut") E = connectPieces(V, views, n);
    } else V = solveFreeGreedy(views, n, {});
    var comp = components(V, n), ev = evaluate(V, views, n), cubes = 0;
    for (var i = 0; i < V.length; i++) cubes += V[i];
    var printed = printedPieces(V, E, n);
    return {n: n, version: S.version, V: V, E: E, bridgeMask: bridgeMask, cubes: cubes, struts: E.length,
            pieces: comp.pieces, mainShare: comp.mainShare, printedPieces: printed, onePiece: printed === 1,
            evals: ev, strutViews: strutViews(V, E, views, n, spec.strutWidth), kinds: views.map(function (v) { return v.kind; }), info: info, ms: Date.now() - t0};
  }

  return {setTables: setTables, structure: structure, functionClasses: functionClasses, certificate: certificate,
          generate: generate, overlay: overlay, logoRaw: logoRaw, badge: badge, feasibleSet: feasibleSet, project: project,
          components: components, label: label, printedPieces: printedPieces};
})();
if (typeof module !== "undefined") module.exports = TRI;

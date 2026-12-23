/* Five-view egg-crate tile generator (browser / worker / node). Mirrors egg2.py (build_tile2) and boxes_from_mask.
   QR matrices are flat n*n arrays indexed r*n+c, row 0 = top of what that viewer sees, 1 = dark.
   Cells are indexed i*n+j with i = east, j = north. Voxels are x = east, y = north, z = up; 0 empty, 1 white, 2 black.
   Views are always in the order T (from above), N, E, S, W (the side the viewer stands on). */
var QQR = (function () {
  "use strict";
  var TABLES = null;                       // {align: {"3": [6,22]}}, from qr_tables.json
  var EMPTY = 0, WHITE = 1, BLACK = 2;
  var VIEWS = ["T", "N", "E", "S", "W"];
  var AZ = {T: 0, N: 0, E: 90, S: 180, W: 270}, EL = {T: 90, N: 40, E: 40, S: 40, W: 40};
  var DEFAULTS = {pitch: 12, height: 10, skin: 1, border: 4, base: 3, moduleMm: 5, layerMm: 0.2, funcWeight: 20};

  function setTables(t) { TABLES = t; }

  // ------------------------------------------------------------ views
  // viewer-image module (r, c) -> cell; never mirrored for that viewer
  function cellOf(view, r, c, n) {
    if (view === "T" || view === "S") return c * n + (n - 1 - r);      // right = east, top = north
    if (view === "N") return (n - 1 - c) * n + r;                      // right = west, top = south
    if (view === "E") return r * n + c;                                // right = north, top = west
    return (n - 1 - r) * n + (n - 1 - c);                              // W: right = south, top = east
  }

  // modules of finder + separator (8x8 at 3 corners), timing and every alignment pattern of the version
  function functionMask(n) {
    var F = new Uint8Array(n * n), pos = TABLES.align[String((n - 17) / 4)] || [], last = pos.length - 1;
    function fill(r0, c0, h, w) { for (var r = r0; r < r0 + h; r++) for (var c = c0; c < c0 + w; c++) F[r * n + c] = 1; }
    fill(0, 0, 8, 8); fill(0, n - 8, 8, 8); fill(n - 8, 0, 8, 8);
    fill(6, 0, 1, n); fill(0, 6, n, 1);
    pos.forEach(function (r, a) {
      pos.forEach(function (c, b) {
        if ((a === 0 && b === 0) || (a === 0 && b === last) || (a === last && b === 0)) return;   // under a finder
        fill(r - 2, c - 2, 5, 5);
      });
    });
    return F;
  }

  // np.rot90(M, k): k quarter turns counter-clockwise; returns the source index of every module
  function rotIndex(n, k) {
    var out = new Int32Array(n * n), e = n - 1;
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
      out[r * n + c] = k === 0 ? r * n + c : k === 1 ? c * n + (e - r) : k === 2 ? (e - r) * n + (e - c) : (e - c) * n + r;
    }
    return out;
  }

  // cell -> module of the original matrix, when the code is turned by k quarter turns
  function cellModules(view, n, k) {
    var src = rotIndex(n, k), out = new Int32Array(n * n);
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) out[cellOf(view, r, c, n)] = src[r * n + c];
    return out;
  }

  // turn each view so that its function patterns fall on the same cells as the top view's
  function alignRotations(n) {
    var F = functionMask(n), top = cellModules("T", n, 0), rots = {};
    VIEWS.forEach(function (v) {
      var best = -1;
      for (var k = 0; k < 4; k++) {
        var m = cellModules(v, n, k), score = 0;
        for (var i = 0; i < n * n; i++) if (F[m[i]] === F[top[i]]) score++;
        if (score > best) { best = score; rots[v] = k; }
      }
    });
    return rots;
  }

  // ------------------------------------------------------------ five texts -> matrices of one version
  /* encode(text, level, version) -> flat n*n matrix; version 0 asks for the smallest that fits.
     Returns the matrices at `version`, or at the largest version any text needs. */
  function matrices(texts, encode, level, version) {
    if (!texts || texts.length !== 5) throw new Error("TILE_NEEDS_FIVE");
    var Q = texts.map(function (t) { return encode(t, level, 0); });
    var need = Math.max.apply(null, Q.map(function (m) { return (Math.round(Math.sqrt(m.length)) - 17) / 4; }));
    if (version && version < need) throw new Error("TILE_VERSION_TOO_SMALL:" + need);
    var ver = version || need, n = 17 + 4 * ver;
    return Q.map(function (m, i) { return m.length === n * n ? m : encode(texts[i], level, ver); });
  }

  // ------------------------------------------------------------ geometry
  /* The tile is the same at every height within a band, so three X*X layers (index x*X+y) describe it:
     floor, wall (repeated `height` times) and cap. Below the floor lies a white base. */
  function buildLayers(dark, func, n, o) {
    var p = o.pitch, s = o.skin, b = o.border, X = (n + 2 * b) * p;
    var floor = new Uint8Array(X * X).fill(WHITE), wall = new Uint8Array(X * X), cap = new Uint8Array(X * X), i, j;
    function rect(A, x0, y0, w, d, col) { for (var x = x0; x < x0 + w; x++) A.fill(col, x * X + y0, x * X + y0 + d); }
    // cells sharing a wall or a post: a view votes when they all have one colour there; function patterns weigh more
    function vote(cells) {
      if (o.vote === false) return BLACK;
      var sb = 0, sw = 0, w = 1, q, k;
      for (k = 0; k < cells.length; k++) if (func[cells[k]]) w = o.funcWeight;
      for (q = 0; q < 5; q++) {
        var sum = 0;
        for (k = 0; k < cells.length; k++) sum += dark[q][cells[k]];
        if (sum === cells.length) sb += w; else if (sum === 0) sw += w;
      }
      return sw > sb ? WHITE : BLACK;      // ties go dark: dark lines are safer
    }
    function around(list) {
      var out = [];
      list.forEach(function (c) { if (c[0] >= 0 && c[0] < n && c[1] >= 0 && c[1] < n) out.push(c[0] * n + c[1]); });
      return out;
    }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      var x0 = (i + b) * p, y0 = (j + b) * p, cell = i * n + j;
      var col = function (q) { return dark[q][cell] ? BLACK : WHITE; };
      rect(floor, x0, y0, p, p, col(0));
      rect(wall, x0, y0, p, s, col(1));              // south wall faces north
      rect(wall, x0, y0 + p - s, p, s, col(3));
      rect(wall, x0, y0, s, p, col(2));              // west wall faces east
      rect(wall, x0 + p - s, y0, s, p, col(4));
    }
    var c;
    for (i = 0; i <= n; i++) for (j = 0; j < n; j++) {
      c = vote(around([[i - 1, j], [i, j]]));
      if (i < n) rect(cap, (i + b) * p, (j + b) * p, s, p, c);
      if (i > 0) rect(cap, (i + b) * p - s, (j + b) * p, s, p, c);
    }
    for (i = 0; i < n; i++) for (j = 0; j <= n; j++) {
      c = vote(around([[i, j - 1], [i, j]]));
      if (j < n) rect(cap, (i + b) * p, (j + b) * p, p, s, c);
      if (j > 0) rect(cap, (i + b) * p, (j + b) * p - s, p, s, c);
    }
    for (i = 0; i <= n; i++) for (j = 0; j <= n; j++) {      // posts where walls cross
      c = vote(around([[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]));
      for (var x = (i + b) * p - s; x < (i + b) * p + s; x++) for (var y = (j + b) * p - s; y < (j + b) * p + s; y++) {
        if (x >= 0 && x < X && y >= 0 && y < X && wall[x * X + y]) { wall[x * X + y] = c; cap[x * X + y] = c; }
      }
    }
    return {X: X, floor: floor, wall: wall, cap: cap};
  }

  // z extent of each band, the base at the bottom
  function bands(L, o) {
    var out = [], z = 0;
    if (o.base) { out.push({z0: 0, z1: o.base, A: null}); z = o.base; }
    out.push({z0: z, z1: z + 1, A: L.floor}, {z0: z + 1, z1: z + 1 + o.height, A: L.wall}, {z0: z + 1 + o.height, z1: z + 2 + o.height, A: L.cap});
    return out;
  }

  /* boxes_from_mask on one colour: cover it with boxes grown along x, then y, then z. Working on bands instead of
     single voxels in z gives the same boxes. Returns flat [x0, y0, z0, x1, y1, z1, ...] in voxels. */
  function boxes(L, B, colour) {
    var X = L.X, K = B.length, M = new Uint8Array(X * X * K), out = [], x, y, k, a, b;
    for (k = 0; k < K; k++) for (a = 0; a < X * X; a++) if ((B[k].A ? B[k].A[a] : WHITE) === colour) M[a * K + k] = 1;
    for (x = 0; x < X; x++) for (y = 0; y < X; y++) for (k = 0; k < K; k++) {
      if (!M[(x * X + y) * K + k]) continue;
      var x1 = x + 1, y1 = y + 1, k1 = k + 1, full = true;
      while (x1 < X && M[(x1 * X + y) * K + k]) x1++;
      while (y1 < X) {
        for (a = x; a < x1 && full; a++) if (!M[(a * X + y1) * K + k]) full = false;
        if (!full) break;
        y1++;
      }
      full = true;
      while (k1 < K) {
        for (a = x; a < x1 && full; a++) for (b = y; b < y1; b++) if (!M[(a * X + b) * K + k1]) { full = false; break; }
        if (!full) break;
        k1++;
      }
      for (a = x; a < x1; a++) for (b = y; b < y1; b++) M.fill(0, (a * X + b) * K + k, (a * X + b) * K + k1);
      out.push(x, y, B[k].z0, x1, y1, B[k1 - 1].z1);
    }
    return Int32Array.from(out);
  }

  // ------------------------------------------------------------ top-level
  function options(spec) {
    var o = {vote: spec.vote};
    Object.keys(DEFAULTS).forEach(function (k) { o[k] = spec[k] == null ? DEFAULTS[k] : spec[k]; });
    [["pitch", 3], ["height", 1], ["skin", 1], ["border", 0], ["base", 0]].forEach(function (q) {
      if (!Number.isInteger(o[q[0]]) || o[q[0]] < q[1]) throw new Error("TILE_BAD_PARAM:" + q[0]);
    });
    if (2 * o.skin >= o.pitch) throw new Error("TILE_BAD_PARAM:skin");
    if (!(o.moduleMm > 0)) throw new Error("TILE_BAD_PARAM:moduleMm");
    if (!(o.layerMm > 0)) throw new Error("TILE_BAD_PARAM:layerMm");
    return o;
  }

  /* spec: {qr: five Uint8Array n*n in the order T N E S W, all of one version, or
            texts: five strings + encode(text, level, version) [+ level, version],
            links: strings kept with the result (default: texts),
            pitch, height, skin, border (modules), base: whole voxels except border; moduleMm, layerMm: mm,
            align, vote: false turns the step off; funcWeight} */
  function generate(spec) {
    var t0 = Date.now(), o = options(spec);
    var Q = spec.qr || matrices(spec.texts, spec.encode, spec.level || "H", spec.version);
    if (Q.length !== 5) throw new Error("TILE_NEEDS_FIVE");
    var n = Math.round(Math.sqrt(Q[0].length)), version = (n - 17) / 4;
    if (!Number.isInteger(version) || version < 1 || version > 40) throw new Error("TILE_BAD_MATRIX");
    Q.forEach(function (m) { if (m.length !== n * n) throw new Error("TILE_VERSIONS_DIFFER"); });
    var links = spec.links || spec.texts || ["", "", "", "", ""];
    var rots = spec.align === false ? {T: 0, N: 0, E: 0, S: 0, W: 0} : alignRotations(n);
    var F = functionMask(n), views = {}, func = new Uint8Array(n * n);
    var dark = VIEWS.map(function (v, q) {
      var m = cellModules(v, n, rots[v]), d = new Uint8Array(n * n);
      for (var i = 0; i < n * n; i++) d[i] = Q[q][m[i]] ? 1 : 0;
      views[v] = {link: links[q], azimuth: AZ[v], elevation: EL[v], rotation: rots[v], cellModule: m, cellDark: d};
      return d;
    });
    for (var i = 0; i < n * n; i++) func[i] = F[views.T.cellModule[i]];
    var L = buildLayers(dark, func, n, o), B = bands(L, o), X = L.X, Z = B[B.length - 1].z1, vox = o.moduleMm / o.pitch;
    var white = boxes(L, B, WHITE), black = boxes(L, B, BLACK), count = [0, 0, 0];
    B.forEach(function (d) {
      for (var a = 0; a < X * X; a++) count[d.A ? d.A[a] : WHITE] += d.z1 - d.z0;
    });
    var cm3 = vox * vox * vox / 1000;
    return {n: n, version: version, params: o, vox: vox, dims: [X, X, Z],
            layers: {floor: L.floor, wall: L.wall, cap: L.cap}, white: white, black: black, views: views, funcCell: func,
            stats: {sizeMm: [X * vox, X * vox, Z * vox], layers: Math.ceil(Z * vox / o.layerMm - 1e-9), skinMm: o.skin * vox,
                    whiteCm3: count[WHITE] * cm3, blackCm3: count[BLACK] * cm3, whiteBoxes: white.length / 6, blackBoxes: black.length / 6},
            ms: Date.now() - t0};
  }

  // every voxel, index (x*X + y)*Z + z; without the base this is build_tile2's array
  function voxels(r, withBase) {
    var X = r.dims[0], B = bands({floor: r.layers.floor, wall: r.layers.wall, cap: r.layers.cap}, r.params);
    var skip = withBase === false ? r.params.base : 0, Z = r.dims[2] - skip, G = new Uint8Array(X * X * Z);
    B.forEach(function (d) {
      if (d.z1 <= skip) return;
      for (var a = 0; a < X * X; a++) G.fill(d.A ? d.A[a] : WHITE, a * Z + d.z0 - skip, a * Z + d.z1 - skip);
    });
    return G;
  }

  // the shape of apps/web/src/data/tile.json; its vox is always for 5 mm modules, the app scales from there
  function toTileData(r) {
    var links = {};
    VIEWS.forEach(function (v) { links[v] = r.views[v].link; });
    return {vox: 5 / r.params.pitch, dims: r.dims.slice(), white: Array.from(r.white), black: Array.from(r.black), links: links};
  }

  return {setTables: setTables, VIEWS: VIEWS, DEFAULTS: DEFAULTS, cellOf: cellOf, functionMask: functionMask,
          alignRotations: alignRotations, matrices: matrices, generate: generate, voxels: voxels, toTileData: toTileData};
})();
if (typeof module !== "undefined") module.exports = QQR;

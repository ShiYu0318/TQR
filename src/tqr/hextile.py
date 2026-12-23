"""
Seven-view tile: one QR code from straight above and six from the sides, 60 degrees apart.

Hexagonal cells normally sit on a staggered lattice, which a QR grid does not fit. The cell used here is a stretched
hexagon with two long and one short pair of walls. Its walls still face six directions exactly 60 degrees apart, but
copies of it fill the plane on a SQUARE lattice, so module (row, column) of every code is one cell.

  floor of a cell                     -> top code
  wall whose face points at a viewer  -> that viewer's code

A side viewer also sees the two walls next to "their" wall, at half width. For the two views that own a short wall
that would drown the right colour, so each long wall gives a strip at the end next to the short wall to that view.
All seven codes use one version, error correction level and mask and one placement, so finder, timing, alignment
and format modules agree in every view and only data modules compete.

World axes: x = east, y = north, z = up. Lengths are in modules. Azimuths are compass bearings of the viewer.
"""
import math
import numpy as np
import manifold3d as mf
import trimesh
from PIL import Image, ImageFilter
from .egg2 import to_cells
from .eggcrate import BLACK, EMPTY, WHITE, read
from .export_manifold import weld_float32
from .qr3 import qr_matrix

AZIMUTHS = (15, 75, 135, 195, 255, 315)
TOP = 6                   # view index of the floor; views 0..5 follow AZIMUTHS
BORDER = 4                # quiet zone; its inner ring is a solid white rim as high as the walls
SKIN = 1 / 12             # thickness of one coloured wall skin (a wall between two cells is two skins)
STRIP = 0.25              # length of long wall given to the neighbouring short wall's view
HEIGHT = 1.2              # wall height above the floor, including the cap
CAP = 1 / 12              # thickness of the cap layer
RASTER = 32               # samples per module for rendering

_A = (1 - 1 / math.sqrt(3)) / 2
_EDGES = np.array([(1 - _A, -_A), (_A, _A), (-_A, 1 - _A)])
VERTS = np.cumsum(np.concatenate([[(0, 0)], _EDGES, -_EDGES[:2]]), axis=0)
VERTS = VERTS - VERTS.mean(0)                                 # counter-clockwise, centred on the cell
_SIDE = np.roll(VERTS, -1, 0) - VERTS
_LEN = np.hypot(*_SIDE.T)
_ALONG = _SIDE / _LEN[:, None]
NORMALS = np.stack([-_ALONG[:, 1], _ALONG[:, 0]], 1)          # into the cell, towards the viewer of that wall
WALL_VIEW = [AZIMUTHS.index(round(90 - math.degrees(math.atan2(y, x))) % 360) for x, y in NORMALS]
NEIGHBOUR = np.round(VERTS + np.roll(VERTS, -1, 0)).astype(int)
_SHORT = (1, 4)


class HexTile:
    """cells[i, j, view]: True = black, i to the east, j to the north. caps[i, j, wall] likewise."""

    def __init__(self, codes, height=HEIGHT, skin=SKIN, strip=STRIP):
        self.codes, self.height, self.skin, self.strip = codes, height, skin, strip
        self.cells = np.stack([to_cells(np.asarray(q, bool), "T") for q in codes], axis=2)
        self.n = self.cells.shape[0]
        self.size = self.n + 2 * BORDER
        pad = np.pad(self.cells, ((1, 1), (1, 1), (0, 0)))
        self.caps = np.zeros((self.n, self.n, 6), bool)
        for w, (di, dj) in enumerate(NEIGHBOUR):
            other = np.roll(pad, (-di, -dj), (0, 1))[1:-1, 1:-1]
            black, white = (self.cells & other).sum(2), (~self.cells & ~other).sum(2)
            self.caps[:, :, w] = black >= white              # both cells of a wall agree, so the cap has one colour
        self.pieces = _skin_pieces(skin, strip)


def build(links, version=None, mask=2, **kw):
    """Tile for seven links: top first, then the viewers at AZIMUTHS."""
    if len(links) != 7:
        raise ValueError("a hex tile needs exactly seven links")
    if version is None:
        version = max((qr_matrix(u, mask=mask).shape[0] - 17) // 4 for u in links)
    codes = [qr_matrix(u, mask=mask, version=version) for u in links]
    if len({c.shape for c in codes}) > 1:
        raise ValueError("a link does not fit the requested QR version")
    return HexTile(codes[1:] + codes[:1], **kw)


# ---------------------------------------------------------------- cell geometry
def _skin_pieces(skin, strip):
    """[(wall, view, polygon)]: the skins of one cell, long walls split where the strip starts."""
    t = math.tan(math.pi / 6) * skin
    out = []
    for w in range(6):
        a, b, u, v = VERTS[w], VERTS[(w + 1) % 6], _ALONG[w], NORMALS[w] * skin
        inner_a, inner_b = a + u * t + v, b - u * t + v
        if w in _SHORT or strip <= 0:
            out.append((w, WALL_VIEW[w], np.array([a, b, inner_b, inner_a])))
        elif (w + 1) % 6 in _SHORT:
            cut = b - u * (strip + t)
            out.append((w, WALL_VIEW[w], np.array([a, cut, cut + v, inner_a])))
            out.append((w, WALL_VIEW[(w + 1) % 6], np.array([cut, b, inner_b, cut + v])))
        else:
            cut = a + u * (strip + t)
            out.append((w, WALL_VIEW[w], np.array([cut, b, inner_b, cut + v])))
            out.append((w, WALL_VIEW[w - 1], np.array([a, cut, cut + v, inner_a])))
    return out


def feature_sizes(module_mm, skin=SKIN, strip=STRIP):
    """Smallest printed features in mm."""
    t = math.tan(math.pi / 6) * skin
    short, long = _LEN.min(), _LEN.max()
    return {"skin": skin * module_mm, "wall": 2 * skin * module_mm, "short_wall_face": (short - 2 * t) * module_mm,
            "strip_face": strip * module_mm, "long_wall_rest": (long - strip - 2 * t) * module_mm,
            "opening": (min((-2 * VERTS[w] @ NORMALS[w]) for w in range(6)) - 2 * skin) * module_mm}


def _raster(tile, r=RASTER):
    """Per sample of the unit square around a lattice point: cell offset, wall (6 = floor) and view of the skin."""
    g = (np.arange(r) + 0.5) / r - 0.5
    P = np.stack(np.meshgrid(g, g, indexing="ij"), -1)
    best = np.full((r, r), -np.inf)
    lab = np.zeros((r, r, 4), int)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            q = P - (di, dj)
            d = np.stack([(q - VERTS[w]) @ NORMALS[w] for w in range(6)], -1)
            w, depth = d.argmin(-1), d.min(-1)
            view = np.array(WALL_VIEW)[w]
            for s in _SHORT:
                for k, corner in ((s - 1, s), ((s + 1) % 6, (s + 1) % 6)):
                    along = np.abs((q - VERTS[corner]) @ _ALONG[k])
                    view[(w == k) & (along < tile.strip + math.tan(math.pi / 6) * tile.skin) & (tile.strip > 0)] = WALL_VIEW[s]
            hit = depth > best
            best[hit] = depth[hit]
            floor = depth >= tile.skin
            lab[hit] = np.stack([np.full((r, r), di), np.full((r, r), dj), np.where(floor, 6, w), np.where(floor, TOP, view)], -1)[hit]
    return lab


def height_map(tile, r=RASTER):
    """Full-tile raster [x, y]: (wall index with 6 = flat and 7 = rim, side colour, cap colour), True = black."""
    lab = np.tile(_raster(tile, r), (tile.size, tile.size, 1))
    m = np.arange(tile.size * r) // r - BORDER
    i, j = m[:, None] + lab[..., 0], m[None, :] + lab[..., 1]
    ring = np.maximum(np.maximum(-i, i - tile.n + 1), np.maximum(-j, j - tile.n + 1))   # 0 or less = inside the code
    inside = ring <= 0
    ci, cj = np.clip(i, 0, tile.n - 1), np.clip(j, 0, tile.n - 1)
    wall = np.where(inside, lab[..., 2], np.where(ring == 1, 7, 6))
    side = inside & tile.cells[ci, cj, lab[..., 3]]
    cap = inside & (lab[..., 2] < 6) & tile.caps[ci, cj, np.minimum(lab[..., 2], 5)]
    return wall, side, cap


def to_voxels(tile, p=24):
    """Voxel model with the egg-crate colour codes, for tqr.egg2.render2."""
    wall, side, cap = height_map(tile, p)
    solid = wall != 6
    h, top = round((tile.height - CAP) * p), round(CAP * p)
    G = np.full(wall.shape + (1 + h + top,), EMPTY, np.uint8)
    G[:, :, 0] = np.where(side & ~solid, BLACK, WHITE)
    G[:, :, 1:h + 1] = np.where(solid, np.where(side, BLACK, WHITE), EMPTY)[..., None]
    G[:, :, h + 1:] = np.where(solid, np.where(cap, BLACK, WHITE), EMPTY)[..., None]
    return G


# ---------------------------------------------------------------- simulated photo
def render(tile, az, el, dist=60, res=600, light="mixed", blur=0.8, noise=6, seed=0, maps=None):
    """Pinhole photo from compass bearing az and elevation el, dist modules away. Same shading as egg2.render2."""
    wall, side, cap = maps or height_map(tile)
    r, X, H = wall.shape[0] // tile.size, tile.size, tile.height
    a, e = math.radians(az), math.radians(el)
    back = np.array([math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)])
    right = np.array([-math.cos(a), math.sin(a), 0.0])
    if el >= 89.9:
        back, right = np.array([0, 0, 1.0]), np.array([1.0, 0, 0])
    up = np.cross(back, right)
    cam = np.array([X / 2, X / 2, H / 2]) + dist * back
    half = 0.75 * X * (abs(right[0]) + abs(right[1])) / dist
    s = (np.arange(res) + 0.5) / res * 2 * half - half
    D = (-back + s[None, :, None] * right - s[:, None, None] * up).reshape(-1, 3)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    P = cam + D * ((H - cam[2]) / D[:, 2])[:, None]            # where each ray enters the slab
    flat = np.hypot(D[:, 0], D[:, 1])
    step = np.minimum(0.75 / r / np.maximum(flat, 1e-9), H / 8 / -D[:, 2])
    out = np.full(res * res, 0.82)
    colour, normal = np.zeros(res * res, bool), np.zeros((res * res, 3))
    half_code = tile.n / 2 + 2                                # beyond this box around the centre there is only plate
    into, out_of = P[:, :2] - X / 2, P[:, :2] - X / 2 - D[:, :2] * (H / D[:, 2])[:, None]
    plain = ((np.minimum(into, out_of) > half_code) | (np.maximum(into, out_of) < -half_code)).any(1)
    P[plain] += D[plain] * (-H / D[plain, 2])[:, None]
    P[plain, 2] = 0
    live, first = np.arange(res * res), True
    done = []
    while len(live):
        Q = P[live]
        ground = Q[:, 2] <= 0
        I = np.floor(Q[:, :2] * r).astype(int)
        on = ((I >= 0) & (I < X * r)).all(1)
        x, y = np.clip(I, 0, X * r - 1).T
        w = np.where(on, wall[x, y], 6)
        hit = on & (w != 6)
        k = live[hit]
        colour[k] = np.where(Q[hit, 2] > H - CAP, cap[x, y][hit], side[x, y][hit])
        if first:
            normal[k] = (0, 0, 1)
        else:
            towards = -D[k] * (1, 1, 0) / flat[k, None]
            normal[k] = np.where((w[hit] < 6)[:, None], np.c_[NORMALS, np.zeros(6)][w[hit] % 6], towards)
        g = live[on & ~hit & ground]
        colour[g], normal[g] = side[x, y][on & ~hit & ground], (0, 0, 1)
        done += [k, g]
        live = live[~hit & ~ground]
        P[live] += D[live] * step[live, None]
        first = False
    k = np.concatenate(done)
    N, d = normal[k], D[k]
    facing = -(N * d).sum(1)
    N, facing = N * np.where(facing < 0, -1, 1)[:, None], np.abs(facing)
    sun = np.array([0.3, 0.2, 1.0])
    sun = np.clip(N @ (sun / np.linalg.norm(sun)), 0, 1)
    shade = {"overhead": 0.45 + 0.55 * sun, "flash": 0.3 + 0.7 * facing}.get(light, 0.4 + 0.3 * sun + 0.3 * facing)
    out[k] = np.where(colour[k], 0.07, 0.92) * shade
    im = Image.fromarray((out.reshape(res, res) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(blur))
    img = np.asarray(im).astype(np.float32) + np.random.default_rng(seed).normal(0, noise, (res, res))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------- mesh export
def meshes(tile, module_mm=5.0, base_mm=1.25, floor_mm=0.42):
    """{"white": mesh, "black": mesh} in mm, sharing one origin. z = 0 is the bottom of the white base."""
    n, off = tile.n, BORDER + 0.5
    floor, side, cap, skins, rim = [], [], [], [], []
    for i in range(-1, n + 1):
        for j in range(-1, n + 1):
            at = np.array([i + off, j + off])
            if not (0 <= i < n and 0 <= j < n):
                rim.append((VERTS + at) * module_mm)
                continue
            if tile.cells[i, j, TOP]:
                floor.append((VERTS + at) * module_mm)
            for w, view, poly in tile.pieces:
                skins.append((poly + at) * module_mm)
                if tile.cells[i, j, view]:
                    side.append((poly + at) * module_mm)
                if tile.caps[i, j, w]:
                    cap.append((poly + at) * module_mm)
    z1, z2 = base_mm + floor_mm, base_mm + floor_mm + (tile.height - CAP) * module_mm
    z3 = base_mm + floor_mm + tile.height * module_mm

    def region(polys):
        return mf.CrossSection([p.tolist() for p in polys], mf.FillRule.NonZero) if polys else mf.CrossSection()

    plate = mf.CrossSection.square([tile.size * module_mm] * 2)
    f, s, c = region(floor), region(side), region(cap)
    solid = region(skins + rim)
    layers = {"black": [(f, base_mm, z1), (s, z1, z2), (c, z2, z3)],
              "white": [(plate, 0, base_mm), (plate - f, base_mm, z1), (solid - s, z1, z2), (solid - c, z2, z3)]}
    out = {}
    for name, parts in layers.items():
        for e in (2e-3, 5e-3, 1e-2):      # mm of overlap: fuses parts that only share an edge or a face;
            # each layer grows a little more than the last, or faces shared by two layers leave zero-area triangles
            body = mf.Manifold.batch_boolean(
                [mf.Manifold.extrude(a.offset(e * (1 + k / 4), mf.JoinType.Miter), hi - lo + 2 * e).translate([0, 0, lo - e])
                 for k, (a, lo, hi) in enumerate(parts) if not a.is_empty()], mf.OpType.Add).to_mesh()
            v, t, closed = weld_float32(np.asarray(body.vert_properties)[:, :3], np.asarray(body.tri_verts))
            if closed:
                break
        out[name] = trimesh.Trimesh(vertices=v, faces=t, process=False)
    return out


def make(links, module_mm=5.0, prefix="sevenview_tile", force=False):
    """Command-line entry: build, check every design view in simulation, write the two STLs if all of them read."""
    tile = build(links)
    maps, ok = height_map(tile), True
    for link, az, el in zip(links, (0,) + AZIMUTHS, (90,) + (45,) * 6):
        zb, zx = read(render(tile, az, el, res=900, blur=1.2, maps=maps))
        good = ({t for t, _ in zx} | set(zb)) == {link}
        ok &= good
        print("top" if el == 90 else f"side {az:3d} deg", "OK" if good else "FAILED")
    if not (ok or force):
        return False
    for name, mesh in meshes(tile, module_mm).items():
        mesh.export(f"{prefix}_{name}.stl")
        print(f"wrote {prefix}_{name}.stl")
    return ok

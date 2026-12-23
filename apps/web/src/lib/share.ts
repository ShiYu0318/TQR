// Share links, saved settings and settings files, all in one versioned format (v1). The hash is a bare token
// (#s1.<base64url JSON>) so it survives hosts that only keep plain #anchors.
import { live } from "@/three/live";
import { useStudio, type Content, type Design, type Look, type Model, type Shape } from "@/store";
import type { Level, Mode } from "@tqr/tri-core";
import { CONTENT_TYPES, type Values } from "./content";
import { LOGO_FONTS, type CenterLogo } from "./centerLogo";
import type { LogoKind } from "./sideLogo";
import { TILE_LIMITS, type TileDesign } from "./tile";
import { MAX_BASE } from "./redirect";
import { CASING_MM, PANEL_MM, PROCESS_IDS } from "./print";
import { msg } from "@/i18n/message";
import { BACKDROPS, GRADIENTS, PIECE_PALETTES, THEMES, type Colors } from "@/three/palette";

/** camera position of a shared view: azimuth and elevation in degrees, distance in cm */
export interface SharedView {
  az: number;
  el: number;
  cm: number;
}

export interface SavedState {
  v: 1;
  model: Model;
  mode: Mode;
  content: { t: string; f: Values }[];
  ec: Level;
  ver: string;
  logo: { k: LogoKind; txt: string; badge: boolean; lb: number };
  method: Design["method"];
  relaxed: boolean;
  budget: number;
  strut: number;
  look: Look;
  bg: string;
  floor: boolean;
  shape: Shape;
  theme: string;
  mod: Record<Model, number>;
  clogo: Omit<CenterLogo, "image"> & { img: { s: number; b: string } | null };
  colors: {
    model: string; finder: string; dark: string; light: string; base: string; bridge: string; strut: string; main: string;
    pal: string; fill: Colors["fill"]; grad: string; gradA: string; gradB: string; gradDir: Colors["gradDir"];
  };
  /** the five-view tile, when it is not the demo */
  tile?: { c: { t: string; f: Values }[]; ec: Level; ver: number; h: number; b: number };
  /** changeable links: on or off, and the site's address; left out while unused */
  fwd?: { on: boolean; b: string };
  /** how it is printed (absent in links from before this existed) */
  print?: { proc: string; stand?: boolean; slot?: boolean; panel?: number; casing?: boolean; wall?: number };
  /** where the camera looks from, when the link was shared with its view */
  view?: SharedView;
}

/** the settings on screen; with `withView`, also where the camera looks from */
export function getState(withView = false): SavedState {
  const { model, design: d, look: l, moduleMm, camera, tile, print: p } = useStudio.getState(), c = l.colors, { image, ...clogo } = d.centerLogo;
  const view = withView ? { view: { az: +live.azimuth.toFixed(1), el: +live.elevation.toFixed(1), cm: Math.round(camera.distanceCm) } } : {};
  return {
    v: 1, model, mode: d.mode, content: d.content.map((x) => ({ t: x.type, f: x.fields })), ec: d.level, ver: String(d.version),
    logo: { k: d.sideLogo.kind, txt: d.sideLogo.text, badge: d.sideLogo.badge, lb: d.sideLogo.budget },
    method: d.method, relaxed: d.relaxed, budget: d.budget, strut: d.strut, look: l.look, bg: l.backdrop, floor: l.floor, shape: l.shape,
    theme: l.theme, mod: { ...moduleMm },
    print: { proc: p.process, stand: p.stand, slot: p.slot, panel: p.panelMm, casing: p.casing, wall: p.casingMm },
    clogo: { ...clogo, views: [...clogo.views], img: image ? { s: image.size, b: image.bits.join("") } : null },
    colors: {
      model: c.model, finder: c.finder, dark: c.dark, light: c.light, base: c.base, bridge: c.bridge, strut: c.strut, main: c.main,
      pal: c.palette, fill: c.fill, grad: c.gradient, gradA: c.gradA, gradB: c.gradB, gradDir: c.gradDir,
    },
    ...packTile(tile.design),
    ...(d.redirect.on || d.redirect.base ? { fwd: { on: d.redirect.on, b: d.redirect.base } } : {}),
    ...view,
  };
}

const packTile = (d: TileDesign): Pick<SavedState, "tile"> =>
  JSON.stringify(d) === JSON.stringify(useStudio.getInitialState().tile.design)
    ? {}
    : { tile: { c: d.content.map((x) => ({ t: x.type, f: x.fields })), ec: d.level, ver: d.version, h: d.height, b: d.border } };

const HEX = /^#[0-9a-f]{6}$/i;
const oneOf = <T>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback);
const num = (v: unknown, lo: number, hi: number, fallback: number) => (typeof v === "number" && v >= lo && v <= hi ? v : fallback);
const int = (v: unknown, lo: number, hi: number, fallback: number) => (Number.isInteger(v) ? num(v, lo, hi, fallback) : fallback);
const str = (v: unknown, fallback: string) => (typeof v === "string" ? v : fallback);
const keyOf = (v: unknown, table: object, fallback: string) => (typeof v === "string" && Object.hasOwn(table, v) ? v : fallback);
/** a nested object of the settings, or {} for anything else: every field in it is checked on its own */
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** one view's content with only the fields its type has, or null when the type is unknown */
function readContent(v: unknown): Content | null {
  const { t: type, f } = obj(v), given = obj(f), fields: Values = {};
  if (typeof type !== "string" || !Object.hasOwn(CONTENT_TYPES, type)) return null;
  for (const d of CONTENT_TYPES[type].fields) {
    const x = given[d.key];
    if (d.kind === "check" ? typeof x === "boolean" : typeof x === "string" && (!d.options || d.options.some(([o]) => o === x))) fields[d.key] = x as string | boolean;
  }
  return { type, fields };
}

const MAX_IMAGE = 64; // side of an uploaded logo's grid; the app makes 32

function readImage(v: unknown): CenterLogo["image"] {
  const { s, b } = obj(v), size = int(s, 1, MAX_IMAGE, 0);
  return size && typeof b === "string" && b.length === size * size && /^[01]+$/.test(b) ? { size, bits: b.split("").map(Number) } : null;
}

/**
 * Apply saved settings. They may come from anyone, so every value is checked; anything missing or wrong gets the value of
 * the initial design (never the one on screen; only the backdrop and floor, which belong to the viewer, stay).
 * Throws on something that is not v1 settings.
 */
export function setState(saved: Partial<SavedState> | null | undefined) {
  const s = obj(saved);
  if (s.v !== 1 || !Array.isArray(s.content)) throw new Error("bad settings");
  const st = useStudio.getState(), start = useStudio.getInitialState(), d = start.design, l = start.look;
  const content = d.content.map((c, i) => readContent((s.content as unknown[])[i]) ?? c) as Design["content"];
  const lg = obj(s.logo), L = obj(s.clogo), sc = obj(s.colors), mod = obj(s.mod), fwd = obj(s.fwd), pr = obj(s.print);
  const design: Design = {
    content,
    mode: oneOf(s.mode, ["3qr", "2qr_wall", "2qr_logo"] as Mode[], d.mode),
    level: oneOf(s.ec, ["L", "M", "Q", "H"] as Level[], d.level),
    version: int(typeof s.ver === "string" && s.ver ? Number(s.ver) : s.ver, 0, 10, d.version),
    method: oneOf(s.method, ["bridge+strut", "bridge", "strut", "free", "dust"] as Design["method"][], d.method),
    relaxed: s.relaxed === true,
    budget: num(s.budget, 20, 100, d.budget),
    strut: num(s.strut, 10, 30, d.strut),
    sideLogo: {
      kind: oneOf(lg.k, ["heart", "star", "ring", "text"] as LogoKind[], d.sideLogo.kind),
      text: str(lg.txt, d.sideLogo.text),
      badge: typeof lg.badge === "boolean" ? lg.badge : d.sideLogo.badge,
      budget: num(lg.lb, 0, 30, d.sideLogo.budget),
    },
    centerLogo: {
      kind: oneOf(L.kind, ["none", "text", "image"] as CenterLogo["kind"][], d.centerLogo.kind),
      text: str(L.text, d.centerLogo.text),
      font: keyOf(L.font, LOGO_FONTS, d.centerLogo.font) as CenterLogo["font"],
      style: oneOf(L.style, ["box", "bar", "outline", "clear"] as CenterLogo["style"][], d.centerLogo.style),
      size: int(L.size, 1, 99, d.centerLogo.size),
      margin: int(L.margin, 0, 10, d.centerLogo.margin),
      dx: int(L.dx, -99, 99, d.centerLogo.dx),
      dy: int(L.dy, -99, 99, d.centerLogo.dy),
      views: Array.isArray(L.views) ? [0, 1, 2].filter((v) => (L.views as unknown[]).includes(v)) : d.centerLogo.views,
      image: readImage(L.img),
    },
    redirect: { on: fwd.on === true, base: str(fwd.b, d.redirect.base).slice(0, MAX_BASE) },
  };
  const q = obj(s.tile), q0 = start.tile.design, qc = Array.isArray(q.c) ? q.c : [];
  const tile: TileDesign = {
    content: q0.content.map((c, i) => readContent(qc[i]) ?? c),
    level: oneOf(q.ec, ["L", "M", "Q", "H"] as Level[], q0.level),
    version: int(q.ver, 0, TILE_LIMITS.version, q0.version),
    height: int(q.h, ...TILE_LIMITS.height, q0.height),
    border: int(q.b, ...TILE_LIMITS.border, q0.border),
  };
  const colors: Colors = { ...l.colors };
  (["model", "finder", "dark", "light", "base", "bridge", "strut", "main", "gradA", "gradB"] as const).forEach((k) => {
    const c = sc[k];
    if (typeof c === "string" && HEX.test(c)) colors[k] = c;
  });
  colors.palette = keyOf(sc.pal, PIECE_PALETTES, colors.palette);
  colors.fill = oneOf(sc.fill, ["solid", "gradient"] as Colors["fill"][], colors.fill);
  colors.gradient = sc.grad === "custom" ? "custom" : keyOf(sc.grad, GRADIENTS, colors.gradient);
  colors.gradDir = oneOf(sc.gradDir, ["up", "lr", "fb", "diag"] as Colors["gradDir"][], colors.gradDir);
  st.setDesign(design);
  st.setTile({ design: tile, typed: start.tile.typed });
  useStudio.setState({ typed: start.typed }); // what was typed belongs to the design being replaced
  st.setLook({
    colors,
    look: oneOf(s.look, ["sil", "real", "solid", "pieces"] as Look[], l.look),
    shape: oneOf(s.shape, ["cube", "rounded", "cylinder", "sphere"] as Shape[], l.shape),
    theme: s.theme === "custom" ? "custom" : keyOf(s.theme, THEMES, l.theme),
    backdrop: keyOf(s.bg, BACKDROPS, st.look.backdrop),
    floor: typeof s.floor === "boolean" ? s.floor : st.look.floor,
  });
  (["sil", "tile"] as Model[]).forEach((k) => st.setModuleMm(k, num(mod[k], 1, 20, start.moduleMm[k])));
  st.setPrint({
    process: oneOf(pr.proc, PROCESS_IDS, start.print.process),
    stand: pr.stand === true,
    slot: pr.slot === true,
    panelMm: num(pr.panel, ...PANEL_MM, start.print.panelMm),
    casing: pr.casing === true,
    casingMm: num(pr.wall, ...CASING_MM, start.print.casingMm),
  });
  const model = oneOf(s.model, ["sil", "tile"] as Model[], start.model);
  if (model !== st.model) st.setModel(model);
  const { az, el, cm } = obj(s.view);
  pendingView = [az, el, cm].every(Number.isFinite)
    ? { az: (((az as number) % 360) + 360) % 360, el: Math.max(-90, Math.min(90, el as number)), cm: Math.max(10, Math.min(20000, cm as number)) }
    : null;
}

// a view that arrived with the settings, used once when the model is framed
let pendingView: SharedView | null = null;
export function takePendingView(): SharedView | null {
  const v = pendingView;
  pendingView = null;
  return v;
}

const b64url = (bytes: Uint8Array) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0));

/** a design is a few kB of JSON; anything far beyond that is not one, whatever a link claims */
export const MAX_STATE_BYTES = 64 * 1024;
const MAX_TOKEN = 3 + Math.ceil((MAX_STATE_BYTES * 4) / 3);

function parse(bytes: Uint8Array): SavedState {
  if (bytes.length > MAX_STATE_BYTES) throw new Error("share token too large");
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

export const encodeState = (s: SavedState) => "s1." + b64url(new TextEncoder().encode(JSON.stringify(s)));
export const decodeState = (tok: string): SavedState => parse(unb64url(tok.slice(3)));

// s2 links: the same JSON, deflated first, so a link is about half as long. s1 links still open.
async function squeeze(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer());
}

/** inflate, giving up as soon as the output passes the limit: a short token can hide gigabytes */
async function inflate(bytes: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_STATE_BYTES) {
      void reader.cancel().catch(() => {});
      throw new Error("share token too large");
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) out.set(p, at), (at += p.length);
  return out;
}

export async function encodeShare(s: SavedState): Promise<string> {
  if (typeof CompressionStream === "undefined") return encodeState(s);
  return "s2." + b64url(await squeeze(new TextEncoder().encode(JSON.stringify(s))));
}

export async function decodeShare(token: string): Promise<SavedState> {
  if (token.length > MAX_TOKEN) throw new Error("share token too large");
  if (token.startsWith("s1.")) return decodeState(token);
  if (token.startsWith("s2.")) return parse(await inflate(unb64url(token.slice(3))));
  throw new Error("not a share token");
}

/**
 * What a link carries: the model on screen. The other model's texts stay behind, since the sender does not see them (they
 * may hold a password) and the receiver starts from the defaults there.
 */
export function sharedState(withView = false): SavedState {
  const { tile, ...s } = getState(withView);
  if (s.model === "sil") return s;
  const content = useStudio.getInitialState().design.content.map((x) => ({ t: x.type, f: x.fields }));
  return { ...s, content, ...(tile && { tile }) };
}

/** a link to this page that opens the model on screen (and the camera view, with `withView`) */
export async function shareLink(withView = false): Promise<string> {
  return location.href.split("#")[0] + "#" + (await encodeShare(sharedState(withView)));
}

/**
 * Open the design in the address, if there is one; true when it was opened. It is a new design, not an edit of the saved
 * one that was open. A link that cannot be read changes nothing. Either way the page says so.
 */
export async function openSharedHash(): Promise<boolean> {
  const h = location.hash.slice(1);
  if (!h.startsWith("s1.") && !h.startsWith("s2.")) return false;
  // applied once: later edits are the viewer's own draft, so a reload must not bring the link back
  try {
    history.replaceState(null, "", location.pathname + location.search);
  } catch {
    /* some hosts refuse; harmless */
  }
  try {
    setState(await decodeShare(h));
  } catch {
    useStudio.setState({ notice: msg("分享連結無法讀取，沒有套用任何設定。") });
    return false;
  }
  // storage still remembers the open design next to the draft until this one is edited (draft.ts)
  useStudio.setState({ openDesign: null, notice: msg("已套用分享連結的設定。") });
  return true;
}

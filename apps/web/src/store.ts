import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Level, Method, Mode, Result } from "@tqr/tri-core";
import { DEFAULT_COLORS, type Colors } from "@/three/palette";
import type { Values } from "@/lib/content";
import type { SideLogo } from "@/lib/sideLogo";
import type { CenterLogo } from "@/lib/centerLogo";
import type { Redirect } from "@/lib/redirect";
import { DEFAULT_PRINT, type PrintSettings } from "@/lib/print";
import { DEFAULT_CLIP, readClip, type ClipSettings } from "@/lib/clipSettings";
import { defaultLang, setLanguage } from "@/i18n";
import type { Message } from "@/i18n/message";
import { tileStart, type TileDesign, type TileState } from "@/lib/tile";

export type { Lang } from "@/i18n";
import type { Lang } from "@/i18n";
export type Model = "sil" | "tile";
export type Look = "sil" | "real" | "solid" | "pieces";
export type Shape = "cube" | "rounded" | "cylinder" | "sphere";

/** one view's content: a content type (url, wifi, vcard, ...) and its fields */
export interface Content {
  type: string;
  fields: Values;
}

export interface Design {
  mode: Mode;
  content: [Content, Content, Content];
  level: Level;
  /** 0 = the smallest version that fits */
  version: number;
  method: Method;
  relaxed: boolean;
  /** share of each block's capacity bridging may use, in % */
  budget: number;
  /** strut width as a share of a module, in % */
  strut: number;
  /** the side picture of "2 QR + logo" */
  sideLogo: SideLogo;
  /** a logo in the middle of the QR views */
  centerLogo: CenterLogo;
  /** encode short addresses on the visitor's site instead of the web addresses in `content` */
  redirect: Redirect;
}

export interface Look3D {
  look: Look;
  shape: Shape;
  theme: string;
  backdrop: string;
  floor: boolean;
  colors: Colors;
}

/** a one-off jump of the camera; id changes on every request so the rig reacts once */
export interface ViewRequest {
  azimuth: number;
  elevation: number;
  distanceCm?: number;
  id: number;
}

/** what the latest scan of the view read */
export interface Scan {
  /** false until the first scan has run */
  ready: boolean;
  text: string | null;
  /** the link of this model it matched, if any */
  key: string | null;
  /** why it did not read one of this model's links, and the values of its placeholders */
  reason: string;
  vars?: Record<string, number>;
  /** nothing is wrong: this is just no reading direction */
  turn?: boolean;
}

export interface Camera {
  distanceCm: number;
  /** "tour" faces each code in turn and waits there, at the pace of `clip` */
  spin: "v" | "h" | "free" | "tour" | null;
  /** degrees per second */
  spinSpeed: number;
}

interface State {
  lang: Lang;
  model: Model;
  /** which settings panels are open, by panel id; each visit starts with only the content panel open */
  panels: Record<string, boolean>;
  /** controls hidden from the 3D view */
  clean: boolean;
  /** the model fills the screen and tours its codes by itself (stage/DisplayMode) */
  display: boolean;
  design: Design;
  /** per view, what was typed into the content types it had before, so switching back brings it back */
  typed: Record<string, Values>[];
  /** the five-view tile: its settings, the model on screen and its generation */
  tile: TileState;
  look: Look3D;
  camera: Camera;
  result: Result | null;
  /** the text each generated view encodes */
  links: string[];
  /** the design the current result was generated from (the panels may have moved on since) */
  generatedWith: Design | null;
  /** physical module size in mm, per model */
  moduleMm: Record<Model, number>;
  /** printing process and the parts added for printing */
  print: PrintSettings;
  /** how animations and pictures for social media are made; remembered for this viewer */
  clip: ClipSettings;
  /** id of the saved design being edited, or null */
  openDesign: string | null;
  /** something the whole page has to say (a shared link opened, ...), shown until dismissed */
  notice: Message | null;
  /** loads the new version of the app that is ready, or null */
  update: (() => void) | null;
  viewRequest: ViewRequest;
  busy: boolean;
  /** when the current generation started (ms) */
  busySince: number;
  /** the design on screen would take long to generate and waits for the viewer to start it */
  ask: boolean;
  /** what the last generation has to say, if anything */
  message: Message | null;
  scan: Scan;
  /** links that have lit since the last reset, per model */
  found: Record<Model, string[]>;

  setLang(lang: Lang): void;
  setModel(model: Model): void;
  setPanel(id: string, open: boolean): void;
  setClean(clean: boolean): void;
  setDesign(patch: Partial<Design>): void;
  setContent(i: number, content: Content): void;
  setContentType(i: number, type: string): void;
  setTile(patch: Partial<TileState>): void;
  setTileDesign(patch: Partial<TileDesign>): void;
  setTileContentType(i: number, type: string): void;
  setLook(patch: Partial<Look3D>): void;
  setCamera(patch: Partial<Camera>): void;
  setModuleMm(model: Model, mm: number): void;
  setPrint(patch: Partial<PrintSettings>): void;
  setClip(patch: Partial<ClipSettings>): void;
  setResult(result: Result | null, links?: string[], design?: Design | null): void;
  requestView(azimuth: number, elevation: number, distanceCm?: number): void;
  setBusy(busy: boolean, message?: Message | null): void;
  setScan(scan: Scan): void;
  markFound(model: Model, key: string): void;
  resetFound(model: Model): void;
}

const url = (u: string): Content => ({ type: "url", fields: { url: u } });

export const useStudio = create<State>()(
  persist(
    (set) => ({
      lang: defaultLang(),
      model: "sil",
      panels: { content: true },
      clean: false,
      display: false,
      design: {
        mode: "3qr",
        content: [url("https://s.gd/aaa1"), url("https://s.gd/bbb2"), url("https://s.gd/ccc3")],
        level: "H",
        version: 0,
        method: "bridge+strut",
        relaxed: false,
        budget: 50,
        strut: 20,
        sideLogo: { kind: "heart", text: "NCU", badge: true, budget: 10 },
        centerLogo: { kind: "none", text: "QR", font: "sans", style: "outline", size: 9, margin: 1, dx: 0, dy: 0, views: [0, 1, 2], image: null },
        redirect: { on: false, base: "" },
      },
      typed: [{}, {}, {}],
      tile: tileStart(),
      look: { look: "sil", shape: "cube", theme: "custom", backdrop: "graphite", floor: true, colors: DEFAULT_COLORS },
      camera: { distanceCm: 600, spin: null, spinSpeed: 21 },
      result: null,
      links: [],
      generatedWith: null,
      moduleMm: { sil: 3, tile: 5 },
      print: DEFAULT_PRINT,
      clip: DEFAULT_CLIP,
      openDesign: null,
      notice: null,
      update: null,
      viewRequest: { azimuth: 180, elevation: 0, distanceCm: 600, id: 0 },
      busy: false,
      busySince: 0,
      ask: false,
      message: null,
      scan: { ready: false, text: null, key: null, reason: "" },
      found: { sil: [], tile: [] },

      setLang: (lang) => {
        setLanguage(lang);
        set({ lang });
      },
      setModel: (model) => set({ model }),
      setPanel: (id, open) => set((s) => ({ panels: { ...s.panels, [id]: open } })),
      setClean: (clean) => set({ clean }),
      setDesign: (patch) => set((s) => ({ design: { ...s.design, ...patch } })),
      setContent: (i, content) =>
        set((s) => {
          const next = [...s.design.content] as Design["content"];
          next[i] = content;
          return { design: { ...s.design, content: next } };
        }),
      setContentType: (i, type) =>
        set((s) => {
          const old = s.design.content[i];
          if (old.type === type) return s;
          const content = [...s.design.content] as Design["content"], typed = [...s.typed];
          content[i] = { type, fields: typed[i][type] ?? {} };
          typed[i] = { ...typed[i], [old.type]: old.fields };
          return { design: { ...s.design, content }, typed };
        }),
      setTile: (patch) => set((s) => ({ tile: { ...s.tile, ...patch } })),
      setTileDesign: (patch) => set((s) => ({ tile: { ...s.tile, design: { ...s.tile.design, ...patch } } })),
      setTileContentType: (i, type) =>
        set((s) => {
          const { design, typed } = s.tile, old = design.content[i];
          if (old.type === type) return s;
          const content = design.content.map((c, k) => (k === i ? { type, fields: typed[i][type] ?? {} } : c));
          return { tile: { ...s.tile, design: { ...design, content }, typed: typed.map((x, k) => (k === i ? { ...x, [old.type]: old.fields } : x)) } };
        }),
      setLook: (patch) => set((s) => ({ look: { ...s.look, ...patch } })),
      setCamera: (patch) => set((s) => ({ camera: { ...s.camera, ...patch } })),
      setModuleMm: (model, mm) => set((s) => ({ moduleMm: { ...s.moduleMm, [model]: Math.max(1, Math.min(20, mm)) } })),
      setPrint: (patch) => set((s) => ({ print: { ...s.print, ...patch } })),
      setClip: (patch) => set((s) => ({ clip: { ...s.clip, ...patch } })),
      setResult: (result, links = [], design = null) => set({ result, links, generatedWith: design, ask: false }),
      requestView: (azimuth, elevation, distanceCm) =>
        set((s) => ({ viewRequest: { azimuth, elevation, distanceCm, id: s.viewRequest.id + 1 } })),
      setBusy: (busy, message = null) => set({ busy, message, ask: false, ...(busy ? { busySince: Date.now() } : {}) }),
      setScan: (scan) => set({ scan }),
      markFound: (model, key) =>
        set((s) => (s.found[model].includes(key) ? s : { found: { ...s.found, [model]: [...s.found[model], key] } })),
      resetFound: (model) => set((s) => ({ found: { ...s.found, [model]: [] } })),
    }),
    {
      name: "tqr.studio",
      onRehydrateStorage: () => (s) => setLanguage(s?.lang ?? defaultLang()),
      // per-viewer conveniences only; the design itself travels in share links and saved files
      partialize: (s) => ({ lang: s.lang, clip: s.clip, look: { backdrop: s.look.backdrop, floor: s.look.floor } }),
      merge: (saved, current) => {
        // open panels saved by earlier versions are ignored: the page always opens with only the content panel open
        const { panels: _ignored, ...p } = (saved ?? {}) as Partial<State>;
        return { ...current, ...p, clip: readClip(p.clip), look: { ...current.look, ...(p.look ?? {}) } };
      },
    },
  ),
);

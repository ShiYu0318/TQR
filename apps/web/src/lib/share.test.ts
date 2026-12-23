// Share tokens must round-trip, and unknown or broken settings must not get in.
import { afterEach, describe, expect, it, vi } from "vitest";
import { useStudio } from "@/store";
import { decodeShare, decodeState, encodeShare, encodeState, getState, MAX_STATE_BYTES, openSharedHash, setState, sharedState, takePendingView } from "./share";

describe("share tokens", () => {
  it("round-trip the whole design, look and module sizes", () => {
    const st = useStudio.getState();
    st.setContent(1, { type: "wifi", fields: { ssid: "咖啡廳 Wi-Fi", pass: "p@ss", enc: "WPA" } });
    st.setDesign({ mode: "2qr_logo", level: "Q", version: 4, method: "strut", strut: 25, relaxed: true });
    st.setDesign({ centerLogo: { ...st.design.centerLogo, kind: "image", views: [1], image: { size: 3, bits: [1, 0, 1, 0, 1, 0, 1, 0, 1] } } });
    st.setLook({ look: "pieces", shape: "rounded", backdrop: "paper", floor: false, colors: { ...st.look.colors, palette: "neon", fill: "gradient", gradDir: "diag", model: "#123456" } });
    st.setModuleMm("sil", 4.5);
    st.setPrint({ process: "sla", stand: true, slot: true, panelMm: 8, casing: true, casingMm: 4.5 });
    const before = getState(), tok = encodeState(before);
    expect(tok.startsWith("s1.")).toBe(true);
    expect(tok).toMatch(/^s1\.[A-Za-z0-9_-]+$/);
    expect(decodeState(tok)).toEqual(before);
    // reset, then apply
    useStudio.setState(useStudio.getInitialState());
    expect(getState()).not.toEqual(before);
    setState(decodeState(tok));
    expect(getState()).toEqual(before);
  });
  it("rejects what is not v1 settings and replaces unknown values with the initial design's", () => {
    expect(() => setState(null)).toThrow();
    expect(() => setState({ v: 2 } as never)).toThrow();
    useStudio.setState(useStudio.getInitialState());
    const before = getState();
    // edits of the viewer must not show through
    useStudio.getState().setDesign({ level: "L", strut: 30, version: 9 });
    useStudio.getState().setContent(0, { type: "tel", fields: { num: "1" } });
    useStudio.getState().setModuleMm("sil", 9);
    setState({ v: 1, content: [{ t: "nope", f: {} }], mode: "5qr", ec: "X", bg: "nowhere", mod: { sil: 99, tile: 0 }, colors: { model: "red" } } as never);
    const after = getState();
    expect(after.content).toEqual(before.content);
    expect(after.mode).toBe("3qr");
    expect(after.ec).toBe(before.ec);
    expect(after.bg).toBe(before.bg);
    expect(after.mod).toEqual(before.mod);
    expect(after.colors.model).toBe(before.colors.model);
    expect(after).toEqual(before);
  });
  it("checks the type of every value", () => {
    useStudio.setState(useStudio.getInitialState());
    const before = getState();
    const bad = {
      v: 1, model: ["tile"], mode: {}, ec: 1, ver: "2.5", method: null, relaxed: "yes", budget: "80", strut: NaN, look: 3, bg: "constructor",
      theme: "toString", shape: [], mod: "x", colors: { model: ["#123456"], pal: "constructor", grad: "valueOf" }, floor: "no", view: { az: "0", el: null, cm: {} },
      content: [{ t: "constructor", f: {} }, null, 7],
      print: { proc: "constructor", stand: 1, slot: "yes", panel: "9", casing: null, wall: 99 },
      logo: { k: {}, txt: { a: 1 }, badge: "true", lb: "9" },
      clogo: { kind: "image", text: 5, font: "constructor", size: 9.5, margin: "1", dx: [], views: "012", img: { s: 32, b: "101" } },
    };
    setState(bad as never);
    const after = getState();
    expect({ ...after, clogo: { ...after.clogo, kind: "none" } }).toEqual(before);
    expect(takePendingView()).toBeNull();
  });
  it("keeps only the fields a content type has, with the right types", () => {
    setState({ v: 1, content: [{ t: "wifi", f: { ssid: "a", enc: "ROT13", pass: 5, hidden: "yes", extra: "x" } }, { t: "url", f: [] }, { t: "event", f: { title: "t", allday: true } }] } as never);
    expect(getState().content).toEqual([{ t: "wifi", f: { ssid: "a" } }, { t: "url", f: {} }, { t: "event", f: { title: "t", allday: true } }]);
  });
});

describe("the five-view tile's settings", () => {
  const own = () => {
    useStudio.setState(useStudio.getInitialState());
    const s = useStudio.getState(), content = [...s.tile.design.content];
    content[2] = { type: "wifi", fields: { ssid: "咖啡廳", enc: "WPA", pass: "p@ss" } };
    s.setTileDesign({ content, level: "Q", version: 5, height: 9, border: 5 });
    s.setModel("tile");
    return getState();
  };
  it("round-trip, and are left out while they are the demo's", async () => {
    useStudio.setState(useStudio.getInitialState());
    expect(getState().tile).toBeUndefined();
    const s = own();
    useStudio.setState(useStudio.getInitialState());
    setState(await decodeShare(await encodeShare(s)));
    expect(getState()).toEqual(s);
    expect(useStudio.getState().tile.design).toMatchObject({ level: "Q", version: 5, height: 9, border: 5 });
  });
  it("links from before they existed open with the demo", () => {
    const { tile: _tile, ...old } = own();
    setState(old);
    expect(useStudio.getState().tile.design).toEqual(useStudio.getInitialState().tile.design);
  });
  it("are checked like everything else", () => {
    const s = own();
    for (const tile of [7, null, [], { c: "x", ec: "Z", ver: 41, h: 500, b: -1 }, { c: [null, { t: "nope" }], ver: "3", h: 9.5, b: NaN }]) {
      setState({ ...s, tile } as never);
      expect(getState().tile).toBeUndefined();
    }
  });
  it("a link carries only the texts of the model it shows", () => {
    const s = own();
    useStudio.getState().setContent(0, { type: "text", fields: { text: "mine" } });
    expect(sharedState().tile).toEqual(s.tile);
    expect(JSON.stringify(sharedState())).not.toContain("mine");
    useStudio.getState().setModel("sil");
    expect(sharedState().tile).toBeUndefined();
    expect(JSON.stringify(sharedState())).toContain("mine");
  });
});

describe("short links (s2)", () => {
  it("round-trip, are shorter than s1, and s1 links still open", async () => {
    useStudio.setState(useStudio.getInitialState());
    const logo = { ...useStudio.getState().design.centerLogo, kind: "image" as const, image: { size: 32, bits: Array.from({ length: 1024 }, (_, i) => (i % 7 < 3 ? 1 : 0)) } };
    useStudio.getState().setDesign({ centerLogo: logo });
    const s = getState(), short = await encodeShare(s), long = encodeState(s);
    expect(short).toMatch(/^s2\.[A-Za-z0-9_-]+$/);
    expect(short.length).toBeLessThan(long.length / 2);
    expect(await decodeShare(short)).toEqual(s);
    expect(await decodeShare(long)).toEqual(s);
    await expect(decodeShare("s9.xyz")).rejects.toThrow();
  });
  it("carry the camera view when asked, used once and kept in range", () => {
    useStudio.getState().setCamera({ distanceCm: 420 });
    const s = getState(true);
    expect(s.view).toEqual({ az: 180, el: 0, cm: 420 });
    expect(getState().view).toBeUndefined();
    setState({ ...s, view: { az: -30, el: 120, cm: 5 } });
    expect(takePendingView()).toEqual({ az: 330, el: 90, cm: 10 });
    expect(takePendingView()).toBeNull();
    setState(getState()); // settings without a view leave none pending
    expect(takePendingView()).toBeNull();
  });
});

describe("tokens from strangers", () => {
  const deflate = async (text: string) => {
    const bytes = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer();
    return "s2." + Buffer.from(bytes).toString("base64url");
  };
  it("rejects malformed ones", async () => {
    for (const tok of ["s1.", "s1.!!!", "s1.AAAA", "s1._w", "s2.", "s2.AAAA", "s2." + "eJ".repeat(9)]) await expect(decodeShare(tok), tok).rejects.toThrow();
  });
  it("rejects oversized ones, also when only the inflated text is large", async () => {
    await expect(decodeShare("s1." + "A".repeat(100_000))).rejects.toThrow("too large");
    const bomb = await deflate(JSON.stringify({ v: 1, content: [], pad: "a".repeat(20 * MAX_STATE_BYTES) }));
    expect(bomb.length).toBeLessThan(5000);
    await expect(decodeShare(bomb)).rejects.toThrow("too large");
  });
  it("opens a link written by the first version", async () => {
    // an s1 token as shared before s2 existed, without the later fields
    const old = "s1." + Buffer.from(JSON.stringify({ v: 1, model: "sil", mode: "2qr_wall", content: [{ t: "url", f: { url: "https://例子.tw" } }, { t: "text", f: { text: "x" } }], ec: "Q", ver: "0" })).toString("base64url");
    setState(await decodeShare(old));
    expect(useStudio.getState().print).toEqual(useStudio.getInitialState().print);
    expect(getState()).toMatchObject({ mode: "2qr_wall", ec: "Q", content: [{ f: { url: "https://例子.tw" } }, { t: "text" }, { t: "url" }] });
  });
});

describe("opening the address", () => {
  afterEach(() => vi.unstubAllGlobals());
  const visit = (hash: string) => {
    vi.stubGlobal("location", { hash, pathname: "/", search: "", href: "http://x/" + hash });
    vi.stubGlobal("history", { replaceState: vi.fn() });
    return openSharedHash();
  };
  it("is a new design: the saved one that was open is let go", async () => {
    useStudio.setState({ ...useStudio.getInitialState(), openDesign: "mine" });
    useStudio.getState().setDesign({ level: "L" });
    expect(await visit("#" + encodeState({ ...getState(), ec: undefined } as never))).toBe(true);
    expect(useStudio.getState().openDesign).toBeNull();
    expect(getState().ec).toBe("H");
    expect(useStudio.getState().notice?.key).toContain("已套用");
  });
  it("a broken link changes nothing but says so", async () => {
    useStudio.setState({ ...useStudio.getInitialState(), openDesign: "mine" });
    useStudio.getState().setDesign({ level: "L" });
    const before = getState();
    expect(await visit("#s1.broken!")).toBe(false);
    expect(getState()).toEqual(before);
    expect(useStudio.getState().openDesign).toBe("mine");
    expect(useStudio.getState().notice?.key).toContain("無法讀取");
    expect(await visit("#panel")).toBe(false); // an ordinary anchor
  });
});

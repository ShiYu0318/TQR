// Changeable links: only http(s) gets forwarded, the pages escape everything, and the design keeps its contents.
import { beforeEach, describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { decodeShare, encodeShare, getState, setState } from "./share";
import { forwardPage, forwardTarget, forwardZip, readBase, readme, type Page } from "./redirect";
import { payload, prepare } from "./solve";
import { isStale } from "./stale";

const s = () => useStudio.getState();
const url = (u: string) => ({ type: "url", fields: { url: u } });
beforeEach(() => useStudio.setState(useStudio.getInitialState()));

describe("the base address", () => {
  it("is tidied, with https added when no scheme is given", () => {
    expect(readBase(" https://user.github.io/q/ ")).toBe("https://user.github.io/q");
    expect(readBase("user.github.io/q")).toBe("https://user.github.io/q");
    expect(readBase("http://localhost:8080/q")).toBe("http://localhost:8080/q");
    expect(readBase("example.com:8443")).toBe("https://example.com:8443");
  });
  it("is refused when no page can live below it", () => {
    for (const bad of ["", "javascript:alert(1)", "data:text/html,x", "ftp://a.b", "https://", "https://a.b/?q=1", "https://a.b/#x", "https://me:pw@a.b", "word", "https://a.b/" + "x".repeat(300)])
      expect(readBase(bad), bad).toBeNull();
  });
});

describe("what gets forwarded", () => {
  const base = "https://u.github.io/q";
  it("is web addresses only", () => {
    expect(forwardTarget("https://example.com/a?b=1&c=2", base)).toBe("https://example.com/a?b=1&c=2");
    for (const bad of ["javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,<script>", "tel:123", "WIFI:S:x;;", "plain words", ""]) expect(forwardTarget(bad, base), bad).toBeNull();
  });
  it("never a page to one of the pages, which would go round forever", () => {
    for (const loop of ["/a", "/a/", "/b/index.html", "/c?x=1"]) expect(forwardTarget(base + loop, base)).toBeNull();
    expect(forwardTarget(base + "/about", base)).toBe(base + "/about");
  });
});

describe("the design", () => {
  it("encodes short addresses while on and its own contents again when off", () => {
    s().setContent(0, url("https://example.com/a/very/long/address/that/needs/a/larger/code?with=parameters&and=more"));
    s().setContent(2, { type: "tel", fields: { num: "123" } });
    const before = prepare(s().design);
    s().setDesign({ redirect: { on: true, base: "https://u.github.io/q" } });
    const after = prepare(s().design);
    expect(after.links).toEqual(["https://u.github.io/q/a", "https://u.github.io/q/b", "tel:123"]);
    expect(after.spec.version).toBeLessThan(before.spec.version);
    s().setDesign({ redirect: { on: false, base: "https://u.github.io/q" } });
    expect(prepare(s().design).links).toEqual(before.links);
  });
  it("is not generated with the option on and no usable address", () => {
    s().setDesign({ redirect: { on: true, base: "javascript:alert(1)" } });
    expect(() => prepare(s().design)).toThrow(/網站網址/);
  });
  it("keeps the model when only what a short address opens changes", () => {
    s().setDesign({ redirect: { on: true, base: "https://u.github.io/q" } });
    const made = s().design;
    s().setContent(1, url("https://example.com/new"));
    expect(isStale(s().design, made)).toBe(false);
    s().setDesign({ redirect: { on: false, base: "https://u.github.io/q" } });
    expect(isStale(s().design, made)).toBe(true);
  });
  it("travels in share links, and older links open without it", async () => {
    expect(getState()).not.toHaveProperty("fwd");
    s().setDesign({ redirect: { on: true, base: "https://u.github.io/q" } });
    const saved = await decodeShare(await encodeShare(getState()));
    useStudio.setState(useStudio.getInitialState());
    setState(saved);
    expect(s().design.redirect).toEqual({ on: true, base: "https://u.github.io/q" });
    expect(payload(s().design, 0)).toBe("https://u.github.io/q/a");
    const { fwd: _fwd, ...old } = saved;
    setState(old);
    expect(s().design.redirect).toEqual({ on: false, base: "" });
    setState({ ...old, fwd: { on: "yes", b: 5 } } as never);
    expect(s().design.redirect).toEqual({ on: false, base: "" });
  });
});

describe("the files", () => {
  const page: Page = { view: 0, name: "Top", link: "https://u.github.io/q/a", target: "https://example.com/?a=1&b='\"><script>x</script>" };
  it("a page forwards without JavaScript and escapes the address", () => {
    const html = forwardPage(page.target, "en");
    expect(html).toContain('http-equiv="refresh" content="0; url=https://example.com/?a=1&#38;b=&#39;&#34;&#62;&#60;script');
    expect(html).not.toContain("<script");
  });
  it("the ZIP holds a page per address and the instructions", async () => {
    const text = new TextDecoder().decode(await forwardZip("https://u.github.io/q", [page, { ...page, view: 2 }], ["Front"], "en").arrayBuffer());
    expect(text).toContain("a/index.html");
    expect(text).toContain("c/index.html");
    expect(text).not.toContain("b/index.html");
    expect(text).toContain("README.txt");
    expect(readme("https://u.github.io/q", [page], ["Front"])).toContain("Front");
  });
});

import TRI, { type Certificate } from "@tqr/tri-core";
import { describe, expect, it } from "vitest";
import { useStudio } from "@/store";
import { setLanguage, t } from "@/i18n";
import { blockedModules, diagnose, nextCoverableVersion } from "./diagnose";
import { prepare } from "./solve";

const design = useStudio.getInitialState().design;

/** the default codes, with the front emptied until no cube can cover one dark format module of the top */
function blockedSpec() {
  const { spec } = prepare({ ...design, method: "dust" }), n = 17 + 4 * spec.version, { fclass } = TRI.structure(spec.version, "H");
  const p = spec.qr[0].findIndex((v, i) => !!v && fclass[i] === 5), x = (p / n) | 0, y = p % n, front = spec.qr[1].slice();
  for (let z = 0; z < n; z++) if (spec.qr[2][y * n + z]) front[x * n + z] = 0;
  return { ...spec, qr: [spec.qr[0], front, spec.qr[2]] };
}

describe("diagnose", () => {
  it("has nothing to say about views that pass", () => {
    const { spec } = prepare(design);
    expect(blockedModules(spec)).toHaveLength(3);
    const good = TRI.generate(spec);
    expect(diagnose(good, spec)).toHaveLength(good.evals.filter((e) => !e.ok).length);
  });
  it("names the pattern, and says when no cube can cover the module", () => {
    const spec = blockedSpec(), result = TRI.generate(spec), top = diagnose(result, spec).find((f) => f.view === 0)!;
    expect(blockedModules(spec)[0].blocked).toBeGreaterThan(0);
    expect(top.patterns[5]).toBeGreaterThan(0);
    expect(top).toMatchObject(blockedModules(spec)[0]);
    expect(top.impossible).toBeLessThanOrEqual(top.blocked);
    expect(Object.values(top.patterns).reduce((a, b) => a + b, 0)).toBe((result.evals[0] as Certificate).funcErrors);
  });
  it("finds a larger version whose patterns can all be covered", () => {
    const v = nextCoverableVersion(design, 3)!;
    expect(v).toBeGreaterThan(3);
    expect(blockedModules(prepare({ ...design, version: v }).spec)).toEqual(Array(3).fill({ blocked: 0, impossible: 0 }));
    expect(nextCoverableVersion(design, 10)).toBeNull();
  });
});

describe("English plurals", () => {
  it("one module, two modules", () => {
    setLanguage("en");
    const wrong = (count: number) => t("沒通過：圖案有 {count} 格不對", { count });
    expect(wrong(1)).toBe("Failed: 1 pattern module wrong");
    expect(wrong(2)).toBe("Failed: 2 pattern modules wrong");
    setLanguage("zh");
    expect(wrong(1)).toBe("沒通過：圖案有 1 格不對");
  });
});

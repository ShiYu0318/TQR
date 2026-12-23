import { describe, expect, it } from "vitest";
import { LibraryError, Notice } from "./errors";
import { errorText, meshSummary } from "./messages";

/** as Comlink rebuilds an error thrown in a worker */
const fromWorker = (e: Error) => Object.assign(new Error(e.message), { name: e.name });

describe("export errors", () => {
  const network = "無法載入網格函式庫";
  it("running out of memory is not a network problem", () => {
    for (const text of ["Array buffer allocation failed", "Failed to allocate memory", "Invalid typed array length: 9000000000", "Aborted(OOM). Build with -sASSERTIONS for more info.", "WebAssembly.Memory(): could not allocate memory", "std::bad_alloc"])
      expect(errorText(fromWorker(new RangeError(text)))).toMatch(/^記憶體不足/);
    expect(errorText(fromWorker(new LibraryError("WebAssembly.instantiate(): Out of memory")))).toMatch(/^記憶體不足/);
  });
  it("only a failed load asks for the network", () => {
    expect(errorText(fromWorker(new LibraryError("Failed to fetch dynamically imported module")))).toContain(network);
    expect(errorText(new Error("Failed to execute 'toBlob'"))).toBe("產生檔案失敗：Failed to execute 'toBlob'");
    expect(errorText(new Error("important failure in wasm\n at x"))).toBe("產生檔案失敗：important failure in wasm");
  });
  it("messages written for the user are shown as they are", () => {
    expect(errorText(new Notice("請先產生模型。"))).toBe("請先產生模型。");
    expect(errorText("text")).toBe("產生檔案失敗：text");
  });
});

describe("what was exported", () => {
  const file = { blob: new Blob([new Uint8Array(2048)]), triangles: 12, closed: true };
  it("says what the mesh holds", () => {
    expect(meshSummary("a.stl", { ...file, pieces: [1] })).toBe("已下載 a.stl：12 個三角形，約 2 KB。 網格封閉，是單一實體。");
    expect(meshSummary("a.stl", { ...file, pieces: [7] })).toContain("有 7 個互不相連的實體");
    expect(meshSummary("a.3mf", { ...file, pieces: [2, 3] })).toContain("分別有 2 + 3 個獨立實體");
    expect(meshSummary("a.stl", { ...file, pieces: [0], closed: false })).toContain("未封閉");
  });
});

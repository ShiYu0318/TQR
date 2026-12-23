import { describe, expect, it } from "vitest";
import { LibraryError, Notice, errorText } from "./errors";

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

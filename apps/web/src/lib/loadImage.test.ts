import { afterEach, expect, it, vi } from "vitest";
import { loadImage } from "./loadImage";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([
  ["resolves a readable picture", { width: 8, height: 8, ok: true }, true],
  ["rejects a file that does not decode", { width: 0, height: 0, ok: false }, false],
  ["rejects a picture without a size", { width: 0, height: 0, ok: true }, false],
])("%s and frees the URL", async (_, { width, height, ok }, good) => {
  vi.stubGlobal("Image", class {
    width = width;
    height = height;
    onload = () => {};
    onerror = () => {};
    set src(_: string) {
      queueMicrotask(() => (ok ? this.onload() : this.onerror()));
    }
  });
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const loading = loadImage(new Blob(["x"]));
  if (good) expect((await loading).width).toBe(8);
  else await expect(loading).rejects.toThrow();
  expect(revoke).toHaveBeenCalledWith("blob:x");
});

// The IndexedDB store against a small stand-in for the browser's: a write counts only once its transaction completes.
import { afterEach, describe, expect, it, vi } from "vitest";
import { openStore, type DesignRecord } from "./designStore";

type Handler = (() => void) | null;
const record = { id: "a", name: "a" } as DesignRecord;

/** `end` decides how a write transaction ends; `open` what the open request does */
function fakeIndexedDb({ open = "success", end = "complete" as "complete" | "abort" | "never" } = {}) {
  const log: string[] = [], db = {
    onversionchange: null as Handler,
    close: vi.fn(),
    transaction() {
      const tx = {
        error: end === "abort" ? new DOMException("full", "QuotaExceededError") : null, oncomplete: null as Handler, onabort: null as Handler,
        objectStore: () => ({ put: () => later(), delete: () => later() }),
      };
      const later = () => {
        const r = { onsuccess: null as Handler, onerror: null as Handler, result: "a" };
        queueMicrotask(() => {
          r.onsuccess?.(); // the request succeeds first either way
          log.push("request");
          setTimeout(() => {
            log.push(end);
            if (end === "complete") tx.oncomplete?.();
            if (end === "abort") tx.onabort?.();
          });
        });
        return r;
      };
      return tx;
    },
  };
  const request = { result: db, error: null, onsuccess: null as Handler, onerror: null as Handler, onblocked: null as Handler, onupgradeneeded: null as Handler };
  vi.stubGlobal("indexedDB", { open: () => (queueMicrotask(() => (open === "blocked" ? request.onblocked?.() : open === "error" ? request.onerror?.() : request.onsuccess?.())), request) });
  return { log, db, request };
}
afterEach(() => vi.unstubAllGlobals());

describe("IndexedDB store", () => {
  it("resolves a write when its transaction completes", async () => {
    const { log } = fakeIndexedDb(), store = await openStore();
    expect(store.durable).toBe(true);
    await store.put(record);
    expect(log).toEqual(["request", "complete"]);
  });
  it("reports a full disk, which only the transaction knows about", async () => {
    fakeIndexedDb({ end: "abort" });
    await expect((await openStore()).put(record)).rejects.toMatchObject({ name: "QuotaExceededError" });
  });
  it("falls back to memory when blocked, and closes the database if it opens after all", async () => {
    const { db, request } = fakeIndexedDb({ open: "blocked" }), store = await openStore();
    expect(store).toMatchObject({ durable: false, reason: "blocked" });
    await store.put(record);
    expect(await store.all()).toHaveLength(1);
    request.onsuccess?.();
    expect(db.close).toHaveBeenCalled();
  });
  it("falls back to memory when storage is refused", async () => {
    fakeIndexedDb({ open: "error" });
    expect(await openStore()).toMatchObject({ durable: false, reason: "refused" });
  });
  it("lets a newer version in another tab upgrade", async () => {
    const { db } = fakeIndexedDb();
    await openStore();
    db.onversionchange?.();
    expect(db.close).toHaveBeenCalled();
  });
});

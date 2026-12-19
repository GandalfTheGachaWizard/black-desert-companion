import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
vi.mock("@/services/http", () => ({ sendGarmoth: (...a: unknown[]) => send(...a) }));
const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
const { garmothApi, TOKEN_KEY } = await import("./account");

describe("garmothApi", () => {
  beforeEach(() => { store.clear(); store.set(TOKEN_KEY, "1|abcdefghijklmnopqrstuvwxyz"); send.mockReset(); });
  it("an empty 200 answer is fine (Garmoth's /builds/delete sends no body)", async () => {
    send.mockResolvedValue({ status: 200, body: "" });
    await expect(garmothApi("POST", "/crystals/builds/delete", { id: 1 })).resolves.toBeNull();
  });
  it("JSON answers are parsed", async () => {
    send.mockResolvedValue({ status: 200, body: '{"own":[]}' });
    await expect(garmothApi("GET", "/crystals/builds/u1")).resolves.toEqual({ own: [] });
  });
});

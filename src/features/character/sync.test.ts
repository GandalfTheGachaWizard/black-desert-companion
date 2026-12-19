import { describe, expect, it } from "vitest";
import { scrub } from "@/services/diagnostics";
import { normalizeToken, apiError } from "@/services/garmoth/account";
import { deletePreset, pushPreset, pushPresetOnce, type Api } from "./sync";
import { buffBody, crystalBody, type BuffPreset, type CrystalBuild } from "./logic";

/** In-memory stand-in for Garmoth's preset API (same routes and answers as api.garmoth.com/api/<kind>/builds). */
function fakeGarmoth(me = "u1") {
  const db: Record<string, any[]> = { crystals: [{ id: 77, name: "Grind", crystals: { 1: 15631 }, public: 1, user_id: 9 }], consumables: [] };
  let next = 100;
  const calls: string[] = [];
  const api: Api = async (method, path, body: any) => {
    calls.push(`${method} ${path}`);
    const [, kind, , rest] = path.split("/");
    const own = db[kind];
    if (method === "GET") return rest === me ? { own: structuredClone(own), other: [] } : { own: [], other: [] };
    if (rest === "create") own.push({ id: next++, name: body.name, [kind]: body[kind], public: 0, user_id: 9 });
    if (rest === "save") { const i = own.findIndex((x) => x.id === body.edit.id); if (i < 0) throw new Error("not found"); own[i] = body.edit; }
    if (rest === "delete") db[kind] = own.filter((x) => x.id !== body.id);
    return { own: structuredClone(db[kind]) };
  };
  return { api, db, calls };
}

const crystal = (p: Partial<CrystalBuild>): CrystalBuild => ({ id: "l:a", garmothId: null, owner: null, name: "Mine", crystals: { 1: 15286 }, synced: null, ...p });

describe("Garmoth login token", () => {
  it("accepts the cookie value as copied (URL-encoded, quoted, with or without 'Bearer')", () => {
    expect(normalizeToken(" 123%7CAbCdEf ")).toBe("123|AbCdEf");
    expect(normalizeToken('"Bearer 123|AbCdEf"')).toBe("123|AbCdEf");
    expect(normalizeToken("garmoth_token=123%7CAbCdEf")).toBe("123|AbCdEf");
    expect(normalizeToken("  ")).toBeNull();
  });
  it("refuses values with spaces or line breaks (they would end up as extra request headers)", () => {
    expect(normalizeToken("123|abc%0D%0AX-Evil: 1")).toBeNull();
    expect(normalizeToken("123|abc def")).toBeNull();
  });
  it("explains failures without echoing the token", () => {
    expect(apiError(401, "{}")).toMatch(/expired|wrong/i);
    expect(apiError(422, JSON.stringify({ error: "Build limit reached" }))).toBe("Garmoth: Build limit reached");
    expect(apiError(500, "<html>")).toBe("Garmoth answered HTTP 500");
  });
});

describe("saving presets to Garmoth", () => {
  it("a new crystal preset is created on Garmoth and linked to it", async () => {
    const g = fakeGarmoth();
    const r = await pushPreset("crystals", crystal({}), g.api, "u1");
    expect(r).toEqual({ garmothId: 100, owner: "u1", synced: crystalBody({ name: "Mine", crystals: { 1: 15286 } }) });
    expect(g.db.crystals.find((x) => x.id === 100)).toMatchObject({ name: "Mine", crystals: { 1: 15286 } });
  });

  it("an existing one is saved over Garmoth's copy, keeping the fields the app doesn't know", async () => {
    const g = fakeGarmoth();
    const r = await pushPreset("crystals", crystal({ id: "g:77", garmothId: 77, owner: "u1", name: "Grind 2", crystals: { 1: 15286, 2: 15631 } }), g.api, "u1");
    expect(r.garmothId).toBe(77);
    expect(g.db.crystals[0]).toEqual({ id: 77, name: "Grind 2", crystals: { 1: 15286, 2: 15631 }, public: 1, user_id: 9 });
  });

  it("one deleted on Garmoth meanwhile is created again", async () => {
    const g = fakeGarmoth();
    const r = await pushPreset("crystals", crystal({ id: "g:55", garmothId: 55, owner: "u1" }), g.api, "u1");
    expect(r.garmothId).toBe(100);
  });

  it("consumable presets use the same routes", async () => {
    const g = fakeGarmoth();
    const b: BuffPreset = { id: "l:b", garmothId: null, owner: null, name: "Food", consumables: [9692, 795], synced: null };
    const r = await pushPreset("consumables", b, g.api, "u1");
    expect(r).toEqual({ garmothId: 100, owner: "u1", synced: buffBody({ name: "Food", consumables: [9692, 795] }) });
    expect(g.calls).toContain("POST /consumables/builds/create");
  });

  it("refuses presets of another Garmoth account or read-only ones, without calling Garmoth", async () => {
    const g = fakeGarmoth();
    await expect(pushPreset("crystals", crystal({ garmothId: 5, owner: "u2" }), g.api, "u1")).rejects.toThrow(/another Garmoth account/);
    await expect(pushPreset("crystals", crystal({ readOnly: true }), g.api, "u1")).rejects.toThrow(/another Garmoth account/);
    expect(g.calls).toEqual([]);
  });

  it("saving the same new preset twice at once creates it only once", async () => {
    const g = fakeGarmoth();
    const b = crystal({});
    const [a1, a2] = await Promise.all([pushPresetOnce("crystals", b, g.api, "u1"), pushPresetOnce("crystals", b, g.api, "u1")]);
    expect(a1).toEqual(a2);
    expect(g.db.crystals.map((x) => x.id)).toEqual([77, 100]);
  });
  it("deleting removes it on Garmoth", async () => {
    const g = fakeGarmoth();
    await deletePreset("crystals", crystal({ garmothId: 77, owner: "u1" }), g.api, "u1");
    expect(g.db.crystals).toEqual([]);
  });
});

describe("the token never reaches logs or bug reports", () => {
  it("diagnostics mask Bearer headers, Garmoth tokens and the cookie", () => {
    const t = "123|AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(scrub(`Authorization: Bearer ${t}`)).not.toContain("AbCdEf");
    expect(scrub(`failed with ${t}`)).not.toContain("AbCdEf");
    expect(scrub("garmoth_token=123%7CAbCdEfGhIjKlMnOp; x=1")).not.toContain("AbCdEf");
    expect(scrub("HTTP 401 on /crystals/builds/save")).toBe("HTTP 401 on /crystals/builds/save");
  });
});

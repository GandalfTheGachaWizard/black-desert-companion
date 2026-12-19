import type { Plugin } from "vite";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CACHE = path.resolve(process.cwd(), ".cache/http");
const ALLOWED = [/^https:\/\/([a-z0-9-]+\.)*(garmoth\.com|api\.github\.com|arsha\.io|bdoclasshub\.com|bdocodex\.com|pearlcdn\.com|blackdesertfoundry\.com)\//];

/** Same sniffing as src-tauri mime(): browsers only render SVG in <img> with an explicit image/svg+xml type. */
function mime(b: Buffer): string {
  if (b.subarray(0, 4).toString("latin1") === "\x89PNG") return "image/png";
  if (b.length > 12 && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  return "image/svg+xml";
}

function key(url: string) {
  return createHash("sha1").update(url).digest("hex");
}

/** BDC_OFFLINE=1 (used by the e2e tests): no network and no disk cache, so the app runs on its bundled snapshots only. */
const OFFLINE = process.env.BDC_OFFLINE === "1";

async function cachedFetch(url: string, ttl: number, force: boolean, binary: boolean) {
  if (OFFLINE) throw new Error("offline (BDC_OFFLINE=1)");
  fs.mkdirSync(CACHE, { recursive: true });
  const file = path.join(CACHE, key(url) + (binary ? ".bin" : ".txt"));
  const meta = file + ".json";
  const now = Date.now() / 1000;
  let fetchedAt = 0;
  if (fs.existsSync(meta)) fetchedAt = JSON.parse(fs.readFileSync(meta, "utf8")).fetched_at ?? 0;
  if (!force && fetchedAt && now - fetchedAt < ttl && fs.existsSync(file)) {
    return { body: fs.readFileSync(file), fetched_at: fetchedAt, from_cache: true, stale: false, error: null as string | null };
  }
  try {
    const headers: Record<string, string> = { "User-Agent": UA, Accept: "*/*" };
    if (url.includes("garmoth.com/")) Object.assign(headers, { Referer: "https://garmoth.com/", Origin: "https://garmoth.com" });
    const r = await fetch(url, { headers });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}`;
    fs.writeFileSync(tmp, buf);
    fs.renameSync(tmp, file); // atomic: concurrent test runs share this cache
    fs.writeFileSync(meta + ".tmp" + process.pid, JSON.stringify({ fetched_at: now, url }));
    fs.renameSync(meta + ".tmp" + process.pid, meta);
    return { body: buf, fetched_at: now, from_cache: false, stale: false, error: null };
  } catch (e) {
    if (fs.existsSync(file)) return { body: fs.readFileSync(file), fetched_at: fetchedAt, from_cache: true, stale: true, error: String(e) };
    throw e;
  }
}

export function devProxy(): Plugin {
  return {
    name: "bdc-dev-proxy",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.startsWith("/__cache")) {
          // dev mirror of the Rust cache_info / clear_cache commands (one shared .cache/http folder here)
          const u = new URL(req.url, "http://x");
          const which = u.searchParams.get("clear");
          fs.mkdirSync(CACHE, { recursive: true });
          const files = fs.readdirSync(CACHE);
          if (which) for (const f of files) if (which === "all" || (which === "img") === f.includes(".bin")) fs.rmSync(path.join(CACHE, f), { force: true });
          const left = fs.readdirSync(CACHE).map((f) => ({ f, s: fs.statSync(path.join(CACHE, f)).size }));
          const img = left.filter((x) => x.f.includes(".bin")), http = left.filter((x) => !x.f.includes(".bin"));
          res.setHeader("Content-Type", "application/json");
          return res.end(JSON.stringify({ http_bytes: http.reduce((a, x) => a + x.s, 0), http_files: http.length, img_bytes: img.reduce((a, x) => a + x.s, 0), img_files: img.length, path: CACHE }));
        }
        if (req.url?.startsWith("/__send") && req.method === "POST") {
          // dev mirror of the Rust http_send command: a signed-in JSON request to Garmoth's API (token never logged)
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          res.setHeader("Content-Type", "application/json");
          try {
            const { method, url, body, token } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
            if (OFFLINE) throw new Error("offline (BDC_OFFLINE=1)");
            if (typeof url !== "string" || !url.startsWith("https://api.garmoth.com/")) throw new Error("only api.garmoth.com accepts signed-in requests");
            if (method !== "GET" && method !== "POST") throw new Error(`method not allowed: ${method}`);
            if (typeof token !== "string" || !/^[\x21-\x7e]+$/.test(token)) throw new Error("the Garmoth token has characters a login token can't have");
            const r = await fetch(url, {
              method, body: method === "POST" ? (body ?? "{}") : undefined, redirect: "manual", // never carry the token to another host
              headers: { "User-Agent": UA, Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            });
            return res.end(JSON.stringify({ status: r.status, body: await r.text() }));
          } catch (e) {
            res.statusCode = 502;
            return res.end(JSON.stringify({ error: String(e) }));
          }
        }
        if (!req.url?.startsWith("/__fetch") && !req.url?.startsWith("/__img")) return next();
        const u = new URL(req.url, "http://x");
        const target = u.searchParams.get("url") ?? "";
        if (!ALLOWED.some((re) => re.test(target))) {
          res.statusCode = 403;
          return res.end("host not allowed");
        }
        try {
          if (req.url.startsWith("/__img")) {
            const r = await cachedFetch(target, 30 * 86400, false, true);
            res.setHeader("Cache-Control", "max-age=86400");
            res.setHeader("Content-Type", mime(r.body));
            return res.end(r.body);
          }
          const ttl = Number(u.searchParams.get("ttl") ?? "0");
          const force = u.searchParams.get("force") === "1";
          const r = await cachedFetch(target, ttl, force, false);
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ body: r.body.toString("utf8"), fetched_at: r.fetched_at, from_cache: r.from_cache, stale: r.stale, error: r.error }));
        } catch (e) {
          res.statusCode = 502;
          res.setHeader("Content-Type", "application/json");
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}
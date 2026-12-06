// Server lokal untuk pratinjau: node test/serve.mjs  (memakai D1 tiruan di memori)
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { extname, join } from "node:path";
import { onRequest } from "../functions/[[path]].js";
const raw = new DatabaseSync(":memory:");
raw.exec(readFileSync("db/schema.sql", "utf8")); raw.exec(readFileSync("db/seed.sql", "utf8"));
const wrap = (sql, a = []) => ({ bind: (...x) => wrap(sql, x), first: async () => raw.prepare(sql).get(...a) || null, all: async () => ({ results: raw.prepare(sql).all(...a) }), run: async () => { const r = raw.prepare(sql).run(...a); return { meta: { last_row_id: Number(r.lastInsertRowid) } }; } });
const env = { DB: { prepare: (s) => wrap(s) }, SESSION_SECRET: "x".repeat(20), ADMIN_PASSWORD: "uji", ALLOW_NO_CAPTCHA: "1" };
const T = { ".css": "text/css", ".js": "text/javascript", ".png": "image/png", ".jpg": "image/jpeg", ".txt": "text/plain" };
http.createServer(async (q, s) => {
  const u = new URL(q.url, "http://localhost:8788");
  const f = join("public", u.pathname);
  if (/^\/(assets|thumbs)\/|\.(png|txt)$/.test(u.pathname) && existsSync(f)) { s.writeHead(200, { "content-type": T[extname(f)] || "application/octet-stream" }); return s.end(readFileSync(f)); }
  const chunks = []; for await (const c of q) chunks.push(c);
  const r = await onRequest({ request: new Request("https://radarpasbar.pages.dev" + u.pathname + u.search, { method: q.method, headers: { ...q.headers, origin: "https://radarpasbar.pages.dev", "cf-connecting-ip": "7.7.7.7" }, body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(chunks) }), env });
  s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(8788);

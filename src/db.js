// Akses database. Semua query memakai parameter terikat (bind), tidak ada string yang disambung dari input.
import { KAT_IDS } from "./config.js";

const likeEsc = (q) => "%" + q.replace(/[\\%_]/g, (m) => "\\" + m) + "%";

export function isEnded(e, now = Date.now()) {
  return e.berakhir === 1 || (e.expires_at != null && e.expires_at < now);
}

export async function listEntries(db, { kat, kec, q, limit = 24, offset = 0 } = {}) {
  const w = ["status = 'terbit'"];
  const p = [];
  if (kat) { w.push("kat = ?"); p.push(kat); }
  if (kec) { w.push("kec = ?"); p.push(kec); }
  if (q) {
    const l = likeEsc(q);
    w.push("(judul LIKE ? ESCAPE '\\' OR wilayah LIKE ? ESCAPE '\\' OR alamat LIKE ? ESCAPE '\\' OR desk LIKE ? ESCAPE '\\' OR info LIKE ? ESCAPE '\\' OR caption LIKE ? ESCAPE '\\')");
    p.push(l, l, l, l, l, l);
  }
  const where = w.join(" AND ");
  const now = Date.now();
  const rows = await db
    .prepare(`SELECT * FROM entries WHERE ${where} ORDER BY (berakhir = 1 OR (expires_at IS NOT NULL AND expires_at < ?)) ASC, published_at DESC, id DESC LIMIT ? OFFSET ?`)
    .bind(...p, now, limit, offset)
    .all();
  const c = await db.prepare(`SELECT COUNT(*) AS c FROM entries WHERE ${where}`).bind(...p).first();
  return { rows: rows.results || [], total: c ? c.c : 0 };
}

export async function getEntry(db, id, { onlyPublished = true } = {}) {
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return null;
  const sql = onlyPublished ? "SELECT * FROM entries WHERE id = ? AND status = 'terbit'" : "SELECT * FROM entries WHERE id = ?";
  return (await db.prepare(sql).bind(n).first()) || null;
}

export async function counts(db) {
  const k = await db.prepare("SELECT kat, COUNT(*) AS c FROM entries WHERE status = 'terbit' GROUP BY kat").all();
  const c = await db.prepare("SELECT kec, COUNT(*) AS c FROM entries WHERE status = 'terbit' GROUP BY kec").all();
  const kat = Object.fromEntries(KAT_IDS.map((i) => [i, 0]));
  for (const r of k.results || []) kat[r.kat] = r.c;
  const kec = {};
  for (const r of c.results || []) kec[r.kec] = r.c;
  return { kat, kec };
}

export async function allPublished(db) {
  const r = await db.prepare("SELECT id, judul, published_at, updated_at FROM entries WHERE status = 'terbit' ORDER BY id").all();
  return r.results || [];
}

export async function bump(db, entryId, field) {
  if (!["views", "wa", "ig"].includes(field)) return;
  const day = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  await db
    .prepare(`INSERT INTO stats(entry_id, day, ${field}) VALUES(?, ?, 1) ON CONFLICT(entry_id, day) DO UPDATE SET ${field} = ${field} + 1`)
    .bind(entryId, day)
    .run();
}

// Pembatas laju. Kembalikan true jika masih boleh.
export async function hit(db, key, windowSec, max) {
  const now = Date.now();
  const b = Math.floor(now / 1000 / windowSec);
  await db.prepare("INSERT INTO rl(k, b, n, t) VALUES(?, ?, 1, ?) ON CONFLICT(k, b) DO UPDATE SET n = n + 1").bind(key, b, now).run();
  const r = await db.prepare("SELECT n FROM rl WHERE k = ? AND b = ?").bind(key, b).first();
  return (r ? r.n : 1) <= max;
}
export async function peek(db, key, windowSec) {
  const b = Math.floor(Date.now() / 1000 / windowSec);
  const r = await db.prepare("SELECT n FROM rl WHERE k = ? AND b = ?").bind(key, b).first();
  return r ? r.n : 0;
}
export async function cleanup(db) {
  await db.prepare("DELETE FROM rl WHERE t < ?").bind(Date.now() - 2 * 864e5).run();
}

export const FIELDS = ["kat", "judul", "kec", "wilayah", "alamat", "waktu", "harga", "kontak", "info", "desk", "ig_type", "ig_id", "thumb", "tgl", "berakhir", "expires_at", "status", "catatan", "caption"];

export async function insertEntry(db, e) {
  const now = Date.now();
  const cols = [...FIELDS, "ticket", "sumber", "created_at", "published_at", "updated_at"];
  const vals = [...FIELDS.map((f) => e[f] ?? (["berakhir"].includes(f) ? 0 : f === "expires_at" ? null : "")), e.ticket ?? null, e.sumber || "admin", now, e.status === "terbit" ? now : null, now];
  const r = await db.prepare(`INSERT INTO entries(${cols.join(",")}) VALUES(${cols.map(() => "?").join(",")})`).bind(...vals).run();
  return r.meta && r.meta.last_row_id;
}

export async function updateEntry(db, id, patch) {
  const keys = Object.keys(patch).filter((k) => FIELDS.includes(k));
  if (!keys.length) return;
  const sets = keys.map((k) => `${k} = ?`);
  const vals = keys.map((k) => patch[k]);
  sets.push("updated_at = ?");
  vals.push(Date.now());
  if (patch.status === "terbit") { sets.push("published_at = COALESCE(published_at, ?)"); vals.push(Date.now()); }
  await db.prepare(`UPDATE entries SET ${sets.join(", ")} WHERE id = ?`).bind(...vals, id).run();
}

export async function deleteEntry(db, id) {
  await db.prepare("DELETE FROM entries WHERE id = ?").bind(id).run();
  await db.prepare("DELETE FROM stats WHERE entry_id = ?").bind(id).run();
}

export async function adminList(db, status) {
  const sql = status && status !== "semua"
    ? "SELECT * FROM entries WHERE status = ? ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT 300"
    : "SELECT * FROM entries ORDER BY COALESCE(published_at, created_at) DESC, id DESC LIMIT 300";
  const st = db.prepare(sql);
  const r = await (status && status !== "semua" ? st.bind(status) : st).all();
  return r.results || [];
}

export async function statsSummary(db) {
  const r = await db
    .prepare(
      `SELECT e.id, e.judul, e.kat, SUM(s.views) AS views, SUM(s.wa) AS wa, SUM(s.ig) AS ig
       FROM stats s JOIN entries e ON e.id = s.entry_id
       WHERE s.day >= ? GROUP BY e.id ORDER BY views DESC LIMIT 50`
    )
    .bind(new Date(Date.now() + 7 * 3600 * 1000 - 30 * 864e5).toISOString().slice(0, 10))
    .all();
  return r.results || [];
}

export async function saveImage(db, id, mime, b64) {
  await db.prepare("INSERT INTO images(id, mime, data_b64, created_at) VALUES(?, ?, ?, ?)").bind(id, mime, b64, Date.now()).run();
}
export async function getImage(db, id) {
  return (await db.prepare("SELECT mime, data_b64 FROM images WHERE id = ?").bind(id).first()) || null;
}

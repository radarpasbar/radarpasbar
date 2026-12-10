// Sinkron postingan @radar_pasbar lewat API resmi Instagram (Instagram Login).
// Token disimpan terenkripsi di D1; postingan lama dan baru diimpor bertahap.
import { KEC, UMUM } from "./config.js";
import { b64uEnc, b64uDec, parseIg, randId, todayJakarta } from "./util.js";

const API = "https://graph.instagram.com";
const MEDIA_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url,thumbnail_url}";
const PER_PAGE = 20;
const MAX_IMPORT = 3; // per putaran, agar tidak melewati batas CPU paket gratis
const JEDA_OTOMATIS = 30 * 60 * 1000;
const UMUR_REFRESH = 7 * 864e5;
const MAX_IMG = 900 * 1024;

// ---- pengaturan ----
async function get(db, k) {
  const r = await db.prepare("SELECT v FROM settings WHERE k = ?").bind(k).first();
  return r ? r.v : "";
}
async function set(db, k, v) {
  await db.prepare("INSERT INTO settings(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(v)).run();
}
async function aesKey(secret) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("ig|" + secret));
  return crypto.subtle.importKey("raw", h, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function saveToken(env, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env.SESSION_SECRET), new TextEncoder().encode(token));
  await set(env.DB, "ig_token", b64uEnc(iv) + "." + b64uEnc(new Uint8Array(ct)));
  await set(env.DB, "ig_token_at", Date.now());
}
async function readToken(env) {
  const raw = await get(env.DB, "ig_token");
  if (!raw || !env.SESSION_SECRET) return "";
  try {
    const [iv, ct] = raw.split(".");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64uDec(iv) }, await aesKey(env.SESSION_SECRET), b64uDec(ct));
    return new TextDecoder().decode(pt);
  } catch {
    return "";
  }
}

async function call(path, params) {
  const r = await fetch(API + path + "?" + new URLSearchParams(params));
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error("Instagram menolak: " + String(j.error?.message || r.status).slice(0, 160));
  return j;
}

export async function connect(env, token) {
  const t = String(token || "").trim();
  if (!/^[A-Za-z0-9_-]{20,600}$/.test(t)) throw new Error("Bentuk token tidak dikenali. Salin token utuh dari dashboard Meta.");
  const me = await call("/me", { fields: "user_id,username", access_token: t });
  await saveToken(env, t);
  await set(env.DB, "ig_user", me.username || "");
  await set(env.DB, "ig_cursor", "");
  await set(env.DB, "ig_done", "");
  await set(env.DB, "ig_error", "");
  return me.username || "";
}

export async function disconnect(db) {
  await db.prepare("DELETE FROM settings WHERE k IN ('ig_token','ig_token_at','ig_user','ig_cursor','ig_done','ig_sync_at','ig_error')").run();
}

export async function status(db) {
  const n = await db.prepare("SELECT COUNT(*) AS c FROM entries WHERE ig_media_id != ''").first();
  return {
    connected: !!(await get(db, "ig_token")),
    username: await get(db, "ig_user"),
    lastSync: Number(await get(db, "ig_sync_at")) || 0,
    backfillDone: (await get(db, "ig_done")) === "1",
    error: await get(db, "ig_error"),
    linked: n ? n.c : 0,
  };
}

export async function skip(db, igId) {
  if (igId) await set(db, "skip:" + igId, "1");
}

// ---- penggolongan otomatis dari caption ----
const IKLAN = [
  ["lowongan", /\b(lowongan|loker|dibutuhkan|lamaran|rekrutmen)\b/i],
  ["properti", /\b(dijual|disewakan|dikontrakkan|kontrakan|kos-?kosan|kavling)\b/i],
  ["info", /(paid ?promote|\bpromo\b|diskon|daftar sekarang|pendaftaran dibuka)/i],
];
const TOPIK = [
  ["sejarah", /\b(sejarah|budaya|adat|tradisi|zaman|dahulu|belanda|kolonial|jepang|legenda|asal[- ]usul|rumah gadang|peninggalan)\b/gi],
  ["wisata", /\b(wisata|pantai|pulau|air terjun|pemandian|danau|pendakian|destinasi)\b/gi],
  ["kuliner", /\b(kuliner|warung|rumah makan|bakso|sate|cincau|kafe|jajanan|minuman|cemilan)\b/gi],
];
export function classify(caption) {
  const c = String(caption || "");
  for (const [kat, re] of IKLAN) if (re.test(c)) return { kat, status: "menunggu" };
  let kat = "info", best = 0;
  for (const [k, re] of TOPIK) {
    const n = (c.match(re) || []).length;
    if (n > best) { best = n; kat = k; }
  }
  return { kat, status: "terbit" };
}

const WILAYAH = {
  "air bangis": "Sungai Beremas", "ujung gading": "Lembah Melintang", "simpang empat": "Pasaman", "simpang ampek": "Pasaman",
  "pasaman baru": "Pasaman", jambak: "Pasaman", sinuruik: "Talamau", sasak: "Sasak Ranah Pasisie", "paraman ampalu": "Gunung Tuleh", silaping: "Ranah Batahan",
};
export function detectKec(caption) {
  const c = String(caption || "").toLowerCase();
  const found = new Set();
  for (const k of KEC) if (k !== "Pasaman" && new RegExp("\\b" + k.toLowerCase() + "\\b").test(c)) found.add(k);
  if (/\bkec(amatan|\.)?\s+pasaman\b(?!\s+barat)/.test(c)) found.add("Pasaman");
  for (const [w, k] of Object.entries(WILAYAH)) if (new RegExp("\\b" + w + "\\b").test(c)) found.add(k);
  return found.size === 1 ? [...found][0] : UMUM;
}

export function makeTitle(caption, ymd) {
  for (const line of String(caption || "").split("\n")) {
    let t = line.replace(/[#@][\p{L}\p{N}_.]+/gu, "").replace(/[\p{Extended_Pictographic}️‍]/gu, "").replace(/\s+/g, " ").trim();
    if (t.length < 4) continue;
    if (t.length > 90) t = t.slice(0, 90).replace(/\s+\S*$/, "") + "…";
    return t;
  }
  return "Postingan Radar Pasbar " + ymd;
}

const cdnOk = (u) => {
  try {
    const x = new URL(u);
    return x.protocol === "https:" && /\.(cdninstagram\.com|fbcdn\.net)$/.test(x.hostname);
  } catch {
    return false;
  }
};

async function saveThumb(db, m) {
  const kid = m.children?.data?.[0];
  const src = m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url || kid?.thumbnail_url || (kid?.media_type === "IMAGE" ? kid.media_url : "");
  if (!src || !cdnOk(src)) return "";
  try {
    const r = await fetch(src);
    if (!r.ok) return "";
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > MAX_IMG || bytes[0] !== 0xff || bytes[1] !== 0xd8) return "";
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const id = randId(12);
    await db.prepare("INSERT INTO images(id, mime, data_b64, created_at) VALUES(?, 'image/jpeg', ?, ?)").bind(id, btoa(s), Date.now()).run();
    return "/img/" + id;
  } catch {
    return "";
  }
}

// Proses satu halaman daftar media. complete=false bila masih ada yang belum diimpor.
async function processPage(db, items, budget) {
  const list = items.map((m) => ({ m, ig: parseIg(String(m.permalink || "").replace("//instagram.com", "//www.instagram.com")) })).filter((x) => x.ig);
  const out = { added: 0, updated: 0, complete: true };
  if (!list.length) return out;
  const marks = list.map(() => "?").join(",");
  const have = await db.prepare(`SELECT id, ig_id, caption, ig_media_id, tgl FROM entries WHERE ig_id IN (${marks})`).bind(...list.map((x) => x.ig.id)).all();
  const skipped = await db.prepare(`SELECT k FROM settings WHERE k IN (${marks})`).bind(...list.map((x) => "skip:" + x.ig.id)).all();
  const byIg = new Map((have.results || []).map((r) => [r.ig_id, r]));
  const no = new Set((skipped.results || []).map((r) => r.k.slice(5)));
  for (const { m, ig } of list) {
    const caption = String(m.caption || "").slice(0, 2500);
    const when = Date.parse(String(m.timestamp || "").replace(/\+0000$/, "Z")) || Date.now();
    const ymd = todayJakarta(when);
    const e = byIg.get(ig.id);
    if (e) {
      if (e.ig_media_id === m.id && (!caption || e.caption === caption)) continue;
      await db
        .prepare("UPDATE entries SET caption = ?, ig_media_id = ?, ig_kind = ?, tgl = ?, published_at = ?, updated_at = ? WHERE id = ?")
        .bind(caption || e.caption, m.id, m.media_type || "", e.tgl || ymd, when, Date.now(), e.id)
        .run();
      out.updated++;
      continue;
    }
    if (no.has(ig.id)) continue;
    if (budget.left <= 0) { out.complete = false; continue; }
    budget.left--;
    const c = classify(caption);
    const thumb = await saveThumb(db, m);
    await db
      .prepare(
        "INSERT INTO entries(kat, judul, kec, ig_type, ig_id, ig_media_id, ig_kind, caption, thumb, tgl, status, catatan, sumber, created_at, published_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'instagram', ?, ?, ?)"
      )
      .bind(c.kat, makeTitle(caption, ymd), detectKec(caption), ig.type, ig.id, m.id, m.media_type || "", caption, thumb, ymd, c.status,
        c.status === "menunggu" ? "Terdeteksi iklan/lowongan/properti. Periksa lalu terbitkan." : "", Date.now(), when, Date.now())
      .run();
    out.added++;
  }
  return out;
}

// Satu putaran: cek postingan terbaru, lalu lanjutkan mengambil arsip lama.
export async function syncStep(env) {
  const db = env.DB;
  let token = await readToken(env);
  if (!token) throw new Error("Instagram belum terhubung.");
  await set(db, "ig_sync_at", Date.now());
  try {
    if (Date.now() - Number(await get(db, "ig_token_at")) > UMUR_REFRESH) {
      try {
        const j = await call("/refresh_access_token", { grant_type: "ig_refresh_token", access_token: token });
        if (j.access_token) { token = j.access_token; await saveToken(env, token); }
      } catch { /* token lama masih dipakai; dicoba lagi di putaran berikutnya */ }
    }
    const budget = { left: MAX_IMPORT };
    const base = { fields: MEDIA_FIELDS, limit: PER_PAGE, access_token: token };
    const head = await call("/me/media", base);
    const a = await processPage(db, head.data || [], budget);
    let added = a.added, updated = a.updated;
    let done = (await get(db, "ig_done")) === "1";
    if (!done && a.complete) {
      let cursor = await get(db, "ig_cursor");
      if (!cursor) {
        cursor = head.paging?.next ? head.paging?.cursors?.after || "" : "";
        if (!cursor) done = true;
        else await set(db, "ig_cursor", cursor);
      }
      if (!done) {
        const pg = await call("/me/media", { ...base, after: cursor });
        const b = await processPage(db, pg.data || [], budget);
        added += b.added;
        updated += b.updated;
        if (b.complete) {
          const next = pg.paging?.next ? pg.paging?.cursors?.after || "" : "";
          if (next) await set(db, "ig_cursor", next);
          else done = true;
        }
      }
      if (done) await set(db, "ig_done", "1");
    }
    await set(db, "ig_error", "");
    return { added, updated, done };
  } catch (e) {
    await set(db, "ig_error", String(e.message || e).slice(0, 200));
    throw e;
  }
}

// Dipanggil saat ada pengunjung; berjalan paling sering tiap 30 menit.
export async function autoSync(env) {
  try {
    if (!(await get(env.DB, "ig_token"))) return;
    if (Date.now() - Number(await get(env.DB, "ig_sync_at")) < JEDA_OTOMATIS) return;
    await syncStep(env);
  } catch { /* galat tercatat di ig_error dan tampil di admin */ }
}

// Alamat video langsung (bersuara). Kosong bila Instagram tidak memberikannya.
const cache = new Map();
export async function videoUrl(env, mediaId) {
  const hitC = cache.get(mediaId);
  if (hitC && hitC.t > Date.now()) return hitC.u;
  const token = await readToken(env);
  if (!token || !/^\d{5,30}$/.test(mediaId)) return null;
  const j = await call("/" + mediaId, { fields: "media_type,media_url", access_token: token });
  const u = j.media_type === "VIDEO" && cdnOk(j.media_url) ? j.media_url : "";
  if (cache.size > 200) cache.clear();
  cache.set(mediaId, { u, t: Date.now() + 15 * 60 * 1000 });
  return u;
}

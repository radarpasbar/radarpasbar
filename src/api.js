// Endpoint JSON: kiriman warga, cek status, statistik, dan admin.
import { SITE, KAT_IDS, KAT_KIRIMAN, KEC, UMUM } from "./config.js";
import { json, waNum, parseIg, randKode, randId, todayJakarta } from "./util.js";
import { sameOrigin, ipHash, clientKey, readSession, makeSession, sessionCookie, passwordOk, verifyCaptcha, parseImage, notifyEmail } from "./security.js";
import * as D from "./db.js";
import * as IG from "./ig.js";

const MAX_BODY = 1_000_000;

async function body(request) {
  const len = Number(request.headers.get("content-length") || 0);
  if (len > MAX_BODY) throw new Error("big");
  const ct = request.headers.get("content-type") || "";
  if (!ct.includes("application/json")) throw new Error("ct");
  const txt = await request.text();
  if (txt.length > MAX_BODY) throw new Error("big");
  const o = JSON.parse(txt);
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("shape");
  return o;
}

const clip = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, n);

// Bersihkan dan batasi kolom iklan. Mengembalikan {data} atau {error}.
export function clean(o, { admin = false } = {}) {
  const d = {
    kat: clip(o.kat, 20), judul: clip(o.judul, 100), kec: clip(o.kec, 40), wilayah: clip(o.wilayah, 80),
    alamat: clip(o.alamat, 200), waktu: clip(o.waktu, 80), harga: clip(o.harga, 80), info: clip(o.info, 200), desk: clip(o.desk, 1500),
  };
  const okKat = admin ? KAT_IDS : KAT_KIRIMAN;
  if (!okKat.includes(d.kat)) return { error: "Jenis iklan tidak valid." };
  if (d.judul.length < 4) return { error: "Judul terlalu pendek." };
  if (!KEC.includes(d.kec) && d.kec !== UMUM) return { error: "Pilih kecamatan." };
  const wa = waNum(o.kontak);
  if (admin) d.kontak = clip(o.kontak, 80);
  else {
    if (!wa) return { error: "Nomor WhatsApp tidak valid." };
    d.kontak = "0" + wa.slice(2);
  }
  if (!admin && d.desk.length < 20) return { error: "Keterangan terlalu singkat." };
  if (o.ig) {
    const ig = parseIg(o.ig);
    if (!ig) return { error: "Tautan Instagram harus berupa tautan reel atau postingan publik." };
    d.ig_type = ig.type; d.ig_id = ig.id;
  } else if (admin) { d.ig_type = ""; d.ig_id = ""; }
  if (admin) {
    if (o.caption !== undefined) d.caption = clip(o.caption, 2500);
    d.tgl = /^\d{4}-\d{2}-\d{2}$/.test(o.tgl || "") ? o.tgl : "";
    d.berakhir = o.berakhir ? 1 : 0;
    d.thumb = /^\/(thumbs\/[A-Za-z0-9._-]+|img\/[A-Za-z0-9_-]+)$/.test(o.thumb || "") ? o.thumb : "";
    const days = Number(o.hari);
    d.expires_at = Number.isFinite(days) && days > 0 && days <= 3650 ? Date.now() + days * 864e5 : o.keepExpiry ? undefined : null;
    if (d.expires_at === undefined) delete d.expires_at;
  }
  return { data: d, wa };
}

async function limit(env, request, name, windowSec, max) {
  const k = name + ":" + (await ipHash(request, env.SESSION_SECRET));
  return D.hit(env.DB, k, windowSec, max);
}

export async function handleApi(request, env, url) {
  const path = url.pathname;
  const get = request.method === "GET";
  if (request.method !== "POST" && !get) return json({ error: "Metode tidak diizinkan." }, 405);
  if (!get && !sameOrigin(request)) return json({ error: "Permintaan ditolak." }, 403);
  if (!env.DB) return json({ error: "Database belum terhubung." }, 500);
  try {
    if (get && path === "/api/video") return await video(request, env, url);
    if (path.startsWith("/api/admin/")) return await admin(request, env, url, path);
    if (get) return json({ error: "Tidak ditemukan." }, 404);
    const o = await body(request);
    if (path === "/api/hit") return await hitApi(request, env, o);
    if (path === "/api/kirim") return await kirim(request, env, o);
    if (path === "/api/status") return await status(request, env, o);
    if (path === "/api/revisi") return await revisi(request, env, o);
    return json({ error: "Tidak ditemukan." }, 404);
  } catch (e) {
    if (e && (e.message === "big" || e.message === "ct" || e.message === "shape" || e instanceof SyntaxError)) return json({ error: "Data tidak valid." }, 400);
    return json({ error: "Terjadi gangguan. Coba lagi sebentar." }, 500);
  }
}

// Alamat video langsung untuk entri yang tayang.
async function video(request, env, url) {
  if (!(await limit(env, request, "video", 60, 30))) return json({ url: "" }, 429);
  const e = await D.getEntry(env.DB, url.searchParams.get("id"));
  if (!e || !e.ig_media_id) return json({ url: "" });
  try {
    const u = await IG.videoUrl(env, e.ig_media_id);
    return json({ url: u || "", terbatas: u === "" && e.ig_kind === "VIDEO" });
  } catch {
    return json({ url: "" });
  }
}

async function hitApi(request, env, o) {
  if (!(await limit(env, request, "hit", 60, 90))) return json({ ok: true });
  const id = Number(o.id);
  if (!Number.isInteger(id) || !["views", "wa", "ig"].includes(o.f)) return json({ ok: false }, 400);
  if (await D.getEntry(env.DB, id)) await D.bump(env.DB, id, o.f);
  return json({ ok: true });
}

async function imageFrom(env, dataUrl) {
  const im = parseImage(dataUrl);
  if (im.error) return { error: im.error };
  const id = randId(12);
  await D.saveImage(env.DB, id, im.mime, im.b64);
  return { thumb: "/img/" + id };
}

async function kirim(request, env, o) {
  if (o.website) return json({ ok: true, ticket: "XXXXXXXX" }); // jebakan bot
  if (!(await limit(env, request, "kirim-all", 3600, 40))) return json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, 429);
  if (o.setuju !== true) return json({ error: "Centang persetujuan terlebih dahulu." }, 400);
  if (!(await verifyCaptcha(env, o.captcha, clientKey(request)))) return json({ error: "Verifikasi keamanan gagal. Muat ulang halaman lalu coba lagi." }, 400);
  const c = clean(o);
  if (c.error) return json({ error: c.error }, 400);
  const pemasang = clip(o.pemasang, 80);
  if (!pemasang) return json({ error: "Isi nama pemasang." }, 400);
  if (!o.gambar) return json({ error: "Poster atau foto wajib diunggah." }, 400);
  if (!(await limit(env, request, "kirim-j", 3600, 4)) || !(await limit(env, request, "kirim-h", 86400, 12))) return json({ error: "Terlalu banyak kiriman. Coba lagi nanti." }, 429);
  const im = await imageFrom(env, o.gambar);
  if (im.error) return json({ error: im.error }, 400);
  const d = c.data;
  d.thumb = im.thumb; d.info = "Pemasang: " + pemasang; d.status = "menunggu"; d.sumber = "kiriman";
  d.tgl = todayJakarta(); d.expires_at = Date.now() + SITE.masaTayangHari * 864e5;
  let ticket = randKode(8);
  d.ticket = ticket;
  const id = await D.insertEntry(env.DB, d);
  await notifyEmail(env, "Iklan baru menunggu: " + d.judul, `Jenis: ${d.kat}\nJudul: ${d.judul}\nKecamatan: ${d.kec}\nPemasang: ${pemasang}\nKontak: ${d.kontak}\nTiket: ${ticket}\n\nBuka ${SITE.url}/admin untuk memeriksa. (ID ${id})`);
  return json({ ok: true, ticket });
}

async function findByTicket(env, request, o) {
  if (!(await limit(env, request, "tiket", 900, 12))) return { res: json({ error: "Terlalu banyak percobaan. Tunggu beberapa menit." }, 429) };
  const t = clip(o.ticket, 12).toUpperCase();
  const w = waNum(o.kontak);
  const e = t && w ? await env.DB.prepare("SELECT * FROM entries WHERE ticket = ?").bind(t).first() : null;
  if (!e || waNum(e.kontak) !== w) return { res: json({ error: "Tiket atau nomor WhatsApp tidak cocok." }, 404) };
  return { e };
}

async function status(request, env, o) {
  const r = await findByTicket(env, request, o);
  if (r.res) return r.res;
  const e = r.e;
  const out = { status: e.status, judul: e.judul, catatan: e.catatan };
  if (e.status === "revisi") out.data = { kat: e.kat, judul: e.judul, kec: e.kec, wilayah: e.wilayah, alamat: e.alamat, waktu: e.waktu, harga: e.harga, kontak: e.kontak, desk: e.desk, ig: e.ig_id ? `https://www.instagram.com/${e.ig_type}/${e.ig_id}/` : "", pemasang: e.info.replace(/^Pemasang:\s*/, "") };
  if (e.status === "terbit") out.url = `/info/${e.id}`;
  return json({ ok: true, ...out });
}

async function revisi(request, env, o) {
  const r = await findByTicket(env, request, o);
  if (r.res) return r.res;
  const e = r.e;
  if (e.status !== "revisi") return json({ error: "Iklan ini tidak sedang meminta revisi." }, 400);
  if (!(await verifyCaptcha(env, o.captcha, clientKey(request)))) return json({ error: "Verifikasi keamanan gagal." }, 400);
  const c = clean(o);
  if (c.error) return json({ error: c.error }, 400);
  const d = c.data;
  d.info = "Pemasang: " + (clip(o.pemasang, 80) || e.info.replace(/^Pemasang:\s*/, ""));
  if (o.gambar) {
    const im = await imageFrom(env, o.gambar);
    if (im.error) return json({ error: im.error }, 400);
    d.thumb = im.thumb;
  }
  d.status = "menunggu";
  d.catatan = "";
  await D.updateEntry(env.DB, e.id, d);
  await notifyEmail(env, "Revisi masuk: " + d.judul, `Tiket ${e.ticket} dikirim ulang. Buka ${SITE.url}/admin`);
  return json({ ok: true });
}

async function admin(request, env, url, path) {
  const secret = env.SESSION_SECRET;
  if (path === "/api/admin/login") {
    if (request.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405);
    if (!secret || !env.ADMIN_PASSWORD) return json({ error: "Admin belum dikonfigurasi." }, 503);
    if (!(await limit(env, request, "login", 900, 6))) return json({ error: "Terlalu banyak percobaan. Tunggu 15 menit." }, 429);
    const o = await body(request);
    if (!(await passwordOk(o.password, env.ADMIN_PASSWORD, secret))) return json({ error: "Kata sandi salah." }, 401);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie(await makeSession(secret)) });
  }
  if (path === "/api/admin/logout") return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
  if (!(await readSession(request, secret))) return json({ error: "Belum masuk." }, 401);

  if (path === "/api/admin/me") return json({ ok: true });
  if (path === "/api/admin/entries" && request.method === "GET") {
    const st = url.searchParams.get("status") || "semua";
    return json({ ok: true, rows: await D.adminList(env.DB, ["menunggu", "revisi", "ditolak", "terbit"].includes(st) ? st : "semua") });
  }
  if (path === "/api/admin/ig" && request.method === "GET") return json({ ok: true, ...(await IG.status(env.DB)) });
  if (path === "/api/admin/stats" && request.method === "GET") return json({ ok: true, rows: await D.statsSummary(env.DB) });
  if (request.method !== "POST") return json({ error: "Metode tidak diizinkan." }, 405);
  const o = await body(request);

  if (path.startsWith("/api/admin/ig/")) {
    try {
      if (path === "/api/admin/ig/connect") return json({ ok: true, username: await IG.connect(env, o.token) });
      if (path === "/api/admin/ig/sync") return json({ ok: true, ...(await IG.syncStep(env)) });
      if (path === "/api/admin/ig/disconnect") { await IG.disconnect(env.DB); return json({ ok: true }); }
    } catch (e) {
      return json({ error: String(e.message || "Gagal.").slice(0, 200) }, 400);
    }
  }
  if (path === "/api/admin/save") {
    const c = clean(o, { admin: true });
    if (c.error) return json({ error: c.error }, 400);
    const d = c.data;
    if (o.gambar) {
      const im = await imageFrom(env, o.gambar);
      if (im.error) return json({ error: im.error }, 400);
      d.thumb = im.thumb;
    }
    d.status = ["terbit", "menunggu", "revisi", "ditolak"].includes(o.status) ? o.status : "terbit";
    d.catatan = clip(o.catatan, 500);
    const id = Number(o.id);
    if (Number.isInteger(id) && id > 0) {
      if (!(await D.getEntry(env.DB, id, { onlyPublished: false }))) return json({ error: "Data tidak ada." }, 404);
      await D.updateEntry(env.DB, id, d);
      return json({ ok: true, id });
    }
    d.sumber = "admin";
    if (d.expires_at === undefined) d.expires_at = null;
    return json({ ok: true, id: await D.insertEntry(env.DB, d) });
  }
  if (path === "/api/admin/status") {
    const id = Number(o.id);
    const st = o.status;
    if (!Number.isInteger(id) || !["terbit", "menunggu", "revisi", "ditolak"].includes(st)) return json({ error: "Data tidak valid." }, 400);
    const catatan = clip(o.catatan, 500);
    if ((st === "revisi" || st === "ditolak") && !catatan) return json({ error: "Tulis catatan alasan untuk pemasang." }, 400);
    const patch = { status: st, catatan: st === "terbit" ? "" : catatan };
    if (st === "terbit") patch.expires_at = Date.now() + SITE.masaTayangHari * 864e5;
    await D.updateEntry(env.DB, id, patch);
    return json({ ok: true });
  }
  if (path === "/api/admin/delete") {
    const id = Number(o.id);
    if (!Number.isInteger(id) || id < 1) return json({ error: "Data tidak valid." }, 400);
    const old = await D.getEntry(env.DB, id, { onlyPublished: false });
    if (old) await IG.skip(env.DB, old.ig_id); // jangan diimpor ulang
    await D.deleteEntry(env.DB, id);
    return json({ ok: true });
  }
  return json({ error: "Tidak ditemukan." }, 404);
}

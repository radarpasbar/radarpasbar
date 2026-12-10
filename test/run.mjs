// Uji lokal: D1 ditiru dengan node:sqlite. Jalankan: node test/run.mjs
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { onRequest } from "../functions/[[path]].js";

function makeDB() {
  const raw = new DatabaseSync(":memory:");
  raw.exec(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  raw.exec(readFileSync(new URL("../db/seed.sql", import.meta.url), "utf8"));
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    first: async () => raw.prepare(sql).get(...args) || null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => { const r = raw.prepare(sql).run(...args); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: r.changes } }; },
  });
  return { prepare: (s) => wrap(s), raw };
}

const O = "https://radarpasbar.pages.dev";
const env = { DB: makeDB(), SESSION_SECRET: "rahasia-uji-123456", ADMIN_PASSWORD: "sandi-uji-kuat", ALLOW_NO_CAPTCHA: "1" };
let cookie = "";
let n = 0, fail = 0;
const ok = (c, m) => { n++; if (!c) { fail++; console.log("GAGAL:", m); } };

async function req(path, { method = "GET", body, origin = O, ip = "1.2.3.4", auth = false } = {}) {
  const h = { "cf-connecting-ip": ip };
  if (origin && method !== "GET") h.origin = origin;
  if (body !== undefined) h["content-type"] = "application/json";
  if (auth && cookie) h.cookie = cookie;
  const res = await onRequest({ request: new Request(O + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined }), env });
  const text = await res.text();
  let j = null; try { j = JSON.parse(text); } catch {}
  return { res, text, j, status: res.status };
}

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const form = (o = {}) => ({ kat: "lowongan", judul: "Dibutuhkan Kasir Toko", kec: "Pasaman", wilayah: "Simpang Empat", alamat: "Jl. Contoh", waktu: "20 Des", harga: "Rp1.800.000", kontak: "0812 3456 7890", pemasang: "Toko Maju", desk: "Syarat: jujur dan rajin, minimal SMA, domisili Simpang Empat.", setuju: true, gambar: PNG, ig: "", website: "", ...o });

// --- halaman publik
let r = await req("/");
ok(r.status === 200 && r.text.includes("Radar Pasbar") && r.text.includes("Pesantren Kilat"), "beranda");
ok(r.res.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), "header CSP");
ok(r.res.headers.get("x-content-type-options") === "nosniff", "nosniff");
ok(!/<script(?![^>]*(src=|application\/ld\+json))/.test(r.text), "tidak ada skrip inline");
r = await req("/cari?kat=lowongan");
ok(r.status === 200 && r.text.includes("Ma&#39;had"), "filter kategori + escape");
ok(r.text.indexOf("Sudah berakhir") > -1, "lowongan berakhir ditandai");
r = await req("/cari?kec=Talamau");
ok(r.text.includes("Rumah Gadang") && !r.text.includes("Es Cincau"), "filter kecamatan");
r = await req("/cari?q=zz%25");
ok(r.status === 200 && r.text.includes("0 hasil"), "karakter % tidak jadi wildcard");
r = await req("/cari?q=cincau");
ok(r.text.includes("Es Cincau"), "pencarian kata");
r = await req("/cari?kec=Bukan%20Kecamatan&kat=x'; DROP TABLE entries;--");
ok(r.status === 200, "parameter aneh aman");
r = await req("/cari?q=" + encodeURIComponent("<script>alert(1)</script>"));
ok(!r.text.includes("<script>alert(1)"), "XSS pada pencarian di-escape");
r = await req("/info/1");
ok(r.status === 301 && r.res.headers.get("location").startsWith("/info/1-"), "redirect kanonik");
const loc = r.res.headers.get("location");
r = await req(loc);
ok(r.status === 200 && r.text.includes('data-ig="p/Dgd-9SrqN3X"') && r.text.includes("Rp240.000"), "detail + pemutar IG");
ok(r.text.includes("wa.me/6282386526003"), "tombol WA benar");
r = await req("/info/99999"); ok(r.status === 404, "404 detail");
r = await req("/info/1-x'); DROP"); ok(r.status === 404, "slug aneh 404");
for (const p of ["/tentang", "/iklan", "/syarat", "/privasi", "/pasang", "/pasang/status", "/admin"]) { r = await req(p); ok(r.status === 200, p); }
r = await req("/sitemap.xml"); ok(r.text.includes("<urlset") && r.text.includes("/info/"), "sitemap");
r = await req("/admin"); ok(r.text.includes("noindex"), "admin noindex");
ok(!/halal|riba|musik|salaf|manhaj/i.test((await req("/syarat")).text + (await req("/iklan")).text), "aturan internal tidak tampil publik");

// --- API: keamanan dasar
r = await req("/api/kirim", { method: "POST", body: form(), origin: null }); ok(r.status === 403, "tanpa Origin ditolak");
r = await req("/api/kirim", { method: "POST", body: form(), origin: "https://jahat.example" }); ok(r.status === 403, "Origin asing ditolak");
r = await req("/api/admin/entries", { auth: true }); ok(r.status === 401, "admin tanpa sesi");
r = await req("/api/admin/save", { method: "POST", body: form() }); ok(r.status === 401, "admin save tanpa sesi");
r = await req("/api/admin/login", { method: "POST", body: { password: "salah" }, ip: "9.9.9.9" }); ok(r.status === 401, "login salah");
for (let i = 0; i < 7; i++) r = await req("/api/admin/login", { method: "POST", body: { password: "salah" }, ip: "9.9.9.9" });
ok(r.status === 429, "login dibatasi");
r = await req("/api/admin/login", { method: "POST", body: { password: "sandi-uji-kuat" }, ip: "5.5.5.5" });
ok(r.status === 200 && /HttpOnly/.test(r.res.headers.get("set-cookie")) && /Secure/.test(r.res.headers.get("set-cookie")) && /SameSite=Strict/.test(r.res.headers.get("set-cookie")), "login benar + cookie aman");
cookie = r.res.headers.get("set-cookie").split(";")[0];
ok((await req("/api/admin/me", { auth: true })).j?.ok, "sesi sah");
ok((await req("/api/admin/me", { headers: {}, auth: false })).status === 401, "tanpa cookie");
const forged = cookie.replace(/\.[^.]*$/, ".AAAA");
{ const h = { "cf-connecting-ip": "1.1.1.1", cookie: forged }; const x = await onRequest({ request: new Request(O + "/api/admin/me", { headers: h }), env }); ok(x.status === 401, "cookie palsu ditolak"); }

// --- kiriman warga
r = await req("/api/kirim", { method: "POST", body: form({ setuju: false }), ip: "2.2.2.2" }); ok(r.status === 400, "wajib setuju");
r = await req("/api/kirim", { method: "POST", body: form({ kontak: "abc" }), ip: "2.2.2.2" }); ok(r.status === 400, "WA tidak valid");
r = await req("/api/kirim", { method: "POST", body: form({ kat: "wisata" }), ip: "2.2.2.2" }); ok(r.status === 400, "warga tak boleh kirim kategori lain");
r = await req("/api/kirim", { method: "POST", body: form({ gambar: "data:image/png;base64,AAAA" }), ip: "2.2.2.2" }); ok(r.status === 400, "gambar palsu ditolak");
r = await req("/api/kirim", { method: "POST", body: form({ ig: "https://evil.com/reel/abcdef/" }), ip: "2.2.2.2" }); ok(r.status === 400, "tautan IG palsu ditolak");
r = await req("/api/kirim", { method: "POST", body: form({ website: "bot" }), ip: "2.2.2.2" }); ok(r.j?.ok && r.j.ticket === "XXXXXXXX", "honeypot");
r = await req("/api/kirim", { method: "POST", body: form({ judul: "<img src=x onerror=alert(1)> Loker" }), ip: "3.3.3.3" });
ok(r.status === 200 && r.j.ticket?.length === 8, "kiriman sah");
const T = r.j.ticket;
r = await req("/cari?q=Loker"); ok(!r.text.includes("onerror"), "kiriman belum tayang");
for (let i = 0; i < 5; i++) r = await req("/api/kirim", { method: "POST", body: form(), ip: "3.3.3.3" });
ok(r.status === 429, "batas kiriman per IP");
r = await req("/api/kirim", { method: "POST", body: { ...form(), x: "a".repeat(1_100_000) }, ip: "4.4.4.4" }); ok(r.status === 400, "badan terlalu besar");

// --- status & moderasi
r = await req("/api/status", { method: "POST", body: { ticket: T, kontak: "081200000000" }, ip: "6.6.6.6" }); ok(r.status === 404, "status: WA salah");
r = await req("/api/status", { method: "POST", body: { ticket: T, kontak: "0812-3456-7890" }, ip: "6.6.6.6" }); ok(r.j?.status === "menunggu", "status menunggu");
r = await req("/api/admin/entries?status=menunggu", { auth: true });
const row = r.j.rows.find((x) => x.ticket === T);
ok(row && row.thumb.startsWith("/img/"), "admin melihat antrean");
r = await req("/api/admin/status", { method: "POST", body: { id: row.id, status: "revisi", catatan: "" }, auth: true }); ok(r.status === 400, "revisi wajib catatan");
r = await req("/api/admin/status", { method: "POST", body: { id: row.id, status: "revisi", catatan: "Tambahkan alamat lengkap." }, auth: true }); ok(r.j?.ok, "revisi");
r = await req("/api/status", { method: "POST", body: { ticket: T, kontak: "0812-3456-7890" }, ip: "6.6.6.6" });
ok(r.j.status === "revisi" && r.j.catatan.includes("alamat") && r.j.data?.judul, "pemasang melihat catatan");
r = await req("/api/revisi", { method: "POST", body: { ...form({ judul: "Dibutuhkan Kasir Toko Maju", alamat: "Jl. Sudirman 5" }), ticket: T, kontak: "0812-3456-7890", gambar: "" }, ip: "6.6.6.6" });
ok(r.j?.ok, "revisi dikirim ulang");
r = await req("/api/admin/status", { method: "POST", body: { id: row.id, status: "terbit" }, auth: true }); ok(r.j?.ok, "terbitkan");
r = await req("/cari?kat=lowongan"); ok(r.text.includes("Kasir Toko Maju"), "tayang di daftar");
r = await req("/cari?kat=lowongan&q=" + encodeURIComponent("Kasir")); ok(!r.text.includes("<img src=x onerror"), "tidak ada HTML mentah");
r = await req(`/info/${row.id}-x`); ok(r.status === 301, "kiriman punya halaman");
r = await req(r.res?.headers.get("location") || `/info/${row.id}`);
const img = row.thumb;
r = await req(img); ok(r.status === 200 && r.res.headers.get("content-type") === "image/png" && r.res.headers.get("content-security-policy")?.includes("sandbox"), "gambar unggahan tersaji aman");
r = await req("/img/../../etc"); ok(r.status === 404, "path img aman");

// --- admin CRUD
r = await req("/api/admin/save", { method: "POST", auth: true, body: { kat: "kuliner", judul: "Sate Contoh Uji", kec: "Kinali", wilayah: "Kinali", desk: "uji", ig: "https://www.instagram.com/reel/ABCDEFGHIJ/", status: "terbit", tgl: "2026-12-01" } });
ok(r.j?.ok, "admin tambah");
const nid = r.j.id;
r = await req("/cari?kec=Kinali"); ok(r.text.includes("Sate Contoh Uji"), "entri admin tayang");
r = await req("/api/admin/save", { method: "POST", auth: true, body: { id: nid, kat: "kuliner", judul: "Sate Contoh Diubah", kec: "Kinali", status: "terbit", berakhir: true } });
r = await req("/cari?kec=Kinali"); ok(r.text.includes("Diubah") && r.text.includes("Sudah berakhir"), "admin ubah + berakhir");
r = await req("/api/hit", { method: "POST", body: { id: nid, f: "wa" } }); ok(r.j?.ok, "hit");
r = await req("/api/admin/stats", { auth: true }); ok(r.j?.rows?.length >= 1, "statistik");
r = await req("/api/admin/delete", { method: "POST", auth: true, body: { id: nid } }); ok(r.j?.ok, "hapus");
r = await req(`/info/${nid}`); ok(r.status === 404, "terhapus");
r = await req("/api/admin/logout", { method: "POST", auth: true }); ok(r.res.headers.get("set-cookie")?.includes("Max-Age=0"), "logout");
r = await req("/api/xyz", { method: "POST", body: {} }); ok(r.status === 404, "api tak dikenal");
r = await req("/", { method: "POST", body: {} }); ok(r.status === 405, "POST ke halaman ditolak");

// --- sinkron Instagram (API ditiru)
r = await req("/api/admin/login", { method: "POST", body: { password: "sandi-uji-kuat" }, ip: "8.8.8.8" });
cookie = r.res.headers.get("set-cookie").split(";")[0];
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
const media = (i, code, caption, type = "VIDEO") => ({ id: "1790000000000" + i, caption, media_type: type, thumbnail_url: "https://x.cdninstagram.com/t.jpg", media_url: "https://x.cdninstagram.com/v.mp4", permalink: `https://www.instagram.com/${type === "VIDEO" ? "reel" : "p"}/${code}/`, timestamp: `2026-12-0${i}T03:00:00+0000` });
const P1 = [media(9, "NEWSEJARAH1", "Sejarah Masjid Tua di Talu 🕌 #pasbar\n\nBaris kedua <b>x</b>\nKecamatan Talamau"), media(8, "Dgjp9hMRxtc", "Caption lengkap sembilan pulau\nbaris dua"), media(7, "LOKER000001", "Lowongan: dibutuhkan kasir")];
const P2 = [media(5, "LAMA0000001", "Pantai Sasak, wisata sore"), media(4, "LAMA0000002", "Warung bakso di Kinali"), media(3, "LAMA0000003", "Cerita warga"), media(2, "LAMA0000004", "Kabar nagari")];
const realFetch = globalThis.fetch;
globalThis.fetch = async (u) => {
  const x = new URL(u);
  const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s });
  if (x.hostname === "x.cdninstagram.com") return new Response(jpg);
  if (x.pathname === "/me") return x.searchParams.get("access_token").startsWith("IGAA") ? J({ user_id: "1", username: "radar_pasbar" }) : J({ error: { message: "bad token" } }, 400);
  if (x.pathname === "/me/media") return x.searchParams.get("after") ? J({ data: P2, paging: {} }) : J({ data: P1, paging: { next: "y", cursors: { after: "c1" } } });
  if (/^\/\d+$/.test(x.pathname)) return J({ media_type: "VIDEO", media_url: "https://x.cdninstagram.com/v.mp4" });
  return J({}, 404);
};
r = await req("/api/admin/ig/connect", { method: "POST", body: { token: "IGAAtoken_uji_1234567890" } }); ok(r.status === 401, "ig: wajib login");
r = await req("/api/admin/ig/connect", { method: "POST", auth: true, body: { token: "salahsalahsalahsalah1234" } }); ok(r.status === 400, "ig: token salah ditolak");
r = await req("/api/admin/ig/connect", { method: "POST", auth: true, body: { token: "IGAAtoken_uji_1234567890" } }); ok(r.j?.username === "radar_pasbar", "ig: terhubung");
ok(!env.DB.raw.prepare("SELECT v FROM settings WHERE k='ig_token'").get().v.includes("IGAA"), "ig: token terenkripsi");
let s;
for (let i = 0; i < 6; i++) { s = await req("/api/admin/ig/sync", { method: "POST", auth: true, body: {} }); if (s.j.done && !s.j.added) break; }
ok(s.j?.done, "ig: arsip selesai");
const rows = env.DB.raw.prepare("SELECT * FROM entries WHERE ig_media_id != ''").all();
const by = (c) => rows.find((x) => x.ig_id === c);
ok(rows.length === 7, "ig: tanpa duplikat, semua masuk " + rows.length);
ok(by("NEWSEJARAH1").kat === "sejarah" && by("NEWSEJARAH1").kec === "Talamau" && by("NEWSEJARAH1").judul === "Sejarah Masjid Tua di Talu", "ig: kategori, kecamatan, judul");
ok(by("LOKER000001").status === "menunggu", "ig: loker ditahan");
ok(by("Dgjp9hMRxtc").caption.includes("baris dua") && by("Dgjp9hMRxtc").judul === "9 Pulau di Air Bangis", "ig: entri lama dapat caption, judul tetap");
r = await req((await req("/info/" + by("NEWSEJARAH1").id)).res.headers.get("location"));
ok(r.text.includes("Caption dari Instagram") && r.text.includes("&lt;b&gt;x") && r.text.includes('data-direct="1"'), "ig: caption penuh + aman");
r = await req("/api/video?id=" + by("NEWSEJARAH1").id); ok(r.j?.url.endsWith("v.mp4"), "ig: video langsung");
r = await req("/api/video?id=" + by("LOKER000001").id); ok(!r.j?.url, "ig: video belum tayang tertutup");
r = await req("/api/admin/delete", { method: "POST", auth: true, body: { id: by("LAMA0000003").id } });
env.DB.raw.prepare("UPDATE settings SET v='' WHERE k IN ('ig_done','ig_cursor')").run();
for (let i = 0; i < 4; i++) await req("/api/admin/ig/sync", { method: "POST", auth: true, body: {} });
ok(!env.DB.raw.prepare("SELECT 1 FROM entries WHERE ig_id='LAMA0000003'").get(), "ig: yang dihapus tidak kembali");
globalThis.fetch = realFetch;

console.log(`${n - fail}/${n} lulus`);
process.exit(fail ? 1 : 0);

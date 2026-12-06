// Fungsi bantu: escape HTML, slug, nomor WA, tanggal, kripto.
const enc = new TextEncoder();

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function slugify(s) {
  return (
    String(s || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 70) || "info"
  );
}

// Nomor WhatsApp Indonesia -> format 62xxxxxxxxxx, atau "" jika tidak valid.
export function waNum(s) {
  let d = String(s || "").replace(/\D/g, "");
  if (d.startsWith("0")) d = "62" + d.slice(1);
  if (!d.startsWith("62")) return "";
  return d.length >= 10 && d.length <= 15 ? d : "";
}

export function todayJakarta(now = Date.now()) {
  return new Date(now + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

export function relTime(ymd, now = Date.now()) {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return "";
  const t = Date.parse(ymd + "T00:00:00+07:00");
  if (Number.isNaN(t)) return "";
  const d = Math.floor((now - t) / 864e5);
  if (d <= 0) return "Hari ini";
  if (d === 1) return "Kemarin";
  if (d < 30) return d + " hari lalu";
  if (d < 365) return Math.floor(d / 30) + " bulan lalu";
  return Math.floor(d / 365) + " tahun lalu";
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export function tglIndo(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
  return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : "";
}

// Instagram: hanya tautan reel/post publik. Kembalikan {type,id} atau null.
export function parseIg(url) {
  const m = /^https:\/\/(?:www\.)?instagram\.com\/(reel|reels|p|tv)\/([A-Za-z0-9_-]{5,40})\/?(?:\?.*)?$/.exec(String(url || "").trim());
  if (!m) return null;
  return { type: m[1] === "reels" ? "reel" : m[1], id: m[2] };
}

export function b64uEnc(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function b64uDec(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "=".repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

export function timingEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}

export async function sha256hex(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const KODE = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function randKode(n = 8) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return [...a].map((x) => KODE[x % KODE.length]).join("");
}
export function randId(n = 16) {
  return b64uEnc(crypto.getRandomValues(new Uint8Array(n)));
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

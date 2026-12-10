// Keamanan: header, sesi admin, cek asal permintaan, captcha, validasi gambar.
import { b64uDec, b64uEnc, hmac, timingEqual, sha256hex } from "./util.js";

const COOKIE = "rp_s";
const SESI_DETIK = 12 * 3600;

export function secHeaders(extra = {}) {
  return {
    "content-security-policy":
      "default-src 'self'; script-src 'self' https://challenges.cloudflare.com https://static.cloudflareinsights.com; " +
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src https://*.cdninstagram.com https://*.fbcdn.net; " +
      "frame-src https://www.instagram.com https://challenges.cloudflare.com; connect-src 'self' https://cloudflareinsights.com; " +
      "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'",
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "x-frame-options": "DENY",
    "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "cross-origin-opener-policy": "same-origin",
    ...extra,
  };
}

export function clientKey(request) {
  return request.headers.get("cf-connecting-ip") || "0.0.0.0";
}
export async function ipHash(request, secret) {
  return (await sha256hex((secret || "") + "|" + clientKey(request))).slice(0, 24);
}

// Permintaan yang mengubah data harus berasal dari situs ini sendiri.
export function sameOrigin(request) {
  const o = request.headers.get("origin");
  if (!o) return false;
  return o === new URL(request.url).origin;
}

export async function makeSession(secret, now = Date.now()) {
  const payload = b64uEnc(new TextEncoder().encode(JSON.stringify({ exp: Math.floor(now / 1000) + SESI_DETIK, v: 1 })));
  const sig = b64uEnc(await hmac(secret, payload));
  return `${payload}.${sig}`;
}

export async function readSession(request, secret, now = Date.now()) {
  if (!secret) return false;
  const m = /(?:^|;\s*)rp_s=([^;]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return false;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return false;
  try {
    const expect = await hmac(secret, payload);
    if (!timingEqual(expect, b64uDec(sig))) return false;
    const p = JSON.parse(new TextDecoder().decode(b64uDec(payload)));
    return typeof p.exp === "number" && p.exp > Math.floor(now / 1000);
  } catch {
    return false;
  }
}

export function sessionCookie(value, maxAge = SESI_DETIK) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

// Bandingkan kata sandi tanpa bocor waktu.
export async function passwordOk(given, actual, secret) {
  if (!actual || typeof given !== "string") return false;
  const a = await hmac(secret, "pw|" + given);
  const b = await hmac(secret, "pw|" + actual);
  return timingEqual(a, b);
}

export async function verifyCaptcha(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return env.ALLOW_NO_CAPTCHA === "1";
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip });
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const j = await r.json();
    return j && j.success === true;
  } catch {
    return false;
  }
}

// Terima data URL gambar (jpeg/png/webp) dan periksa isi file, bukan hanya tulisannya.
export function parseImage(dataUrl, maxBytes = 600 * 1024) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
  if (!m) return { error: "Format gambar harus JPG, PNG, atau WebP." };
  const b64 = m[2];
  if (b64.length > maxBytes * 1.37) return { error: "Ukuran gambar terlalu besar." };
  let bytes;
  try {
    bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  } catch {
    return { error: "Gambar rusak." };
  }
  if (bytes.length > maxBytes) return { error: "Ukuran gambar terlalu besar." };
  const mime = m[1];
  const ok =
    (mime === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) ||
    (mime === "image/png" && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) ||
    (mime === "image/webp" && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57);
  if (!ok) return { error: "Isi file tidak sesuai format gambar." };
  return { mime, b64 };
}

export async function notifyEmail(env, subject, text) {
  if (!env.RESEND_API_KEY || !env.NOTIFY_EMAIL) return;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ from: "Radar Pasbar <onboarding@resend.dev>", to: [env.NOTIFY_EMAIL], subject, text }),
    });
  } catch {
    /* notifikasi gagal tidak boleh menggagalkan pengiriman */
  }
}

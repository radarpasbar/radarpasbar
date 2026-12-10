// Router utama Cloudflare Pages Functions.
import { SITE, KAT_IDS, KEC, katById } from "../src/config.js";
import * as D from "../src/db.js";
import * as V from "../src/views.js";
import { handleApi } from "../src/api.js";
import { autoSync } from "../src/ig.js";
import { secHeaders } from "../src/security.js";
import { esc } from "../src/util.js";

const PER = 20;

function html(markup, status = 200, extra = {}) {
  return new Response(markup, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-cache", ...secHeaders(), ...extra } });
}

async function page(request, env) {
  const url = new URL(request.url);
  const p = url.pathname.replace(/\/+$/, "") || "/";
  const sp = url.searchParams;
  const db = env.DB;
  if (!db) return html("<h1>Database belum terhubung</h1>", 500);

  if (p === "/") {
    const [cnt, latest] = await Promise.all([D.counts(db), D.listEntries(db, { limit: 8 })]);
    const body = V.homeBody(cnt, latest.rows);
    return html(V.layout({ path: "/", body, env: { heroHtml: V.heroHtml() }, jsonld: { "@context": "https://schema.org", "@type": "WebSite", name: SITE.nama, url: SITE.url, potentialAction: { "@type": "SearchAction", target: SITE.url + "/cari?q={q}", "query-input": "required name=q" } } }));
  }
  if (p === "/cari") {
    const kat = KAT_IDS.includes(sp.get("kat")) ? sp.get("kat") : "";
    const kec = KEC.includes(sp.get("kec")) ? sp.get("kec") : "";
    const q = (sp.get("q") || "").trim().slice(0, 80);
    const page = Math.min(500, Math.max(1, parseInt(sp.get("p") || "1", 10) || 1));
    const r = await D.listEntries(db, { kat, kec, q, limit: PER, offset: (page - 1) * PER });
    return html(V.layout({ title: kat ? katById(kat).nama : "Cari info", path: "/cari", noindex: !!q || page > 1, body: V.listBody({ ...r, kat, kec, q, page, per: PER }), desc: "Cari lowongan, properti, tempat makan, wisata, dan info daerah Pasaman Barat." }));
  }
  let m = /^\/info\/(\d+)(?:-[a-z0-9-]*)?$/.exec(p);
  if (m) {
    const e = await D.getEntry(db, m[1]);
    if (!e) return html(V.layout({ title: "Tidak ditemukan", body: V.notFoundBody(), noindex: true }), 404);
    const canon = V.entryUrl(e);
    if (p !== canon) return new Response(null, { status: 301, headers: { location: canon, ...secHeaders() } });
    const th = /^\/thumbs\//.test(e.thumb) ? e.thumb : /^\/img\//.test(e.thumb) ? e.thumb : "";
    return html(V.layout({ title: e.judul, desc: (e.desk || e.info || e.caption || e.judul).replace(/\s+/g, " ").slice(0, 160), path: canon, body: V.detailBody(e), jsonld: V.jsonLdEntry(e), image: th || undefined, scripts: ["/assets/app.js"] }));
  }
  if (p === "/pasang") {
    const kat = sp.get("kat") === "properti" ? "properti" : "lowongan";
    return html(V.layout({ title: "Pasang iklan", path: "/pasang", noindex: true, body: V.pasangBody(env.TURNSTILE_SITEKEY, kat), scripts: ["/assets/app.js"] }));
  }
  if (p === "/pasang/status") return html(V.layout({ title: "Cek status iklan", path: "/pasang/status", noindex: true, body: V.statusBody(env.TURNSTILE_SITEKEY), scripts: ["/assets/app.js"] }));
  const sp1 = p.slice(1);
  if (["tentang", "iklan", "syarat", "privasi"].includes(sp1)) {
    const s = V.staticPage(sp1);
    return html(V.layout({ title: s.title, path: p, body: s.body }));
  }
  if (p === "/admin") return html(V.layout({ title: "Admin", path: "/admin", noindex: true, body: V.adminBody(), scripts: ["/assets/admin.js"] }), 200, { "cache-control": "no-store" });
  if (p === "/sitemap.xml") return new Response(V.sitemapXml(await D.allPublished(db)), { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
  m = /^\/img\/([A-Za-z0-9_-]{6,40})$/.exec(p);
  if (m) {
    const im = await D.getImage(db, m[1]);
    if (!im) return new Response("Tidak ditemukan", { status: 404 });
    const bin = Uint8Array.from(atob(im.data_b64), (c) => c.charCodeAt(0));
    return new Response(bin, { headers: { "content-type": im.mime, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox" } });
  }
  return html(V.layout({ title: "Tidak ditemukan", body: V.notFoundBody(), noindex: true }), 404);
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  // Ambil postingan Instagram baru di latar belakang saat ada pengunjung.
  if (context.waitUntil && env.DB && request.method === "GET" && (url.pathname === "/" || url.pathname === "/cari")) context.waitUntil(autoSync(env));
  let res;
  if (url.pathname.startsWith("/api/")) res = await handleApi(request, env, url);
  else if (request.method !== "GET" && request.method !== "HEAD") res = new Response("Metode tidak diizinkan", { status: 405 });
  else {
    try { res = await page(request, env); } catch { res = html("<h1>Terjadi gangguan</h1><p>Coba lagi sebentar.</p>", 500); }
  }
  const h = new Headers(res.headers);
  for (const [k, v] of Object.entries(secHeaders())) if (!h.has(k)) h.set(k, v);
  return new Response(res.body, { status: res.status, headers: h });
}

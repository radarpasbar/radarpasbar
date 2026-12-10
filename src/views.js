// Tampilan HTML (render di server). Semua nilai dari database melewati esc().
import { SITE, KAT, KEC, UMUM, kecLabel, katById } from "./config.js";
import { esc, slugify, waNum, relTime, tglIndo } from "./util.js";
import { isEnded } from "./db.js";

const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Poppins:wght@600;700&display=swap";

export function entryUrl(e) { return `/info/${e.id}-${slugify(e.judul)}`; }
function safeThumb(t) { return /^\/(thumbs\/[A-Za-z0-9._-]+|img\/[A-Za-z0-9_-]+)$/.test(t || "") ? t : ""; }

export function layout({ title, desc, path = "/", body, jsonld, noindex, scripts = [], image, env = {} }) {
  const t = title ? `${title} | ${SITE.nama}` : `${SITE.nama}: ${SITE.tagline}`;
  const d = desc || SITE.tagline;
  const canon = SITE.url + path;
  const img = SITE.url + (image || "/og.png");
  const nav = [["/cari", "Cari"], ["/iklan", "Pasang Iklan"], ["/tentang", "Tentang"]]
    .map(([h, l]) => `<a href="${h}"${path === h ? ' aria-current="page"' : ""}>${l}</a>`).join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(t)}</title><meta name="description" content="${esc(d)}">
${noindex ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${esc(canon)}">`}
<meta property="og:type" content="website"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${esc(d)}"><meta property="og:image" content="${esc(img)}"><meta property="og:url" content="${esc(canon)}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#FFC72C"><link rel="icon" href="/favicon.png"><link rel="apple-touch-icon" href="/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONTS}"><link rel="stylesheet" href="/assets/style.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}
</head><body><a class="skip" href="#isi">Lewati ke isi</a>
<header class="hero${path === "/" ? "" : " hero-s"}"><div class="w"><div class="bar"><a class="mark" href="/"><img src="/favicon.png" alt="" width="30" height="30">RADAR PASBAR</a><nav class="nav" aria-label="Utama">${nav}<a class="wa" href="/pasang?kat=lowongan">+ Pasang Loker Gratis</a></nav></div>
${path === "/" ? env.heroHtml || "" : ""}</div></header>
<main id="isi" class="w">${body}</main>
<footer><div class="w"><b>RADAR PASBAR</b><p>${esc(SITE.tagline)}. Informasi dikumpulkan dari postingan Instagram @radar_pasbar dan kiriman warga, dicek sebisa mungkin. Alamat, jam, dan harga bisa berubah; hubungi pihak terkait sebelum datang.</p>
<div class="flinks"><a href="/tentang">Tentang</a><a href="/iklan">Pasang Iklan</a><a href="/syarat">Syarat Pasang Iklan</a><a href="/privasi">Kebijakan Privasi</a><a href="/pasang/status">Cek Status Iklan</a><a href="${esc(SITE.ig)}" rel="noopener" target="_blank">Instagram</a><a href="https://wa.me/${SITE.wa}" rel="noopener" target="_blank">WhatsApp ${esc(SITE.waTampil)}</a></div></div></footer>
<script src="/assets/common.js" defer></script>${scripts.map((s) => `<script src="${esc(s)}" defer></script>`).join("")}</body></html>`;
}

export function kecOptions(sel, withAll = true, withUmum = false) {
  return (withAll ? `<option value="">Semua kecamatan</option>` : "") +
    KEC.map((k) => `<option value="${esc(k)}"${k === sel ? " selected" : ""}>Kec. ${esc(k)}</option>`).join("") +
    (withUmum ? `<option value="${UMUM}"${sel === UMUM ? " selected" : ""}>Seluruh Pasaman Barat</option>` : "");
}

export function card(e) {
  const k = katById(e.kat) || {};
  const th = safeThumb(e.thumb);
  const ended = isEnded(e);
  const meta = [kecLabel(e.kec), e.wilayah].filter(Boolean).join(" · ");
  return `<a class="item${ended ? " ended" : ""}" href="${entryUrl(e)}"><div class="thumb">${th ? `<img src="${th}" alt="" loading="lazy" width="96" height="96">` : esc(k.pendek || "")}</div>
<div class="t"><span class="kicker">${esc(k.pendek || "")}${k.gratis && !ended ? ' <span class="badge free">Gratis</span>' : ""}${ended ? ' <span class="badge end">Sudah berakhir</span>' : ""}</span>
<h3>${esc(e.judul)}</h3><span class="sub">${esc(meta)}</span>${e.harga ? `<span class="sub"><b>${esc(e.harga)}</b></span>` : ""}</div></a>`;
}

export function homeBody(cnt, latest) {
  const cats = KAT.map((k) => `<a class="cat${k.gratis ? " free" : ""}" data-k="${k.id}" href="/cari?kat=${k.id}"><b>${esc(k.nama)}<i>${cnt.kat[k.id] || 0}</i></b><small>${esc(k.desc)}</small></a>`).join("");
  const kecs = KEC.map((k) => `<a class="chip" href="/cari?kec=${encodeURIComponent(k)}">${esc(k)}<i>${cnt.kec[k] || 0}</i></a>`).join("");
  return `<section><div class="sh"><h2>Cari berdasarkan kategori</h2></div><div class="cats">${cats}</div></section>
<section><div class="sh"><h2>Terbaru</h2><a href="/cari">Lihat semua</a></div><div class="list">${latest.length ? latest.map(card).join("") : '<div class="empty">Belum ada info.</div>'}</div></section>
<section><div class="sh"><h2>Per kecamatan</h2></div><div class="chips">${kecs}</div></section>
<section><div class="twocol"><div class="box"><h3>Punya lowongan kerja?</h3><p>Pasang gratis. Isi formulir, kami periksa, lalu tayang.</p><a class="btn" href="/pasang?kat=lowongan">Pasang lowongan</a></div>
<div class="box"><h3>Mengontrakkan, mengekos, atau menjual?</h3><p>Pasang properti Anda di sini. Tayang gratis selama masa perkenalan.</p><a class="btn" href="/pasang?kat=properti">Pasang properti</a></div></div></section>`;
}

export function heroHtml(kec = "") {
  return `<div class="herobody"><h1>Semua info Pasaman Barat, satu tempat.</h1><p>Lowongan, kontrakan dan kos, tempat makan, wisata, dan cerita daerah. Dari postingan @radar_pasbar, dirapikan agar mudah dicari.</p>
<form class="search" action="/cari" method="get" role="search"><input type="search" name="q" maxlength="80" placeholder="Cari: loker, kos, bakso, Air Bangis…" aria-label="Kata kunci"><select name="kec" aria-label="Kecamatan">${kecOptions(kec)}</select><button type="submit">Cari</button></form>
<div class="seringrow"><span>Sering dicari:</span><a class="chip" href="/cari?kat=lowongan">Loker</a><a class="chip" href="/cari?kat=properti">Kontrakan &amp; kos</a><a class="chip" href="/cari?kat=kuliner">Makan</a><a class="chip" href="/cari?kat=wisata">Wisata</a></div></div>`;
}

export function listBody({ rows, total, kat, kec, q, page, per }) {
  const kt = kat && katById(kat);
  const chips = [`<a class="chip" href="${qs({ kec, q })}" aria-pressed="${!kat}">Semua</a>`]
    .concat(KAT.map((k) => `<a class="chip" href="${qs({ kat: k.id, kec, q })}" aria-pressed="${kat === k.id}">${esc(k.pendek)}</a>`)).join("");
  const pages = Math.max(1, Math.ceil(total / per));
  const pager = pages > 1 ? `<nav class="pager" aria-label="Halaman">${page > 1 ? `<a class="btn ghost" href="${qs({ kat, kec, q, p: page - 1 })}">Sebelumnya</a>` : ""}<span class="sub" style="align-self:center">Halaman ${page} dari ${pages}</span>${page < pages ? `<a class="btn ghost" href="${qs({ kat, kec, q, p: page + 1 })}">Berikutnya</a>` : ""}</nav>` : "";
  return `<div class="page"><h1>${esc(kt ? kt.nama : "Cari info Pasaman Barat")}</h1>${kt ? `<p class="lead">${esc(kt.desc)}</p>` : ""}
<form class="filters" action="/cari" method="get">${kat ? `<input type="hidden" name="kat" value="${esc(kat)}">` : ""}<input type="search" name="q" value="${esc(q || "")}" maxlength="80" placeholder="Kata kunci" aria-label="Kata kunci"><select name="kec" data-auto aria-label="Kecamatan">${kecOptions(kec)}</select></form>
<div class="chips">${chips}</div><p class="count">${total} hasil${kec ? " di Kec. " + esc(kec) : ""}${q ? ` untuk “${esc(q)}”` : ""}</p>
<div class="list">${rows.length ? rows.map(card).join("") : '<div class="empty">Belum ada yang cocok. Coba kata kunci lain atau pilih Semua kecamatan.</div>'}</div>${pager}</div>`;
}
function qs(o) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v && !(k === "p" && v === 1)) p.set(k, v);
  const s = p.toString();
  return "/cari" + (s ? "?" + s : "");
}

export function detailBody(e) {
  const k = katById(e.kat) || {};
  const ended = isEnded(e);
  const th = safeThumb(e.thumb);
  const wa = waNum(e.kontak);
  const row = (a, b) => (b ? `<div><dt>${a}</dt><dd>${b}</dd></div>` : "");
  const foto = e.ig_kind === "IMAGE" && th; // foto tunggal tidak perlu tombol putar
  const player = !foto && e.ig_id && /^[A-Za-z0-9_-]{5,40}$/.test(e.ig_id) && ["reel", "p", "tv"].includes(e.ig_type)
    ? `<div class="player" data-ig="${esc(e.ig_type)}/${esc(e.ig_id)}"${e.ig_media_id && e.ig_kind === "VIDEO" ? ' data-direct="1"' : ""}>${th ? `<img src="${th}" alt="Cuplikan video ${esc(e.judul)}">` : ""}<button class="play" type="button" aria-label="Putar video"><span>▶</span></button></div>`
    : th ? `<div class="player"><img src="${th}" alt="${esc(e.judul)}"></div>` : "";
  const igLink = e.ig_id ? `https://www.instagram.com/${e.ig_type === "p" ? "p" : e.ig_type}/${e.ig_id}/` : "";
  const waLink = wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya lihat info "${e.judul}" di Radar Pasbar.`)}` : "";
  const caption = String(e.caption || "").trim();
  const desk = caption && /Selengkapnya ada di postingan Instagram/.test(e.desk || "") ? "" : e.desk;
  return `<article class="post" data-id="${e.id}"><a class="back" href="/cari?kat=${esc(e.kat)}">← ${esc(k.nama || "Kembali")}</a>
<div class="postgrid"><div>${player}${igLink ? `<p class="note"><a class="track" data-f="ig" href="${esc(igLink)}" target="_blank" rel="noopener">${e.ig_type === "reel" || e.ig_kind === "VIDEO" ? "Tidak ada suara? Tonton di Instagram" : "Buka di Instagram"}</a></p>` : ""}</div>
<div><span class="kicker">${esc(k.nama || "")}${ended ? ' <span class="badge end">Sudah berakhir</span>' : ""}</span><h1>${esc(e.judul)}</h1>
${ended ? '<div class="warn">Info ini sudah berakhir atau tidak berlaku lagi. Disimpan sebagai arsip.</div>' : ""}
<div class="acts">${waLink ? `<a class="btn track" data-f="wa" href="${esc(waLink)}" target="_blank" rel="noopener">Hubungi lewat WhatsApp</a>` : ""}<button class="btn ghost" type="button" id="bagi" data-t="${esc(e.judul)}">Bagikan</button></div>
<dl class="facts">${row("Kecamatan", esc(kecLabel(e.kec)))}${row("Wilayah", esc(e.wilayah))}${row("Alamat", esc(e.alamat))}${row("Waktu", esc(e.waktu))}${row(e.kat === "lowongan" ? "Gaji" : "Harga", esc(e.harga))}${row("Kontak", esc(e.kontak))}${row("Keterangan", esc(e.info))}${row("Diposting", esc(tglIndo(e.tgl)) + (e.tgl ? " (" + esc(relTime(e.tgl)) + ")" : ""))}</dl>
${desk ? `<div class="prose">${esc(desk)}</div>` : ""}${caption ? `<h2 class="caphead">Caption dari Instagram</h2><div class="prose">${esc(caption)}</div>` : ""}
<p class="note">${e.kat === "properti" || e.harga ? "Harga dan ketersediaan bisa berubah. " : ""}Selalu konfirmasi langsung ke pihak terkait sebelum datang atau mentransfer uang. Radar Pasbar hanya menayangkan informasi, bukan pihak yang bertransaksi.</p>
<p class="note">Ada yang keliru? <a href="https://wa.me/${SITE.wa}?text=${encodeURIComponent("Koreksi info: " + e.judul + " (#" + e.id + ")")}" target="_blank" rel="noopener">Laporkan lewat WhatsApp</a>.</p></div></div></article>`;
}

export function jsonLdEntry(e) {
  const base = { "@context": "https://schema.org", name: e.judul, description: (e.desk || e.info || e.caption || e.judul).slice(0, 300), url: SITE.url + entryUrl(e) };
  if (e.kat === "lowongan") return { ...base, "@type": "WebPage" };
  return { ...base, "@type": "Article", headline: e.judul, datePublished: e.tgl || undefined, publisher: { "@type": "Organization", name: SITE.nama } };
}

export function formHtml({ sitekey, kat = "lowongan", revisi = false, imgRequired = true }) {
  const kopt = KAT.filter((k) => ["lowongan", "properti"].includes(k.id)).map((k) => `<option value="${k.id}"${k.id === kat ? " selected" : ""}>${esc(k.nama)}</option>`).join("");
  return `<form id="kirim" class="f" novalidate data-revisi="${revisi ? 1 : 0}" autocomplete="off">
<label>Jenis iklan<select name="kat" required>${kopt}</select></label>
<label>Judul<input name="judul" maxlength="100" required placeholder="Contoh: Dibutuhkan Kasir Toko"></label>
<label>Kecamatan<select name="kec" required>${kecOptions("", false, true)}</select></label>
<label>Wilayah / nagari / jorong<input name="wilayah" maxlength="80" placeholder="Contoh: Simpang Empat"></label>
<label class="full">Alamat lengkap<input name="alamat" maxlength="200" placeholder="Jalan, patokan terdekat"></label>
<label><span id="l-waktu">Batas lamaran / waktu</span><input name="waktu" maxlength="80" placeholder="Contoh: sampai 20 Desember 2026"></label>
<label><span id="l-harga">Gaji / harga</span><input name="harga" maxlength="80" placeholder="Contoh: Rp1.800.000 per bulan"></label>
<label>Nomor WhatsApp (untuk dihubungi pelamar/pembeli)<input name="kontak" maxlength="30" inputmode="tel" required placeholder="08xxxxxxxxxx"></label>
<label>Nama pemasang / perusahaan<input name="pemasang" maxlength="80" required></label>
<label class="full">Keterangan (syarat, spesifikasi, fasilitas)<textarea name="desk" maxlength="1500" required></textarea></label>
<label class="full">Poster atau foto (JPG/PNG, otomatis dikecilkan)<input name="gambar" type="file" accept="image/jpeg,image/png,image/webp"${imgRequired ? " required" : ""}><img id="prev" class="preview" alt="" hidden></label>
<label class="full">Tautan postingan Instagram (opsional)<input name="ig" maxlength="200" placeholder="https://www.instagram.com/reel/…"></label>
<label class="chk full"><input type="checkbox" name="setuju" required><span>Saya sudah membaca <a href="/syarat" target="_blank">Syarat Pasang Iklan</a> dan memastikan iklan saya sesuai pedoman Radar Pasbar. Saya paham iklan dapat ditolak atau diminta direvisi.</span></label>
<div class="hp" aria-hidden="true"><label>Jangan diisi<input name="website" tabindex="-1" autocomplete="off"></label></div>
${sitekey ? `<div class="cf-turnstile full" data-sitekey="${esc(sitekey)}"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ""}
<div class="full"><button class="btn" type="submit" id="go">${revisi ? "Kirim ulang revisi" : "Kirim untuk diperiksa"}</button> <span id="msg" role="status"></span></div></form>`;
}

export function pasangBody(sitekey, kat) {
  return `<div class="page"><h1>Pasang iklan</h1><p class="lead">Isi formulir berikut. Tim Radar Pasbar akan memeriksa dulu sebelum tayang. Lowongan kerja gratis.</p>
<div id="hasil" hidden></div>${formHtml({ sitekey, kat })}</div>`;
}

export function statusBody(sitekey) {
  return `<div class="page"><h1>Cek status iklan</h1><p class="lead">Masukkan kode tiket dan nomor WhatsApp yang dipakai saat mengirim.</p>
<form id="cek" class="f"><label>Kode tiket<input name="ticket" maxlength="12" required style="text-transform:uppercase"></label><label>Nomor WhatsApp<input name="kontak" inputmode="tel" required></label><div class="full"><button class="btn" type="submit">Cek</button> <span id="msg" role="status"></span></div></form>
<div id="hasil" hidden></div><div id="revwrap" hidden><h2 style="margin:24px 0 10px">Perbaiki iklan</h2>${formHtml({ sitekey, revisi: true, imgRequired: false })}</div></div>`;
}

const STATIC = {
  tentang: ["Tentang Radar Pasbar", `<p class="lead">Radar Pasbar adalah media warga Pasaman Barat yang menghadirkan informasi lokal dengan perspektif global. Di Instagram kami diikuti lebih dari 10 ribu orang.</p>
<div class="box"><h3>Untuk apa situs ini?</h3><p>Postingan Instagram cepat tenggelam. Situs ini merapikan setiap info menjadi halaman yang bisa dicari: lowongan kerja, kontrakan dan kos di Simpang Empat, tanah dan rumah dijual, tempat makan, wisata, serta cerita sejarah dan budaya daerah, lengkap per kecamatan.</p></div>
<div class="box" style="margin-top:12px"><h3>Cara kerja</h3><ul><li>Info diambil dari postingan @radar_pasbar dan kiriman warga.</li><li>Setiap kiriman diperiksa dahulu sebelum tayang.</li><li>Kami tidak berjualan atau menerima transaksi di sini. Urusan jual beli dan lamaran langsung antara Anda dan pihak terkait.</li></ul></div>
<div class="box" style="margin-top:12px"><h3>Hubungi kami</h3><p>Iklan dan kerja sama: WhatsApp <a href="https://wa.me/${SITE.wa}">${SITE.waTampil}</a>, Instagram <a href="${SITE.ig}" target="_blank" rel="noopener">@radar_pasbar</a>, email ${SITE.email}.</p></div>`],
  iklan: ["Pasang iklan di Radar Pasbar", `<p class="lead">Jangkau warga Pasaman Barat yang sedang mencari. Pengikut Instagram kami lebih dari 10 ribu.</p>
<div class="twocol"><div class="box"><h3>Lowongan kerja <span class="badge free">Gratis</span></h3><ul><li>Isi sendiri lewat formulir, sertakan poster</li><li>Diperiksa sebelum tayang</li><li>Tayang ${SITE.masaTayangHari} hari</li></ul><p><a class="btn" href="/pasang?kat=lowongan">Pasang lowongan</a></p></div>
<div class="box"><h3>Properti <span class="badge free">Gratis masa perkenalan</span></h3><ul><li>Kontrakan, kos, tanah, dan rumah dijual</li><li>Foto dan spesifikasi lengkap</li><li>Tayang ${SITE.masaTayangHari} hari; paket berbayar menyusul</li></ul><p><a class="btn" href="/pasang?kat=properti">Pasang properti</a></p></div></div>
<div class="box" style="margin-top:12px"><h3>Ingin dipromosikan di Instagram juga?</h3><p>Tanyakan paket konten Reels dan carousel lewat WhatsApp <a href="https://wa.me/${SITE.wa}">${SITE.waTampil}</a>.</p></div>`],
  syarat: ["Syarat pasang iklan", `<p class="lead">Dengan mengirim iklan, Anda menyetujui hal berikut.</p><div class="box"><ul><li>Iklan harus benar, jelas, dan dapat dihubungi. Cantumkan alamat dan kontak yang aktif.</li><li>Iklan wajib mengikuti pedoman Radar Pasbar. Radar Pasbar berhak menolak, meminta revisi, atau menurunkan iklan kapan saja tanpa kewajiban ganti rugi.</li><li>Iklan yang ditolak atau perlu revisi akan disertai catatan alasan. Anda dapat memperbaikinya lewat halaman Cek Status.</li><li>Lowongan tidak boleh memungut biaya dari pelamar.</li><li>Pemasang bertanggung jawab penuh atas isi, foto, dan poster yang dikirim, termasuk hak atas gambar tersebut.</li><li>Radar Pasbar tidak menjadi pihak dalam transaksi atau hubungan kerja antara pemasang dan pengguna.</li><li>Iklan tayang ${SITE.masaTayangHari} hari, lalu ditandai berakhir. Syarat dan masa tayang dapat berubah.</li></ul></div>`],
  privasi: ["Kebijakan privasi", `<p class="lead">Kami mengumpulkan sesedikit mungkin data.</p><div class="box"><ul><li><b>Pengunjung:</b> tidak perlu akun. Kami mencatat jumlah kunjungan dan klik secara agregat tanpa menyimpan identitas. Statistik kunjungan juga memakai Cloudflare Web Analytics yang tidak memakai cookie pelacak.</li><li><b>Pemasang iklan:</b> nomor WhatsApp, nama, dan isi iklan disimpan untuk pemeriksaan dan penayangan. Nomor WhatsApp yang Anda cantumkan akan tampil publik pada iklan yang tayang.</li><li>Alamat IP dipakai singkat untuk pembatasan penyalahgunaan dan disimpan dalam bentuk acak (hash), bukan IP asli.</li><li>Pemutar video memuat konten dari Instagram hanya setelah Anda menekan tombol putar. Saat itu Instagram dapat menerapkan kebijakannya sendiri.</li><li>Untuk meminta iklan dihapus, hubungi WhatsApp ${SITE.waTampil}.</li></ul></div>`],
};
export function staticPage(name) {
  const p = STATIC[name];
  return p ? { title: p[0], body: `<div class="page"><h1>${esc(p[0])}</h1>${p[1]}</div>` } : null;
}

export function notFoundBody() {
  return `<div class="page"><h1>Halaman tidak ditemukan</h1><p class="lead">Mungkin tautannya salah atau info sudah dihapus.</p><a class="btn" href="/cari">Cari info</a></div>`;
}

export function adminBody() {
  return `<div class="page"><h1>Admin</h1><div id="app"><noscript>Aktifkan JavaScript.</noscript></div></div>`;
}

export function sitemapXml(list) {
  const u = (p, d) => `<url><loc>${SITE.url}${p}</loc>${d ? `<lastmod>${new Date(d).toISOString().slice(0, 10)}</lastmod>` : ""}</url>`;
  const fixed = ["/", "/cari", "/iklan", "/tentang", "/syarat", "/privasi", ...KAT.map((k) => "/cari?kat=" + k.id)].map((p) => u(p.replace(/&/g, "&amp;"))).join("");
  const items = list.map((e) => u(entryUrl(e), e.updated_at || e.published_at)).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${fixed}${items}</urlset>`;
}

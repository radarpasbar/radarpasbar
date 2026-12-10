(function () {
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const hit = (id, f) => { try { fetch("/api/hit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: +id, f: f }), keepalive: true }); } catch (e) {} };

  // ---- halaman detail ----
  const post = $(".post");
  if (post) {
    const id = post.dataset.id;
    hit(id, "views");
    post.addEventListener("click", function (ev) { const a = ev.target.closest(".track"); if (a) hit(id, a.dataset.f); });
    const pl = $(".player[data-ig]");
    if (pl) {
      const embed = function (m) {
        const f = document.createElement("iframe");
        f.src = "https://www.instagram.com/" + m[1] + "/" + m[2] + "/embed/";
        f.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture"); f.title = "Video Instagram"; f.allowFullscreen = true; f.setAttribute("loading", "lazy");
        pl.replaceChildren(f);
      };
      const play = pl.querySelector(".play");
      play.addEventListener("click", async function () {
        const m = /^(reel|p|tv)\/([A-Za-z0-9_-]{5,40})$/.exec(pl.dataset.ig);
        if (!m) return;
        if (!pl.dataset.direct) return embed(m);
        play.disabled = true;
        let j = {};
        try { j = await (await fetch("/api/video?id=" + encodeURIComponent(id))).json(); } catch (e) {}
        if (!j.url) return embed(m);
        const v = document.createElement("video");
        v.controls = true; v.autoplay = true; v.playsInline = true; v.src = j.url;
        v.addEventListener("error", function () { embed(m); });
        pl.replaceChildren(v);
        const p = v.play(); if (p) p.catch(function () {});
      });
    }
    const b = $("#bagi");
    if (b) b.addEventListener("click", async function () {
      const data = { title: b.dataset.t, url: location.href };
      try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { return; }
      try { await navigator.clipboard.writeText(location.href); b.textContent = "Tautan disalin"; } catch (e) { prompt("Salin tautan:", location.href); }
    });
  }

  // ---- formulir ----
  function setLabels(f) {
    const lw = $("#l-waktu"), lh = $("#l-harga"), prop = f.kat.value === "properti";
    if (lw) lw.textContent = prop ? "Keterangan waktu (opsional)" : "Batas lamaran";
    if (lh) lh.textContent = prop ? "Harga" : "Gaji (opsional)";
  }
  function fields(f) {
    const o = {};
    ["kat", "judul", "kec", "wilayah", "alamat", "waktu", "harga", "kontak", "pemasang", "desk", "ig", "website"].forEach(function (k) { o[k] = f[k].value; });
    o.setuju = f.setuju.checked;
    const t = f.querySelector('[name="cf-turnstile-response"]');
    o.captcha = t ? t.value : "";
    return o;
  }
  function bindForm(f, onDone) {
    setLabels(f);
    f.kat.addEventListener("change", function () { setLabels(f); });
    const prev = $("#prev", f);
    f.gambar.addEventListener("change", function () {
      const file = f.gambar.files[0];
      if (file && prev) { prev.src = URL.createObjectURL(file); prev.hidden = false; }
    });
    f.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      const msg = $("#msg", f), go = $("#go", f);
      if (!f.checkValidity()) { f.reportValidity(); return; }
      go.disabled = true; msg.textContent = "Mengirim…";
      try {
        const o = fields(f);
        if (f.gambar.files[0]) o.gambar = await RP.resize(f.gambar.files[0]);
        if (f.dataset.revisi === "1") { o.ticket = f.dataset.ticket; o.kontak = f.dataset.wa || o.kontak; }
        const j = await RP.post(f.dataset.revisi === "1" ? "/api/revisi" : "/api/kirim", o);
        if (j.ok) { onDone(j, f); }
        else { msg.textContent = j.error || "Gagal mengirim."; go.disabled = false; if (window.turnstile) try { turnstile.reset(); } catch (e) {} }
      } catch (e) { msg.textContent = e.message || "Gagal mengirim."; go.disabled = false; }
    });
  }

  const kf = $("#kirim");
  const hasil = $("#hasil");
  if (kf && !$("#cek")) {
    bindForm(kf, function (j) {
      kf.hidden = true;
      hasil.hidden = false;
      hasil.replaceChildren(
        RP.el("div", { class: "ok" }, [
          RP.el("b", { text: "Terkirim. Menunggu pemeriksaan." }),
          RP.el("p", { text: "Simpan kode tiket ini untuk mengecek status atau memperbaiki iklan:" }),
          RP.el("span", { class: "ticket", text: j.ticket }),
          RP.el("p", { text: "Cek status di menu Cek Status Iklan di bagian bawah halaman, memakai kode ini dan nomor WhatsApp Anda." })
        ])
      );
      window.scrollTo(0, 0);
    });
  }

  // ---- cek status ----
  const cek = $("#cek");
  if (cek) {
    const rf = $("#kirim"), wrap = $("#revwrap");
    cek.addEventListener("submit", async function (ev) {
      ev.preventDefault();
      const msg = $("#msg", cek);
      msg.textContent = "Memeriksa…";
      const j = await RP.post("/api/status", { ticket: cek.ticket.value, kontak: cek.kontak.value });
      if (!j.ok) { msg.textContent = j.error || "Gagal."; return; }
      msg.textContent = "";
      const labels = { menunggu: "Menunggu pemeriksaan", terbit: "Sudah tayang", revisi: "Perlu revisi", ditolak: "Ditolak" };
      const box = RP.el("div", { class: j.status === "terbit" ? "ok" : j.status === "menunggu" ? "warn" : "err" }, [
        RP.el("b", { text: j.judul + ": " + (labels[j.status] || j.status) })
      ]);
      if (j.catatan) box.append(RP.el("p", { text: "Catatan: " + j.catatan }));
      if (j.url) box.append(RP.el("p", {}, [RP.el("a", { href: j.url, text: "Lihat iklan" })]));
      hasil.hidden = false; hasil.replaceChildren(box);
      if (j.status === "revisi" && j.data) {
        wrap.hidden = false;
        Object.keys(j.data).forEach(function (k) { if (rf[k]) rf[k].value = j.data[k]; });
        rf.dataset.ticket = cek.ticket.value.trim().toUpperCase(); rf.dataset.wa = cek.kontak.value;
        rf.setuju.checked = false;
        setLabels(rf);
      } else wrap.hidden = true;
    });
    bindForm(rf, function () {
      wrap.hidden = true;
      hasil.replaceChildren(RP.el("div", { class: "ok" }, [RP.el("b", { text: "Revisi terkirim. Menunggu pemeriksaan ulang." })]));
    });
  }
})();

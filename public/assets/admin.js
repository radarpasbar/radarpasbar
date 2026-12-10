(function () {
  "use strict";
  const app = document.getElementById("app");
  const E = RP.el;
  const KAT = { lowongan: "Lowongan", properti: "Properti", kuliner: "Tempat Makan", wisata: "Wisata", sejarah: "Sejarah", info: "Info Daerah" };
  const KEC = ["Pasaman", "Sungai Aur", "Lembah Melintang", "Kinali", "Luhak Nan Duo", "Ranah Batahan", "Koto Balingka", "Sungai Beremas", "Talamau", "Gunung Tuleh", "Sasak Ranah Pasisie", "Umum"];
  const ST = ["menunggu", "revisi", "terbit", "ditolak", "semua"];
  let tab = "menunggu";

  async function api(path, body) {
    if (body === undefined) { const r = await fetch(path, { credentials: "same-origin" }); return r.json().catch(() => ({})); }
    return RP.post(path, body);
  }
  const clear = () => app.replaceChildren();
  const btn = (t, cls, fn) => { const b = E("button", { type: "button", class: "btn " + (cls || ""), text: t }); b.addEventListener("click", fn); return b; };

  function login(err) {
    clear();
    const pw = E("input", { type: "password", autocomplete: "current-password", required: "", "aria-label": "Kata sandi" });
    const msg = E("p", { class: "note", role: "status", text: err || "" });
    const f = E("form", { class: "f" }, [E("label", {}, ["Kata sandi admin", pw]), E("div", { class: "full" }, [E("button", { class: "btn", type: "submit", text: "Masuk" }), msg])]);
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const j = await api("/api/admin/login", { password: pw.value });
      if (j.ok) main(); else msg.textContent = j.error || "Gagal.";
    });
    app.append(f);
    pw.focus();
  }

  async function main() {
    const me = await api("/api/admin/me");
    if (!me.ok) return login();
    clear();
    const tabs = E("div", { class: "tabs" });
    ST.concat(["statistik", "instagram"]).forEach((s) => {
      const c = E("button", { class: "chip", type: "button", text: s[0].toUpperCase() + s.slice(1), "aria-pressed": String(tab === s) });
      c.addEventListener("click", () => { tab = s; main(); });
      tabs.append(c);
    });
    tabs.append(btn("+ Tambah", "", () => editor(null)), btn("Keluar", "ghost", async () => { await api("/api/admin/logout", {}); login(); }));
    app.append(tabs);
    const box = E("div", { class: "list" });
    app.append(box);
    if (tab === "statistik") return stats(box);
    if (tab === "instagram") return instagram(box);
    const j = await api("/api/admin/entries?status=" + tab);
    if (!j.ok) return login();
    if (!j.rows.length) box.append(E("div", { class: "empty", text: "Kosong." }));
    j.rows.forEach((e) => box.append(row(e)));
  }

  function row(e) {
    const note = E("textarea", { class: "queue-note", placeholder: "Catatan untuk pemasang (wajib untuk Revisi/Tolak)", maxlength: "500" });
    note.value = e.catatan || "";
    const act = async (status) => {
      const j = await api("/api/admin/status", { id: e.id, status, catatan: note.value });
      if (j.ok) main(); else alert(j.error);
    };
    const meta = [KAT[e.kat], e.kec, e.wilayah, e.kontak].filter(Boolean).join(" · ");
    const kids = [
      E("div", {}, [E("span", { class: "st " + e.status, text: e.status }), E("span", { class: "sub", text: " #" + e.id + " · " + e.sumber + (e.ticket ? " · tiket " + e.ticket : "") })]),
      E("h3", { text: e.judul }), E("span", { class: "sub", text: meta }),
    ];
    if (e.desk) kids.push(E("p", { class: "sub", text: e.desk.slice(0, 400) }));
    if (e.thumb) kids.push(E("img", { class: "preview", src: e.thumb, alt: "", loading: "lazy" }));
    if (e.status !== "terbit" || e.sumber === "kiriman") kids.push(note);
    kids.push(E("div", { class: "arow2" }, [
      e.status !== "terbit" ? btn("Terbitkan", "", () => act("terbit")) : E("a", { class: "btn ghost", href: "/info/" + e.id, text: "Lihat" }),
      btn("Revisi", "ghost", () => act("revisi")), btn("Tolak", "ghost", () => act("ditolak")),
      btn("Edit", "ghost", () => editor(e)),
      btn("Hapus", "ghost", async () => { if (e.confirm) { const j = await api("/api/admin/delete", { id: e.id }); if (j.ok) main(); } else { e.confirm = 1; alert("Tekan Hapus sekali lagi untuk menghapus permanen."); } }),
    ]));
    return E("div", { class: "acard" }, kids);
  }

  async function instagram(box) {
    const j = await api("/api/admin/ig");
    if (!j.ok) return login();
    const msg = E("p", { class: "note", role: "status", text: j.error ? "Galat terakhir: " + j.error : "" });
    const kids = [msg];
    if (j.connected) {
      const info = "Terhubung: @" + j.username + " · " + j.linked + " postingan tertaut · arsip lama: " + (j.backfillDone ? "lengkap" : "belum lengkap") +
        (j.lastSync ? " · sinkron terakhir " + new Date(j.lastSync).toLocaleString("id-ID") : "");
      const go = btn("Ambil semua / sinkron sekarang", "", async () => {
        go.disabled = true;
        let total = 0;
        for (let i = 0; i < 600; i++) {
          const r = await api("/api/admin/ig/sync", {});
          if (!r.ok) { msg.textContent = (r.error || "Gagal.") + " Tekan tombol lagi untuk melanjutkan."; break; }
          total += r.added;
          msg.textContent = "Masuk " + total + " postingan" + (r.done ? ". Selesai. Iklan/lowongan ada di tab Menunggu." : "… biarkan halaman terbuka.");
          if (r.done && !r.added) break;
        }
        go.disabled = false;
      });
      kids.unshift(E("p", { text: info }), E("div", { class: "arow2" }, [go, btn("Putuskan", "ghost", async () => { if (confirm("Putuskan Instagram?")) { await api("/api/admin/ig/disconnect", {}); main(); } })]));
    } else {
      const t = E("input", { type: "password", autocomplete: "off", "aria-label": "Token Instagram" });
      kids.unshift(E("p", { text: "Tempel token dari dashboard Meta (developers.facebook.com). Token disimpan terenkripsi." }), E("label", {}, ["Token akses Instagram", t]),
        btn("Hubungkan", "", async () => { const r = await api("/api/admin/ig/connect", { token: t.value }); if (r.ok) main(); else msg.textContent = r.error || "Gagal."; }));
    }
    box.append(E("div", { class: "acard" }, kids));
  }

  async function stats(box) {
    const j = await api("/api/admin/stats");
    if (!j.ok) return login();
    if (!j.rows.length) return box.append(E("div", { class: "empty", text: "Belum ada data 30 hari terakhir." }));
    const t = E("table", { class: "table" }, [E("thead", {}, [E("tr", {}, ["Judul", "Dilihat", "WA", "IG"].map((h) => E("th", { text: h })))])]);
    const tb = E("tbody");
    j.rows.forEach((r) => tb.append(E("tr", {}, [r.judul, r.views, r.wa, r.ig].map((v) => E("td", { text: String(v) })))));
    t.append(tb);
    box.append(E("div", { class: "tscroll" }, [t]));
  }

  function editor(e) {
    clear();
    e = e || { kat: "kuliner", kec: "Pasaman", status: "terbit", tgl: new Date().toISOString().slice(0, 10) };
    const f = E("form", { class: "f" });
    const field = (name, label, type, extra) => {
      const i = type === "textarea" ? E("textarea", { name }) : E("input", Object.assign({ name, type: type || "text" }, extra || {}));
      i.value = e[name] ?? "";
      const l = E("label", { class: type === "textarea" || name === "alamat" ? "full" : "" }, [label, i]);
      f.append(l); return i;
    };
    const sel = (name, label, opts, val) => {
      const s = E("select", { name }); opts.forEach(([v, t]) => { const o = E("option", { value: v, text: t }); if (v === val) o.selected = true; s.append(o); });
      f.append(E("label", {}, [label, s])); return s;
    };
    sel("kat", "Kategori", Object.entries(KAT), e.kat);
    field("judul", "Judul", "text", { maxlength: "100", required: "" });
    sel("kec", "Kecamatan", KEC.map((k) => [k, k]), e.kec);
    field("wilayah", "Wilayah"); field("alamat", "Alamat"); field("waktu", "Waktu"); field("harga", "Harga / gaji");
    field("kontak", "Kontak"); field("info", "Keterangan singkat / sumber"); field("tgl", "Tanggal posting (YYYY-MM-DD)");
    field("desk", "Deskripsi", "textarea");
    field("caption", "Caption Instagram (terisi otomatis bila Instagram terhubung)", "textarea");
    const ig = field("ig", "Tautan Instagram (reel/post)", "text");
    ig.value = e.ig_id ? `https://www.instagram.com/${e.ig_type}/${e.ig_id}/` : "";
    const th = field("thumb", "Thumbnail (path)");
    const file = E("input", { type: "file", accept: "image/jpeg,image/png,image/webp" });
    f.append(E("label", { class: "full" }, ["Unggah gambar baru (otomatis dikecilkan)", file]));
    const hari = field("hari", "Tayang berapa hari (kosong = tanpa batas; isi untuk mengatur ulang)", "number", { min: "1", max: "3650" });
    hari.value = "";
    const ber = E("input", { type: "checkbox", name: "berakhir" }); ber.checked = !!e.berakhir;
    f.append(E("label", { class: "chk full" }, [ber, E("span", { text: "Tandai sudah berakhir" })]));
    const st = sel("status", "Status", ["terbit", "menunggu", "revisi", "ditolak"].map((s) => [s, s]), e.status);
    const cat = field("catatan", "Catatan untuk pemasang");
    const msg = E("span", { role: "status" });
    f.append(E("div", { class: "full arow2" }, [E("button", { class: "btn", type: "submit", text: "Simpan" }), btn("Batal", "ghost", main), msg]));
    f.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const o = { id: e.id, keepExpiry: !hari.value };
      ["kat", "judul", "kec", "wilayah", "alamat", "waktu", "harga", "kontak", "info", "tgl", "desk", "caption", "ig", "thumb", "status", "catatan"].forEach((k) => (o[k] = f[k].value));
      o.hari = hari.value; o.berakhir = ber.checked;
      try { if (file.files[0]) o.gambar = await RP.resize(file.files[0]); } catch (x) { msg.textContent = x.message; return; }
      const j = await api("/api/admin/save", o);
      if (j.ok) main(); else msg.textContent = j.error || "Gagal.";
    });
    app.append(f);
  }
  main();
})();

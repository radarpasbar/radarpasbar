(function () {
  "use strict";
  window.RP = {
    post: async function (url, obj) {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(obj), credentials: "same-origin" });
      let j = {};
      try { j = await r.json(); } catch (e) {}
      if (!r.ok && !j.error) j.error = "Gagal (" + r.status + ").";
      return j;
    },
    // Kecilkan gambar di peramban sebelum diunggah (maks 1280px, JPEG).
    resize: function (file, max, q) {
      max = max || 1280; q = q || 0.8;
      return new Promise(function (ok, no) {
        const u = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          const k = Math.min(1, max / Math.max(im.width, im.height));
          const c = document.createElement("canvas");
          c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
          c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
          URL.revokeObjectURL(u);
          let d = c.toDataURL("image/jpeg", q);
          if (d.length > 780000) d = c.toDataURL("image/jpeg", 0.6);
          ok(d);
        };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error("Gambar tidak bisa dibaca.")); };
        im.src = u;
      });
    },
    el: function (t, attrs, kids) {
      const e = document.createElement(t);
      for (const k in attrs || {}) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
      (kids || []).forEach(function (c) { e.append(c); });
      return e;
    }
  };
  document.querySelectorAll("select[data-auto]").forEach(function (s) { s.addEventListener("change", function () { s.form.submit(); }); });
})();

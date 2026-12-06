// Membuat db/seed.sql dari data/entries.json. Jalankan: node scripts/make-seed.mjs
import { readFileSync, writeFileSync } from "node:fs";
const list = JSON.parse(readFileSync(new URL("../data/entries.json", import.meta.url), "utf8"));
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
const base = Date.now();
const lines = ["-- Dibuat otomatis oleh scripts/make-seed.mjs. Jalankan SEKALI saja."];
list.forEach((e, i) => {
  const t = base - i * 1000; // entri paling atas di daftar = paling baru
  const exp = e.expires ? Date.parse(e.expires) : null;
  lines.push(`INSERT INTO entries(kat,judul,kec,wilayah,alamat,waktu,harga,kontak,info,desk,ig_type,ig_id,thumb,tgl,berakhir,expires_at,status,catatan,ticket,sumber,created_at,published_at,updated_at) VALUES(${[e.kat, e.judul, e.kec, e.wilayah, e.alamat, e.waktu, e.harga, e.kontak, e.info, e.desk, e.ig_type, e.ig_id, e.thumb, e.tgl, e.berakhir ? 1 : 0, exp, "terbit", "", null, "seed", t, t, t].map(q).join(",")});`);
});
writeFileSync(new URL("../db/seed.sql", import.meta.url), lines.join("\n") + "\n");
console.log("seed.sql:", list.length, "entri");

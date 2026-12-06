# Radar Pasbar: panduan pasang (sekali saja, sekitar 20 menit)

Butuh: laptop, akun Cloudflare (radarpasbar@gmail.com). Kode sudah lulus 69 uji otomatis di lingkungan tiruan, tetapi belum pernah dijalankan di Cloudflare sungguhan. Jika ada pesan galat, salin pesannya ke Claude.

## 1. Siapkan
1. Pasang **Node.js LTS** dari nodejs.org (centang pengaturan bawaan).
2. Ekstrak zip ini. Buka Terminal (Windows: PowerShell) di dalam folder `radarpasbar`.
3. Masuk Cloudflare: `npx wrangler login` (peramban terbuka, klik Allow).

## 2. Database
SUDAH SELESAI (dibuat lewat konektor): database `radarpasbar` (id sudah tertulis di `wrangler.toml`), skema terpasang, 12 entri awal terisi. Lewati langkah ini; JANGAN menjalankan schema/seed lagi.

## 3. Proyek dan penayangan pertama
4. `npx wrangler pages project create radarpasbar --production-branch main`
5. `npx wrangler pages deploy public --project-name radarpasbar`
6. Buka Cloudflare Dashboard > Workers & Pages > radarpasbar > Settings > Bindings. Pastikan ada **DB** (D1 radarpasbar). Jika belum, tambahkan manual.

## 4. Kunci rahasia
Buat sandi dan kode acak sendiri (jangan dibagikan, jangan ke Claude):
10. `npx wrangler pages secret put ADMIN_PASSWORD --project-name radarpasbar`  (sandi admin Anda, minimal 14 karakter)
11. Buat kode acak: `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"` lalu `npx wrangler pages secret put SESSION_SECRET --project-name radarpasbar` dan tempel hasilnya.
12. **Turnstile (anti-bot, gratis):** Dashboard > Turnstile > Add widget > hostname `radarpasbar.pages.dev` > Managed. Ambil Site Key dan Secret Key, lalu:
    `npx wrangler pages secret put TURNSTILE_SITEKEY --project-name radarpasbar`
    `npx wrangler pages secret put TURNSTILE_SECRET --project-name radarpasbar`
    Tanpa dua kunci ini, formulir kiriman warga sengaja menolak semua kiriman.
13. **Email notifikasi (opsional):** daftar di resend.com dengan email radarpasbar@gmail.com, buat API key, lalu
    `npx wrangler pages secret put RESEND_API_KEY --project-name radarpasbar`
    `npx wrangler pages secret put NOTIFY_EMAIL --project-name radarpasbar` (isi radarpasbar@gmail.com)
    Mode uji Resend hanya bisa mengirim ke email pemilik akunnya, sesuai untuk kebutuhan ini. Kebijakan Resend bisa berubah; cek dulu saat mendaftar. Tanpa langkah ini, cek antrean manual di /admin.
14. Tayangkan ulang agar kunci terpakai: ulangi langkah 5.

## 5. Uji
- Buka https://radarpasbar.pages.dev: 12 entri tampil, video IG memutar saat tombol kuning ditekan.
- /admin: masuk dengan sandi. Coba kirim loker lewat /pasang dari HP, lalu Terbitkan / Revisi / Tolak di admin. Cek lewat /pasang/status.
- Dashboard > Analytics > Web Analytics: aktifkan untuk radarpasbar bila ingin statistik pengunjung.

## Pemakaian harian
- Tambah/ubah entri: /admin > Tambah. Salin tautan reel/post IG ke kolom tautan, unggah thumbnail (tangkapan layar), simpan.
- Iklan warga tayang 30 hari lalu otomatis ditandai Berakhir (pindah ke bawah daftar). Ubah di `src/config.js` (masaTayangHari) lalu deploy ulang.
- Setelah mengubah kode: `npx wrangler pages deploy public --project-name radarpasbar`.
- Uji ulang kapan saja di laptop: `node test/run.mjs` (Node 22 ke atas).

## Keamanan yang sudah ada
Escape semua teks, CSP ketat, cookie admin HttpOnly+Secure+SameSite, pembatas percobaan login dan kiriman, pemeriksaan Origin, isi gambar diperiksa byte-nya, Turnstile, jebakan bot, tanpa akun pengunjung. Jangan membagikan sandi admin. Ganti sandi: ulangi langkah 10 lalu 5.

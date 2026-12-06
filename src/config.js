// Pengaturan situs. Ubah di sini, bukan di banyak tempat.
export const SITE = {
  nama: "Radar Pasbar",
  url: "https://radarpasbar.pages.dev",
  tagline: "Info, referensi, dan kebutuhan warga Pasaman Barat dalam satu tempat",
  wa: "6285719843774",
  waTampil: "0857 1984 3774",
  ig: "https://www.instagram.com/radar_pasbar/",
  email: "radarpasbar@gmail.com",
  masaTayangHari: 30, // lowongan dan properti kiriman warga tayang berapa hari
};

export const KAT = [
  { id: "lowongan", nama: "Lowongan Kerja", pendek: "Lowongan", desc: "Info loker Pasaman Barat. Gratis untuk pemasang.", gratis: true },
  { id: "properti", nama: "Properti: Kontrakan, Kos, Dijual", pendek: "Properti", desc: "Kontrakan dan kos di Simpang Empat, serta tanah dan rumah dijual." },
  { id: "kuliner", nama: "Tempat Makan", pendek: "Tempat Makan", desc: "Warung, rumah makan, kafe, dan jajanan." },
  { id: "wisata", nama: "Wisata", pendek: "Wisata", desc: "Pantai, alam, dan tempat singgah di Pasaman Barat." },
  { id: "sejarah", nama: "Sejarah dan Budaya", pendek: "Sejarah", desc: "Cerita daerah, termasuk sejarah Air Bangis." },
  { id: "info", nama: "Info Daerah", pendek: "Info Daerah", desc: "Acara, komunitas, layanan, dan kabar warga." },
];
export const KAT_IDS = KAT.map((k) => k.id);
export const KAT_KIRIMAN = ["lowongan", "properti"]; // kategori yang boleh dikirim warga

// 11 kecamatan Kabupaten Pasaman Barat (diverifikasi 5 Des 2026).
export const KEC = [
  "Pasaman", "Sungai Aur", "Lembah Melintang", "Kinali", "Luhak Nan Duo", "Ranah Batahan",
  "Koto Balingka", "Sungai Beremas", "Talamau", "Gunung Tuleh", "Sasak Ranah Pasisie",
];
export const UMUM = "Umum"; // entri yang tidak terikat satu kecamatan

export function kecLabel(k) {
  return k === UMUM ? "Seluruh Pasaman Barat" : "Kec. " + k;
}
export function katById(id) {
  return KAT.find((k) => k.id === id);
}

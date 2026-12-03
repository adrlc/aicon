# AICON Circle Workspace — Increment 1.2

## Tujuan
Meneruskan Increment 1.1 dengan perubahan terarah pada pengalaman pengisian seluruh Step 1–8, menjaga preview/slideshow AICON, dan mengurangi masalah penggunaan pada layar sempit. Ini belum merupakan port penuh semua behavior prototype Gemini.

## Perubahan
- Step 1: form KPI memiliki layout kartu untuk layar kecil dan tabel untuk layar lebar; pilihan KPI fokus tetap tunggal; estimasi pencapaian ditampilkan sesuai arah KPI yang dipilih.
- Step 1: judul analisis Pareto dapat diisi per level; breakdown bertingkat, pemilihan induk, subtotal, dan persentase kumulatif dipertahankan.
- Step 2: alur proses menjadi tabel berurutan dengan aktivitas, input/output, standar, titik masalah, dan catatan. Observasi 4M+1E tetap terstruktur.
- Step 3: indikator pendukung menjadi tabel dengan baseline, target, satuan, arah KPI, periode, dan metode/sumber.
- Step 4: kolom kondisi aktual Why-Why mengambil pilihan dari observasi Step 2 yang ditandai berpengaruh. Pemeriksaan isi mendeteksi kondisi berpengaruh yang belum dirujuk.
- Step 5: rujukan akar masalah pada alternatif solusi dan action plan mengambil pilihan dari akar masalah Step 4 bila tersedia. Validasi minimal dua alternatif diperiksa terhadap daftar akar masalah Step 4.
- Step 6: rujukan tindakan pada tabel pelaksanaan mengambil pilihan dari action plan Step 5 bila tersedia.
- Step 7: dampak langsung, pencapaian target, manfaat QCDSMPE, dan nilai tambah/timeline disajikan dalam tabel terstruktur, bukan hanya teks bebas.
- Step 8: standardisasi, sosialisasi/pelatihan, monitoring, dan rencana selanjutnya menggunakan field terstruktur yang lebih mudah ditelusuri.
- Tabel generik beralih menjadi kartu berlabel pada layar sempit dan tetap menjadi tabel pada layar lebar.
- Preview canvas menampilkan data form terkini secara langsung, sehingga perubahan isian dapat dilihat tanpa menunggu ringkasan manual diperbarui. Slide, pemilihan slide, penambahan slide, dan konten tambahan tetap menggunakan workspace AICON yang ada.
- Tidak menambah route atau mengganti shell aplikasi.

## Batasan yang diketahui
- Penyimpanan masih `localStorage` per browser/perangkat, bukan database server.
- Upload dokumen/gambar/video, protected storage, submission snapshot immutable, versioning, audit trail, workflow review/approval, dan dependency invalidation belum diimplementasikan oleh increment ini.
- Sebagian relasi antar-step masih menggunakan teks nama sebagai referensi, bukan stable IDs/foreign keys.
- Formula KPI yang ditampilkan adalah estimasi umum berdasarkan arah tinggi/rendah lebih baik; formula resmi harus diverifikasi terhadap definisi masing-masing indikator.
- Pareto chart visual interaktif dan keseluruhan model data prototype Gemini belum dipindahkan secara penuh.

## Verifikasi
- Arsip ZIP diperiksa setelah dibuat.
- `RisalahTab.tsx` lolos pemeriksaan sintaks TSX melalui TypeScript transpile diagnostics (0 syntax diagnostics).
- `tsc --noEmit` tidak dapat dijalankan karena dependensi proyek belum tersedia (`vite/client` tidak ditemukan).
- `npm install --ignore-scripts --no-audit --no-fund` timeout di lingkungan ini; build Vite, lint/type-check penuh, dan browser interaction tests belum diverifikasi.

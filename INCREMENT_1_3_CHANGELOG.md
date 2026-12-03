# AICON Circle Workspace — Increment 1.3

## Fokus
Perubahan dibatasi pada UX isian **Step 1 — Menentukan Tema**, menggunakan wireframe Step 1 yang disepakati sebagai acuan. Tidak dilakukan redesign Step 2–8, shell Circle Workspace, route, slideshow, atau canvas preview.

## Perubahan nyata
- Step 1 kini memiliki navigasi subbagian: **KPI → Pareto → Breakdown → Tema → Review**. Ini adalah bagian kerja di dalam Step 1, bukan step resmi tambahan.
- Bagian KPI menampilkan kartu berlabel ketika lebar kolom editor terbatas, dan beralih ke tabel saat ruang kontainer cukup lebar. Perilaku ini mengikuti lebar panel form, bukan hanya lebar viewport, agar tabel tidak terpotong saat mode Form + Preview.
- Field KPI mencakup fokus tunggal, nama indikator, target, aktual, pencapaian estimasi berdasarkan arah KPI, satuan, arah, sumber, dan periode.
- Pareto Utama memisahkan input kategori Level 1, judul analisis yang dapat diedit, nilai, satuan, periode, dan sumber. Ringkasan grafik Pareto dibangun dari data yang sama, mengurutkan nilai menurun dan menunjukkan kurva persentase kumulatif.
- Pendalaman Pareto dikerjakan terpisah dari Pareto utama. Pengguna memilih kategori induk, menambah level, mengedit judul tiap level, menambah/menghapus kategori, dan meninjau subtotal serta persentase kumulatif.
- Relasi kategori induk yang dipilih disimpan bersama draft lokal sehingga pilihan breakdown tetap tersedia setelah halaman dibuka ulang.
- Tema Terpilih mencakup rumusan masalah, satuan masalah, kategori Pareto yang menjadi dasar tema, dan alasan pemilihan.
- Review Step 1 menampilkan ringkasan jumlah KPI/kategori/level, temuan pemeriksaan kelengkapan dan konsistensi, serta pengingat untuk memeriksa kesiapan slide melalui preview.
- Field sumber Step 1 diperbarui agar mencerminkan UX baru. Penyimpanan tetap memakai localStorage yang sama; data draft yang sudah tersimpan tidak sengaja dihapus atau dipindahkan.
- CSS responsif hanya ditambahkan untuk memilih tabel KPI berdasarkan lebar kontainer. Step 2–8 dan implementasi slideshow/preview tidak dirombak.

## Batasan yang masih ada
- Relasi kategori Pareto masih mengacu pada nama kategori, bukan stable IDs/foreign keys. Nama kategori duplikat dapat ambigu.
- Rumus pencapaian KPI tetap estimasi umum berbasis arah tinggi/rendah lebih baik; definisi/formula resmi tiap KPI perlu dikonfirmasi oleh pemilik indikator.
- Review Step 1 merupakan pemeriksaan dasar, bukan approval atau penilaian substansi otomatis.
- Penyimpanan masih localStorage per browser/perangkat; database server, submission snapshot immutable, versioning, audit trail, upload media, dan workflow approval belum diimplementasikan.

## Verifikasi
- `RisalahTab.tsx` lolos transpile/syntax diagnostics TypeScript: 0 diagnostic sintaks.
- `npm install --ignore-scripts --no-audit --no-fund` timeout di lingkungan ini. Karena dependency tidak tersedia, build Vite, type-check penuh, lint, dan uji interaksi browser belum dapat diverifikasi.
- Tidak mengklaim build atau uji browser berhasil.

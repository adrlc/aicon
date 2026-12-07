# DESIGN SYSTEM — AICON 2027 (Modern Flat Enterprise)

Dokumen ini mendefinisikan bahasa visual tunggal untuk seluruh halaman QCC dan QCP pada **AICON 2027 Web Application**, mengacu pada 12 mockup referensi di `QCC QCP WEBAPP.7z` dan spesifikasi Master Prompt.

---

## 1. Prinsip Desain
- **Modern Flat Enterprise UI:** Bersih, minimalis, datar (*flat*), dan profesional.
- **Hierarki Informasi Jelas:** Whitespace proporsional, kontras teks tinggi, dan label status mudah dipindai.
- **Anti-Pattern yang Dihindari:** Glassmorphism berlebihan, shadow tebal, gradient di setiap kartu, border bertumpuk, kartu dekoratif berlebihan, animasi mengganggu, font terlalu kecil (`< 12px`).

---

## 2. Color System & CSS Variables

Seluruh warna didefinisikan terpusat di `src/index.css` (CSS Custom Properties + `@theme` Tailwind v4):

| Token CSS | Hex | Penggunaan |
|---|---|---|
| `--aicon-purple-primary` | `#541A83` | Sidebar desktop, hero banner, primary brand accent |
| `--aicon-purple-secondary` | `#7626A8` | Primary button, active stepper, hover state |
| `--aicon-purple-accent` | `#A34BE0` | Badge tahun `2027`, highlight fokus, garis aksen |
| `--aicon-purple-light` | `#F2E8FC` | Active nav item, pill tint, icon container background |
| `--aicon-bg-soft` | `#F8F5FC` | Canvas halaman utama (page background) |
| `--aicon-surface` | `#FFFFFF` | Card, modal, input background, topbar |
| `--aicon-text-primary` | `#211333` | Heading, body utama, nilai data |
| `--aicon-text-secondary` | `#746A80` | Subtitle, label, helper text, metadata |
| `--aicon-border` | `#E8E0EF` | Border card, input, divider tabel |
| `--aicon-success` | `#16A36A` | Status Aktif / Selesai / Disetujui / Cloud Connected |
| `--aicon-warning` | `#E6A323` | Status Perlu Revisi / Perhatian |
| `--aicon-danger` | `#DC4C5A` | Status Ditolak / Error validasi / Aksi hapus |
| `--aicon-info` | `#2599AD` | Callout informasi / Scope note |

---

## 3. Typography (`Inter`)

Font utama: `'Inter', system-ui, -apple-system, sans-serif` (sudah dimuat di `index.html`).

| Level | Ukuran | Weight | Line Height | Penggunaan |
|---|---|---|---|---|
| Page Title | `24px – 30px` (`1.5rem – 1.875rem`) | `700` | `1.25` | Judul halaman utama |
| Section Title | `18px – 22px` (`1.125rem – 1.375rem`) | `700` | `1.3` | Judul seksi / blok utama |
| Card Title | `15px – 17px` (`0.9375rem – 1.0625rem`) | `600` | `1.4` | Judul kartu / panel |
| Body | `14px – 15px` (`0.875rem – 0.9375rem`) | `400 / 500` | `1.55` | Teks utama, isi tabel, input |
| Supporting Text | `12px – 13px` (`0.75rem – 0.8125rem`) | `400 / 500` | `1.45` | Label, badge, timestamp, helper |

---

## 4. Spacing, Border Radius & Elevation

- **Spacing Scale:** kelipatan `4px` (`4, 8, 12, 16, 20, 24, 32, 48px`). Padding kartu standar: `20px` (mobile) / `24px` (desktop).
- **Border Radius:**
  - Badge / Tag: `9999px` (pill) atau `6px`
  - Input / Button / Select: `10px`
  - Card / Panel: `14px – 16px`
  - Modal / Bottom Sheet: `18px – 20px`
- **Elevation (Flat-first):**
  - Default Card: `1px solid #E8E0EF`, tanpa shadow (`shadow-none`) atau ultra-subtle `0 1px 2px rgba(33, 19, 51, 0.04)`.
  - Modal / Popover: `0 12px 32px rgba(33, 19, 51, 0.12)`.

---

## 5. Katalog Reusable Components (`src/components/ui/`)

Komponen standar yang akan dibangun di **Phase 2** dan dipakai lintas halaman:

1. **`Sidebar`** — Sidebar enterprise ungu (`#541A83`), active pill (`#F2E8FC` + teks `#541A83`), badge counter/status, kartu Convention Context, dan user footer.
2. **`Topbar`** — Header halaman dengan breadcrumb/judul, status badge, indikator Cloud, dan aksi cepat.
3. **`Breadcrumb`** — Jejak navigasi (`PIAA > Members`).
4. **`PageHeader`** — Judul halaman, deskripsi, dan slot tombol aksi kanan.
5. **`StatusBadge`** — Varian semantik: `success`, `warning`, `danger`, `info`, `purple`, `neutral`.
6. **`StatCard`** — Kartu metrik datar dengan ikon, angka utama, dan keterangan.
7. **`DataTable`** — Tabel responsif dengan header lembut (`#F8F5FC`), row hover halus, dan fallback tampilan card di mobile.
8. **`SearchInput`** — Input pencarian dengan ikon kaca pembesar & tombol clear.
9. **`FilterBar`** — Grup tombol filter (tab pill ungu aktif, putih non-aktif) + dukungan dropdown di mobile.
10. **`Modal`** — Dialog terpusat di desktop, bertransformasi menjadi bottom-sheet / full-width dialog di mobile.
11. **`ConfirmDialog`** — Dialog konfirmasi standar untuk aksi destruktif (hapus anggota, hapus draft).
12. **`EmptyState`** — Kartu kosong dengan ikon, judul, deskripsi, dan tombol CTA.
13. **`UploadDropzone`** — Area unggah drag-and-drop PDF/PPT dengan indikator batas ukuran & progress.
14. **`ProgressIndicator`** — Bar progress linear dan circular progress (seperti Progress Risalah 13%).
15. **`Stepper`** — Stepper 3 tahap (Registrasi) & 8 tahap (Risalah) dengan status Selesai (hijau), Aktif (ungu), dan Menunggu (abu).
16. **`Toast`** — Notifikasi non-intrusif (diperbarui dari `src/components/common/Toast.tsx`).
17. **`FormField` / `Input` / `Select`** — Label konsisten, state focus ungu (`#7626A8`), pesan error merah (`#DC4C5A`), dan helper text.
18. **`Dropdown`** — Menu pilihan terstandarisasi.
19. **`Pagination`** — Navigasi halaman untuk daftar/tabel panjang.
20. **`BottomNav`** — Navigasi bawah tetap (*fixed bottom navigation*) khusus mobile (`≤ 767px`) untuk Homepage (Beranda, Program, Informasi, Login) dan Circle Workspace (Overview, Profile, Members, 8-Step, Review).

---

## 6. Breakpoints & Strategi Responsif

| Breakpoint | Rentang Layar | Perilaku Layout |
|---|---|---|
| **Desktop** | `≥ 1200px` | Sidebar ungu tetap (`260px` / collapsible), multi-kolom grid, tabel penuh, modal terpusat. |
| **Tablet** | `768px – 1199px` | Sidebar dapat collapse/drawer, grid 2 kolom adaptif, tabel mendukung horizontal scroll terkontrol. |
| **Mobile** | `≤ 767px` | Layout 1 kolom, Topbar ringkas + **Bottom Navigation**, input & tombol full-width, tabel berubah ke card/list, modal menjadi bottom-sheet, zero horizontal overflow. |

# Panduan Deploy Backend Google Sheets + Google Drive (Opsi A — Google Apps Script)

Backend ini menggunakan **Google Spreadsheet** sebagai database tabular dan **Google Drive** sebagai penyimpanan file JSON Risalah (per versi) serta lampiran *evidence*.

---

## Langkah 1 — Buat Google Spreadsheet
1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru.
2. Beri nama misalnya: **`AICON 2026 Database`**.

## Langkah 2 — Pasang Script Backend (`Code.gs`)
1. Di spreadsheet tersebut, klik menu **Extensions → Apps Script**.
2. Hapus isi default di `Code.gs`, lalu salin seluruh isi file [`gas/Code.gs`](./Code.gs) ke editor Apps Script.
3. Simpan (`Ctrl + S`).

## Langkah 3 — Jalankan Setup Otomatis (1x saja)
1. Di toolbar atas Apps Script Editor, pilih fungsi **`setupAiconDatabase`** pada dropdown fungsi.
2. Klik **Run**.
3. Saat muncul dialog izin (*Authorization required*), klik **Review permissions → Pilih akun Google Anda → Advanced → Go to ... (unsafe) → Allow**.
4. Setelah selesai, cek kembali Spreadsheet Anda — 10 sheet (`Employees`, `Users`, `Circles`, `Participations`, `Members`, `Projects`, `Risalah_Versions`, `Reviews_Approvals`, `Audit_Log`, `Evidence_Files`) beserta data demo awal otomatis terbentuk, dan folder **`AICON_2026_STORAGE`** otomatis dibuat di Google Drive Anda.

### Akun Demo Awal (Password: `aicon2026`)
| Username | Role | Keterangan |
|---|---|---|
| `qcc_hpk` | `CIRCLE` | Circle QCC HPK (`CP00001`) |
| `facilitator_qcc` | `FACILITATOR` | Hendra Gunawan |
| `depthead_qcc` | `DEPT_HEAD` | Ir. Bambang Triyono |
| `committee_qcc` | `COMMITTEE` | Secretariat AICON |

## Langkah 4 — Deploy sebagai Web App
1. Klik tombol **Deploy → New deployment**.
2. Klik ikon gerigi (*Select type*) → pilih **Web app**.
3. Isi konfigurasi:
   - **Description:** `AICON 2026 API v1`
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Klik **Deploy**, lalu salin **Web app URL** (formatnya `https://script.google.com/macros/s/.../exec`).

## Langkah 5 — Hubungkan ke Frontend Web App
1. Di root folder project (`C:\Users\muham\.gemini\antigravity\scratch\aicon-2026`), buat file `.env` (salin dari `.env.example`):
   ```env
   VITE_GAS_API_URL=https://script.google.com/macros/s/PASTE_URL_ANDA_DI_SINI/exec
   ```
2. Restart dev server (`npm run dev`).
3. Aplikasi otomatis beralih dari mode *Prototype/Local* ke mode **Live Google Sheets + Drive**!

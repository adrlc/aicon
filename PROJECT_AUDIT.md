# PROJECT AUDIT — AICON QCC & QCP Web Application

**Tanggal Audit:** 7 Desember 2026  
**Target Project:** `C:\Users\muham\.gemini\antigravity\scratch\aicon-2026` (`aicon-2026-web-app` v1.4.0)  
**Tujuan:** Dokumentasi kondisi *existing* secara menyeluruh sebelum memulai Redesign UI/UX **AICON 2027 – Modern Flat Enterprise Design**.

---

## 1. Framework, Library & Tooling

| Kategori | Teknologi | Versi (`package.json`) | Keterangan |
|---|---|---|---|
| UI Library | React & React DOM | `^19.0.1` | SPA tanpa React Router (custom `window.history.pushState` routing) |
| Language | TypeScript | `^7.0.2` | Type-check via `npm run lint` (`tsc --noEmit`) |
| Bundler | Vite + `@vitejs/plugin-react` | `^8.3.0` / `^6.1.1` | Dev server port `3000`, host `0.0.0.0` |
| Styling | Tailwind CSS + `@tailwindcss/vite` | `^4.3.3` | CSS custom properties di `src/index.css` |
| Icons & Motion | `lucide-react`, `motion` | `^0.546.0`, `^12.23.24` | Ikon vektor konsisten & animasi ringan |
| Database Client (Legacy) | `@supabase/supabase-js` | `^2.118.0` | Terpasang di `src/lib/supabase.ts`, tidak aktif sebagai backend utama |
| Script Runner | `tsx` | `^4.21.0` | Menjalankan 3 skrip test di `scripts/` |
| Hosting Target | Vercel | `vercel.json` | SPA fallback rewrite `/(.*) -> /index.html` |

---

## 2. Struktur Folder Project

```text
aicon-2026/
├── .env / .env.example          # Konfigurasi VITE_GAS_API_URL & VITE_GAS_API_KEY
├── index.html                   # Entry HTML (Inter font, title, root mount)
├── package.json                 # Dependencies & scripts (dev, build, lint, test:*)
├── vercel.json                  # SPA rewrite rule untuk Vercel
├── vite.config.ts               # Konfigurasi Vite + Tailwind v4
├── gas/
│   ├── Code.gs                  # Backend API Google Apps Script (1.418 baris)
│   └── README_DEPLOY.md         # Panduan setup Spreadsheet, Drive & Web App
├── public/assets/               # Logo AICON (SVG/PNG) & gambar hero (asset-hero-1/3.png)
├── scripts/
│   ├── test-step5-audit.ts
│   ├── test-step6-implementation.ts
│   └── test-workflow-domain-final-review.ts
└── src/
    ├── App.tsx                  # Root router, sessionStorage auth, role-based dashboard switch
    ├── index.css                # Visual foundation, CSS tokens (saat ini tema Navy/Teal)
    ├── main.tsx                 # React root + ToastProvider
    ├── pages/
    │   ├── LoginPage.tsx        # Halaman Login (Program + Role + Credentials)
    │   └── QccRegistrationPage.tsx # Registrasi QCC 3-Tahap + Draft + Success
    ├── components/
    │   ├── (Public Landing)     # Navbar, Hero, StatsBar, About, Programs, Comparison,
    │   │                        # Journey, Announcements, FAQ, FinalCta, Footer, AiconLogo,
    │   │                        # RegistrationGatewayModal, SignupModal, LoginModal
    │   ├── qcc/                 # QccDetailPage.tsx
    │   ├── qcp/                 # QcpDetailPage.tsx, QcpRegistrationModal.tsx
    │   ├── circle/              # CircleDashboard, CircleSidebar, CircleHeader, OverviewTab,
    │   │                        # CircleProfileTab, MembersTab, RisalahUploadTab,
    │   │                        # ReviewFeedbackTab, EmployeeSearchModal, ProfileModal,
    │   │                        # PasswordSettingsModal, + Legacy RisalahTab & Step 1–6
    │   ├── reviewer/            # ReviewerDashboard.tsx (Facilitator & Dept Head)
    │   └── common/              # Toast, CloudConnectionModal, DriveEvidenceUploader
    ├── services/
    │   ├── gasApi.ts            # Client HTTP ke Google Apps Script (16 actions)
    │   ├── circleService.ts     # Master data fallback, validasi nama Circle, eligibilitas role
    │   ├── risalahWorkflowEngine.ts
    │   ├── dependencyEngine.ts
    │   ├── finalReviewEngine.ts
    │   └── risalahDomainAdapter.ts
    ├── data/
    │   ├── eventConfig.ts       # Konfigurasi event & tahun aktif
    │   └── mockCircleWorkspace.ts # Data fallback mode prototipe lokal
    ├── lib/
    │   ├── stableId.ts
    │   ├── supabase.ts          # Legacy client (unconfigured warning)
    │   └── supabaseHealthCheck.ts
    └── types/
        ├── circle.ts            # Model Employee, CircleParticipation, CircleMember, CircleUser, dll.
        └── risalahDomain.ts     # Model domain Risalah & Workflow
```

---

## 3. Arsitektur Frontend & Backend

### A. Frontend Architecture
- **Routing:** State-driven routing di `src/App.tsx` disinkronkan dengan `window.history.pushState` dan event `popstate`.
  - Public routes: `/`, `/qcc`, `/qcp`
  - Auth routes: `/login`, `/register` (alias `/signup`)
  - Protected routes: `/circle`, `/facilitator`, `/dept-head`
- **Session & State:**
  - Sesi login disimpan di `sessionStorage` (`aicon_session_user`).
  - Override URL GAS (via `CloudConnectionModal`) disimpan di `localStorage` (`aicon_gas_api_url_override`).
  - Sidebar collapse state disimpan di `localStorage` (`aicon_workspace_sidebar_collapsed`).
  - Draft registrasi QCC disimpan di `localStorage`.
- **Dual-Mode Operation:**
  - **Live Cloud Mode:** Aktif otomatis saat `VITE_GAS_API_URL` (atau local override) terisi. Semua data dibaca/ditulis ke Google Sheets & Google Drive.
  - **Prototype/Local Fallback Mode:** Aktif saat URL GAS kosong; menggunakan `mockCircleWorkspace.ts` dan `circleService.ts`.

### B. Backend Architecture (Google Apps Script — `gas/Code.gs`)
- **Transport:** HTTP `POST` ke GAS Web App URL dengan `Content-Type: text/plain;charset=utf-8` (menghindari CORS preflight OPTIONS) dan `redirect: 'follow'`.
- **Concurrency:** Operasi tulis dilindungi `LockService.getScriptLock()` (timeout 15 detik).
- **16 API Actions:**
  1. `health` — cek koneksi Spreadsheet & Drive
  2. `auth.login`, `auth.changePassword` — autentikasi SHA-256 salted password
  3. `master.getEmployees`, `master.searchEmployees`, `master.getOrganization` — baca master karyawan (prioritas sheet `Personal Profile`, fallback sheet `Employees`)
  4. `circle.register`, `circle.getWorkspace`, `circle.updateProfile`, `circle.addMember`, `circle.removeMember` — manajemen Circle & anggota
  5. `reviewer.getCircles`, `reviewer.submitDecision` — workspace Facilitator & Dept Head
  6. `risalah.load`, `risalah.syncWorkflow` — sinkronisasi snapshot JSON Risalah ke Drive
  7. `drive.uploadEvidence`, `drive.listEvidence` — upload (Base64, maks **10 MB**) & daftar file PDF/PPT Step 1–8 di Google Drive

### C. Skema Penyimpanan Google Sheets & Google Drive
- **10 Sheet Tabular + 1 Master SDM:**
  `Personal Profile` (eksternal/master SDM), `Employees`, `Users`, `Circles`, `Participations`, `Members`, `Projects`, `Risalah_Versions`, `Reviews_Approvals`, `Audit_Log`, `Evidence_Files`.
- **Struktur Folder Google Drive:**
  `AICON_2026_STORAGE/` → `Risalah_Snapshots/` & `Evidence/<participationId>/Step_<N>/`.

---

## 4. Audit Temuan, Gap & Risiko Perubahan

### A. Discrepancy Kritis antara Referensi Mockup AICON 2027 vs Aturan Existing
1. **Batas Ukuran Upload File Risalah:**
   - *Mockup AICON 2027:* tertulis **"maksimal 20 MB"**.
   - *Existing Code (`src/services/gasApi.ts:337`):* dibatasi **10 MB** karena keterbatasan payload Base64 pada Google Apps Script Web App.
   - **Keputusan Wajib:** Pertahankan batas **10 MB** sesuai kode & keterbatasan teknis GAS (sesuai aturan Master Prompt Bagian 3H).
2. **Privasi Skor & Label Reviewer di Review & Feedback:**
   - *Mockup AICON 2027:* menampilkan teks `"Review Score"`, `"Lihat Detail Review & Skor"`, serta filter `"Akademik QCC"` / `"Dewan Konvensi QCC"`.
   - *Existing Code (`ReviewFeedbackTab.tsx`) & Master Prompt Bagian 3I:* secara tegas **MELARANG** menampilkan skor penilaian/data internal kepada Circle Participant, dan menggunakan filter role resmi **`Facilitator QCC`**, **`Department Head QCC`**, **`Committee QCC`**.
   - **Keputusan Wajib:** Adopsi *layout & visual* dari mockup, tetapi **WAJIB** menggunakan label role resmi (`Facilitator QCC`, `Department Head QCC`, `Committee QCC`) dan **TIDAK** menampilkan skor penilaian internal kepada Circle Participant.
3. **Label Tahun Branding:**
   - Existing menggunakan `AICON 2026` di teks UI dan `AICON_2026_STORAGE` di backend.
   - Redesign mengubah tampilan visual/branding ke **AICON 2027** (sesuai Master Prompt), namun **TIDAK** mengubah nama folder Drive (`AICON_2026_STORAGE`), nama salt, atau key `sessionStorage`/`localStorage` agar data & integrasi existing tetap kompatibel 100%.

### B. Risiko Teknis yang Harus Dimigasi Selama Redesign
| Risiko | Area Terdampak | Mitigasi |
|---|---|---|
| **Regresi Logika Registrasi 3-Tahap** | `QccRegistrationPage.tsx` (1.933 baris) | Jangan tulis ulang state/validasi; lakukan restyle UI & ekstrak sub-komponen visual secara hati-hati tanpa mengubah handler `gasRegisterCircle` & validasi konflik role. |
| **Regresi Upload Drive & Preview** | `RisalahUploadTab.tsx`, `gasApi.ts` | Pertahankan pemanggilan `gasUploadEvidence` & `gasListEvidence`, batas 10 MB, dan format PDF/PPT/PPTX. |
| **Perubahan Aturan Perhitungan Anggota** | `MembersTab.tsx`, `CircleDashboard.tsx` | Pertahankan rumus `totalMemberCount = 1 (Leader) + additionalMembers.length`, serta larangan Facilitator/Leader ditambahkan ganda sebagai Member. |
| **Token CSS Bertabrakan** | `src/index.css` + hardcode hex `#008FA8` / `#0F172A` di banyak komponen | Migrasikan ke semantic CSS variables AICON 2027 (`--aicon-purple-*`) secara bertahap per phase; pertahankan backward-compatibility token selama transisi. |
| **Role `COMMITTEE` Fallback Routing** | `src/App.tsx` | Catatan audit: `COMMITTEE` saat ini belum memiliki view khusus (jatuh ke `CircleDashboard`). Tidak diubah tanpa persetujuan agar tidak mengubah business logic. |
| **File Legacy Besar (`RisalahTab.tsx` 333 KB)** | `src/components/circle/` | Jangan dihapus selama redesign kecuali disetujui eksplisit, agar skrip `test:step5`, `test:step6`, dan `test:workflow` tetap lulus 100%. |

# EXISTING FEATURES — AICON QCC & QCP Web Application

Dokumen ini memetakan seluruh halaman, fitur, alur pengguna, dan aturan bisnis *existing* yang **WAJIB dipertahankan** selama proses redesign UI/UX AICON 2027.

---

## 1. Daftar Seluruh Halaman & Modal Existing

### A. Public Website
1. **Homepage (`/`)** — terdiri dari 10 section:
   - `Navbar` (logo, menu navigasi, tombol Login/Register, indikator sesi aktif jika sudah login)
   - `Hero` (headline, CTA Explore Programs & Login)
   - `StatsBar` (ringkasan statistik konvensi)
   - `AboutSection` (penjelasan AICON)
   - `ProgramsSection` (kartu program QCC & QCP)
   - `ComparisonSection` (tabel perbandingan QCC vs QCP)
   - `JourneySection` (alur tahapan konvensi)
   - `AnnouncementsSection` (pengumuman terbaru)
   - `FAQSection` (pertanyaan umum)
   - `FinalCtaSection` & `Footer`
2. **QCC Program Detail Page (`/qcc`)** — `src/components/qcc/QccDetailPage.tsx`
3. **QCP Program Detail Page (`/qcp`)** — `src/components/qcp/QcpDetailPage.tsx`
4. **Registration Gateway Modal** — `src/components/RegistrationGatewayModal.tsx` (pemilihan daftar QCC vs QCP)
5. **QCP Registration Modal** — `src/components/qcp/QcpRegistrationModal.tsx` (placeholder resmi sesuai status rilis QCP)

### B. Authentication & Registration
6. **Login Page (`/login`)** — `src/pages/LoginPage.tsx`
   - Pilihan Program: `QCC` (Release 1 — Active) & `QCP` (Future Release / Coming Soon)
   - Pilihan Role QCC: `Circle Workspace`, `Facilitator QCC`, `Department Head QCC`, `Committee QCC` (+ `Judge QCC` Coming Soon)
   - Form Username / NIP & Password (show/hide toggle)
   - Tombol Launch Circle Workspace (Prototype Demo fallback)
   - Indikator status koneksi Cloud + `CloudConnectionModal`
7. **QCC Registration Page (`/register` / `/signup`)** — `src/pages/QccRegistrationPage.tsx`
   - **Tahap 1 — Informasi Circle & Organisasi:** Periode QCC aktif (`OPEN`/`CLOSED`), Nama Circle (cek ketersediaan unik), Hierarki Organisasi bertingkat (`Divisi → Sub Divisi → Departemen` dari `Personal Profile` / fallback `MASTER_ORGANIZATION`), Simpan Draft.
   - **Tahap 2 — Susunan Personel & Kontak:** Circle Leader (1), Anggota Circle (min 2, maks 10; total 3–12 termasuk Leader), Facilitator (1), Department Head (1), Kontak Circle (Email resmi & No. WA/Telepon), deteksi & resolusi konflik role ganda.
   - **Tahap 3 — Periksa Data (Review & Confirm):** Ringkasan seluruh data, tombol Ubah per seksi, Pratinjau Final, submit via `gasRegisterCircle` (atau simulasi jika mode prototipe).
   - **Registration Complete View:** Status pendaftaran, `Circle ID`, `Participation ID`, Departemen, Total Anggota, tombol masuk ke Circle Workspace & Daftarkan Circle Lain.
8. **Employee Selection Modal** — `src/components/circle/EmployeeSearchModal.tsx`
   - Live search ke sheet `Personal Profile` (`gasSearchEmployees`, debounce 250ms) atau fallback lokal `circleService.searchEmployees`.
   - Filter departemen, tampilan NIP, level jabatan, divisi/sub divisi, rekomendasi eligibilitas role (`evaluateRoleEligibility`), status sudah ditugaskan (`assignedEmployees`), dan pengecualian ID (`excludeEmployeeIds`).

### C. Circle Workspace (`/circle`)
9. **Workspace Shell** — `CircleDashboard.tsx`, `CircleSidebar.tsx` (expand/collapse + mobile drawer + account popover), `CircleHeader.tsx` (status cloud, tombol Website, switcher demo di mode prototipe).
10. **Tab 1: Overview (`OverviewTab.tsx`)** — Welcome banner, Primary Next Action, Progress Risalah (Step X dari 8 + persentase), Ringkasan Circle, Quick Access, Program Timeline.
11. **Tab 2: Circle Profile (`CircleProfileTab.tsx`)** — Identitas Circle, Organizational Assignment (Divisi/Sub Divisi/Departemen), Governance & Leadership (Leader, Facilitator, Dept Head), status registrasi, Edit Profile (`gasUpdateProfile`) selama `circleDataEditableUntilFinalSubmission === true`, dan Delete Draft.
12. **Tab 3: Members (`MembersTab.tsx`)** — Daftar Facilitator (advisory), Circle Leader, Additional Circle Members, Add Member (`gasAddMember` via `EmployeeSearchModal`), Remove Member (`gasRemoveMember` dengan modal konfirmasi), guard anti-duplikasi & lock saat final submission.
13. **Tab 4: Risalah 8-Step (`RisalahUploadTab.tsx`)** — Navigasi 8 langkah PDCA:
    1. Menentukan Tema
    2. Analisa Kondisi yang Ada
    3. Menetapkan Target
    4. Analisa Sebab Akibat
    5. Rencana Penanggulangan
    6. Penanggulangan
    7. Evaluasi Hasil
    8. Standarisasi dan Rencana Berikutnya
    - Upload file PDF/PPT/PPTX per step ke Google Drive (`gasUploadEvidence`, batas **10 MB**), daftar dokumen terunggah (`gasListEvidence`), preview/buka di Drive, timestamp, navigasi Previous/Next Step.
14. **Tab 5: Review & Feedback (`ReviewFeedbackTab.tsx`)** — Filter reviewer (`All`, `Facilitator QCC`, `Department Head QCC`, `Committee QCC`), catatan evaluasi & status revisi/persetujuan, tombol navigasi ke Risalah untuk revisi, serta banner privasi (tanpa skor juri/ranking internal).
15. **Workspace Modals** — `ProfileModal.tsx`, `PasswordSettingsModal.tsx` (`gasChangePassword`), `CloudConnectionModal.tsx` (`checkGasHealth`, `setGasApiUrlOverride`).

### D. Reviewer Workspace (`/facilitator`, `/dept-head`)
16. **Reviewer Dashboard (`ReviewerDashboard.tsx`)** — Daftar Circle binaan dari Google Sheets (`gasGetReviewerCircles`), filter & pencarian, preview PDF/PPT Step 1–8 dari Google Drive, riwayat review, dan form keputusan (`gasSubmitReviewerDecision`: `LULUS_REVIEW`, `PERLU_REVISI`, `APPROVED`) + komentar.

---

## 2. Pemetaan Alur Pengguna QCC vs QCP

| Aspek | QCC (Quality Control Circle) | QCP (Quality Control Project) |
|---|---|---|
| **Status Rilis** | **Aktif penuh (Release 1)** | **Informasi Publik + Modal Placeholder (Future Release)** |
| **Metode** | 8-Step PDCA | 5-Phase DMAIC (Define, Measure, Analyze, Improve, Control) |
| **Struktur Tim** | Circle Leader, Anggota (min 2–10), Facilitator, Dept Head | Champion (Direksi), Sponsor (Kadiv/KaPabrik), Project Owner (Dept), Project Team (Staff+) |
| **Halaman Existing** | Detail, Registrasi 3-Tahap, Login, Circle Workspace (5 Tab), Reviewer Dashboard | `QcpDetailPage.tsx`, `QcpRegistrationModal.tsx`, bagian Comparison/Programs di Homepage, opsi Coming Soon di Login |
| **Aturan Redesign** | Redesign penuh seluruh halaman & alur aktif | **JANGAN** membuat alur/form QCP fiktif; terapkan Design System AICON 2027 secara konsisten pada `QcpDetailPage`, `QcpRegistrationModal`, dan entry point QCP existing. |

---

## 3. Aturan Bisnis & RBAC yang Tidak Boleh Diubah
1. **Perhitungan Anggota:** Total anggota = `1 (Circle Leader) + jumlah Additional Members`. Facilitator bersifat *advisory* dan tidak dihitung sebagai member serta tidak boleh ditambahkan sebagai member.
2. **Editabilitas Data Circle (PRD Amendment A-23):** Data profil & roster anggota tetap dapat diedit hingga final submission Risalah (`circleDataEditableUntilFinalSubmission`).
3. **Batas Upload File:** Maksimal **10 MB** per file (`gasApi.ts:337`), format PDF/PPT/PPTX.
4. **Privasi Review & Feedback (PRD-QCC-CW-01 Section 8):** Circle Participant hanya boleh melihat catatan pembimbingan/revisi; skor penjurian dan diskusi internal komite dilarang ditampilkan.
5. **Kontrak API GAS:** Seluruh 16 nama action (`auth.login`, `circle.register`, `drive.uploadEvidence`, dll.) dan payload/response shape harus tetap 100% identik.

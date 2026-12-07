# REDESIGN PLAN — AICON 2027 UI/UX Revamp

Rencana implementasi bertahap (**10 Phase**) untuk memodernisasi seluruh antarmuka AICON QCC & QCP tanpa merusak fungsi, skema database, maupun integrasi Google Sheets & Google Drive.

---

## Ringkasan 10 Phase & Verifikasi

| Phase | Fokus | File Target Utama | Kriteria Selesai (Gate) |
|---|---|---|---|
| **Phase 1** | **Project Audit** | `PROJECT_AUDIT.md`, `EXISTING_FEATURES.md`, `REDESIGN_PLAN.md`, `DESIGN_SYSTEM.md` | Seluruh arsitektur, fitur, gap mockup, dan risiko terdokumentasi & disetujui user. |
| **Phase 2** | **Design System Foundation** | `index.html`, `src/index.css`, `src/components/AiconLogo.tsx`, `src/components/ui/*`, `src/components/common/Toast.tsx` | Token warna AICON 2027, font Inter, komponen UI reusable, dan `BottomNav` siap dipakai; `npm run lint` lulus. |
| **Phase 3** | **Public Website & Auth** | `src/App.tsx`, `src/components/Navbar.tsx`, `Hero.tsx`, `ProgramsSection.tsx`, `StatsBar.tsx`, `AboutSection.tsx`, `ComparisonSection.tsx`, `JourneySection.tsx`, `AnnouncementsSection.tsx`, `FAQSection.tsx`, `FinalCtaSection.tsx`, `Footer.tsx`, `RegistrationGatewayModal.tsx`, `src/pages/LoginPage.tsx`, `src/components/common/CloudConnectionModal.tsx` | Homepage AICON 2027 (Hero ungu + kartu QCC/QCP + Mobile Bottom Nav) dan Login Page (Program + Role + Auth + Cloud status) selesai; login live & demo berfungsi. |
| **Phase 4** | **QCC Registration & Employee Modal** | `src/pages/QccRegistrationPage.tsx`, `src/components/circle/EmployeeSearchModal.tsx` | Stepper 3 tahap, form Tahap 1–3, Employee Selection Modal, dan Registration Complete sesuai referensi; draft & `gasRegisterCircle` tetap berjalan. |
| **Phase 5** | **Circle Workspace Core** | `src/components/circle/CircleDashboard.tsx`, `CircleSidebar.tsx`, `CircleHeader.tsx`, `OverviewTab.tsx`, `CircleProfileTab.tsx`, `MembersTab.tsx`, `ProfileModal.tsx`, `PasswordSettingsModal.tsx` | Sidebar ungu + Topbar + Cloud banner + Mobile Bottom Nav; Overview, Profile (Edit Profile & Governance), dan Members (Add/Remove + guard) teruji. |
| **Phase 6** | **Risalah 8-Step** | `src/components/circle/RisalahUploadTab.tsx`, `src/components/common/DriveEvidenceUploader.tsx` | Navigasi 8 tahap (sidebar kiri di desktop, accordion/stepper di mobile), Upload Dropzone PDF/PPT (batas **10 MB** existing), daftar file, preview, timestamp, Save & Continue. |
| **Phase 7** | **Review & Feedback + Reviewer Dashboard** | `src/components/circle/ReviewFeedbackTab.tsx`, `src/components/reviewer/ReviewerDashboard.tsx` | Tampilan Review & Feedback untuk Circle (filter Facilitator/Dept Head/Committee, **tanpa skor internal**, tombol unggah revisi) + konsistensi visual Reviewer Dashboard untuk Facilitator & Dept Head. |
| **Phase 8** | **QCP Alignment** | `src/components/qcc/QccDetailPage.tsx`, `src/components/qcp/QcpDetailPage.tsx`, `src/components/qcp/QcpRegistrationModal.tsx` | Design System AICON 2027 diterapkan penuh pada QCP & QCC Detail Page tanpa mengubah business process maupun status rilis QCP. |
| **Phase 9** | **Responsive Optimization** | Audit seluruh komponen di `src/components/**` & `src/pages/**` | Uji 3 breakpoint: Desktop (`≥1200px`), Tablet (`768–1199px`), Mobile (`≤767px`); pastikan nol horizontal overflow & UX mobile terasa seperti app. |
| **Phase 10** | **Quality Control & Testing** | Build, TypeScript check, test scripts, & E2E manual check | `npm run lint`, `npm run build`, `npm run test:step5`, `npm run test:step6`, `npm run test:workflow` lulus; cek seluruh route, upload Drive, dan console bersih. |

---

## Rekomendasi Urutan Implementasi

1. **Mulai dari Fondasi (`Phase 2`)** agar tidak ada duplikasi style atau hardcode warna antar halaman.
2. **Alur Masuk Pengguna (`Phase 3` → `Phase 4`)** sehingga dari Homepage → Login → Registrasi QCC langsung konsisten.
3. **Shell & Inti Workspace (`Phase 5` → `Phase 6` → `Phase 7`)** karena seluruh tab berbagi `CircleSidebar`, `CircleHeader`, dan `BottomNav`.
4. **Penyelarasan QCP (`Phase 8`)** setelah seluruh pola komponen matang.
5. **Polishing Responsif & QC Menyeluruh (`Phase 9` → `Phase 10`)** menggunakan dev server lokal (`http://localhost:3000/`) sebagai verifikasi visual langsung bersama user.

---

## File yang TIDAK Akan Diubah (Proteksi Integritas)
- `gas/Code.gs` — Backend API & skema Google Sheets/Drive tetap utuh.
- `src/services/gasApi.ts` — Kontrak API & batas upload 10 MB tetap utuh.
- `src/services/circleService.ts`, `risalahWorkflowEngine.ts`, `dependencyEngine.ts`, `finalReviewEngine.ts`, `risalahDomainAdapter.ts` — Business logic tetap utuh.
- `src/types/circle.ts`, `src/types/risalahDomain.ts` — Kontrak tipe data tetap utuh.
- `scripts/test-*.ts` — Test suite existing tetap utuh.

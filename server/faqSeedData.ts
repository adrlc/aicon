// server/faqSeedData.ts
// Verified Role-Based FAQ content strictly grounded in actual AICON 2027 workflows,
// menu names, buttons, statuses, and permissions audited from the codebase.
// Global Answer Rule: NEVER include "Hasil yang diharapkan", "Expected Result",
// "Output yang diharapkan", or equivalent headings/sections in any answer.

import type {
  FaqMediaReference,
  FaqQuestionType,
  FaqStatus,
  FaqWorkspaceId
} from '../src/types/faq.ts';

export interface SeedCategoryDef {
  id: string;
  workspace_id: FaqWorkspaceId;
  name: string;
  description: string;
  display_order: number;
}

export interface SeedFaqDef {
  id: string;
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  search_keywords: string[];
  synonyms: string[];
  tags: string[];
  media: FaqMediaReference[];
  status: FaqStatus;
  content_owner: string;
  reviewer: string | null;
  publisher: string | null;
  last_reviewed_at: string | null;
  next_review_date: string | null;
  source_reference: string;
  content_version: string;
  review_notes: string | null;
  mappings: {
    workspace_id: FaqWorkspaceId;
    category_id: string;
    display_order: number;
  }[];
}

export const INITIAL_FAQ_CATEGORIES: SeedCategoryDef[] = [
  // Circle Workspace Categories (kept internally for relational integrity)
  {
    id: 'cat-circle-start',
    workspace_id: 'circle',
    name: 'Memulai & Akun',
    description: 'Panduan login, pengelolaan akun, dan pengenalan Circle Workspace.',
    display_order: 1
  },
  {
    id: 'cat-circle-profile',
    workspace_id: 'circle',
    name: 'Profil Circle & Anggota',
    description: 'Pengelolaan informasi Circle Profile, keanggotaan tim, dan Facilitator.',
    display_order: 2
  },
  {
    id: 'cat-circle-risalah',
    workspace_id: 'circle',
    name: 'Risalah 8-Step & Abstrak',
    description: 'Pengunggahan dokumen Step 1–8, Template Abstrak, dan Risalah Full Version.',
    display_order: 3
  },
  {
    id: 'cat-circle-review',
    workspace_id: 'circle',
    name: 'Review & Feedback',
    description: 'Memahami status approval Facilitator dan menindaklanjuti revisi.',
    display_order: 4
  },
  {
    id: 'cat-circle-trouble',
    workspace_id: 'circle',
    name: 'Kendala Penggunaan',
    description: 'Solusi masalah umum saat mengunggah dokumen atau mengakses workspace.',
    display_order: 5
  },

  // Facilitator Workspace Categories
  {
    id: 'cat-fac-overview',
    workspace_id: 'facilitator',
    name: 'Overview & Monitoring',
    description: 'Memantau ringkasan progres, bottleneck, dan prioritas tindak lanjut Circle bimbingan.',
    display_order: 1
  },
  {
    id: 'cat-fac-review',
    workspace_id: 'facilitator',
    name: 'Data Circle & Review Risalah',
    description: 'Membuka detail Circle, meninjau dokumen Risalah 8-Step, dan memberikan keputusan review.',
    display_order: 2
  },
  {
    id: 'cat-fac-account',
    workspace_id: 'facilitator',
    name: 'Akun & Kendala Penggunaan',
    description: 'Pengelolaan akun Facilitator dan penyelesaian kendala pendampingan.',
    display_order: 3
  },

  // Business Unit Committee Categories
  {
    id: 'cat-bu-dashboard',
    workspace_id: 'business_unit_committee',
    name: 'Dashboard & Indikator Unit',
    description: 'Memahami ringkasan status progres, bottleneck, dan prioritas tindak lanjut unit usaha.',
    display_order: 1
  },
  {
    id: 'cat-bu-monitoring',
    workspace_id: 'business_unit_committee',
    name: 'Monitoring Circle & Facilitator',
    description: 'Pemantauan Read-Only Circle binaan unit, dokumen Risalah, dan kinerja pendampingan Facilitator.',
    display_order: 2
  },
  {
    id: 'cat-bu-account',
    workspace_id: 'business_unit_committee',
    name: 'Akun & Kendala Akses',
    description: 'Pengaturan kata sandi, ekspor data CSV, dan batasan akses Read-Only Komite Unit.',
    display_order: 3
  },

  // Central Committee - Human Capital Categories
  {
    id: 'cat-hc-dashboard',
    workspace_id: 'central_committee_hc',
    name: 'Dashboard Monitoring Pusat',
    description: 'Pemantauan lintas unit usaha untuk program QCC dan QCP secara nasional.',
    display_order: 1
  },
  {
    id: 'cat-hc-monitoring',
    workspace_id: 'central_committee_hc',
    name: 'Analisa & Monitoring Lintas Unit',
    description: 'Analisa per bulan, distribusi per Step (0/8–8/8), dan direktori seluruh Circle.',
    display_order: 2
  },
  {
    id: 'cat-hc-schedule',
    workspace_id: 'central_committee_hc',
    name: 'Jadwal Pendampingan & Notif WA',
    description: 'Pengaturan jadwal Periode 1 & 2, agenda utama konvensi, dan notifikasi WhatsApp PIC Unit.',
    display_order: 3
  },
  {
    id: 'cat-hc-account',
    workspace_id: 'central_committee_hc',
    name: 'Akun & Tata Kelola Sistem',
    description: 'Pengelolaan kata sandi akun HC Pusat dan operasional program nasional.',
    display_order: 4
  }
];

const VERIFIED_REVIEW_DATE = '2026-12-27T10:00:00.000Z';
const NEXT_REVIEW_DATE = '2027-06-27';

export const INITIAL_FAQ_RECORDS: SeedFaqDef[] = [
  // =========================================================================
  // SHARED FAQ #1 — Controlled Content Reuse across ALL 4 workspaces
  // =========================================================================
  {
    id: 'faq-shared-change-password',
    question: 'Bagaimana cara mengubah kata sandi akun AICON 2027?',
    answer:
      'Anda dapat mengganti kata sandi langsung dari menu akun di pojok kiri bawah sidebar.\n\n### Langkah-Langkah\n1. Klik nama atau profil akun Anda di bagian kiri bawah sidebar.\n2. Pilih menu **Ubah Kata Sandi**.\n3. Masukkan kata sandi saat ini, ketik kata sandi baru (minimal 6 karakter), lalu ulangi pada kolom konfirmasi.\n4. Klik **Simpan Kata Sandi**.\n\n### Jika Mengalami Kendala\n- Pastikan isi kolom konfirmasi sama persis dengan kata sandi baru.\n- Jika lupa kata sandi lama dan tidak bisa masuk ke akun, gunakan opsi **Lupa Password** di halaman Login atau hubungi PIC Unit Usaha / Komite HC.',
    question_type: 'How-to',
    search_keywords: ['password', 'kata sandi', 'ganti password', 'ubah sandi', 'keamanan akun', 'reset password'],
    synonyms: [
      'cara ganti password',
      'ubah password akun',
      'lupa kata sandi',
      'ganti sandi login',
      'reset sandi aicon'
    ],
    tags: ['akun', 'kata sandi', 'keamanan'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Auth & Account AICON 2027',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'PasswordSettingsModal.tsx & Workspace Sidebar Account Menu',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai alur Ubah Kata Sandi pada keempat workspace.',
    mappings: [
      { workspace_id: 'circle', category_id: 'cat-circle-start', display_order: 12 },
      { workspace_id: 'facilitator', category_id: 'cat-fac-account', display_order: 10 },
      { workspace_id: 'business_unit_committee', category_id: 'cat-bu-account', display_order: 8 },
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-account', display_order: 8 }
    ]
  },

  // =========================================================================
  // SHARED FAQ #2 — Controlled Content Reuse across Circle, Facilitator, BU Committee
  // =========================================================================
  {
    id: 'faq-shared-preview-history',
    question: 'Bagaimana cara melihat Preview dan Riwayat Versi dokumen Risalah 8-Step?',
    answer:
      'Semua dokumen Risalah Step 1 hingga Step 8 dan Abstrak yang sudah diunggah dapat dilihat langsung di aplikasi melalui tombol **Preview** dan ditelusuri versinya lewat **Riwayat Versi**.\n\n### Langkah-Langkah\n1. Buka daftar **Dokumen Risalah 8-Step** pada Circle yang ingin diperiksa.\n2. Klik tombol **Preview** pada baris Step terkait untuk membuka dokumen di dalam aplikasi.\n3. Di jendela Preview, Anda dapat berpindah halaman lewat **Navigasi Step**, membuka layar penuh lewat **Tab Baru**, atau menyimpan salinan lewat **Unduh**.\n4. Klik **Riwayat Versi** untuk melihat daftar seluruh versi dokumen yang pernah diunggah (`V1`, `V2`, dan seterusnya) beserta tanggal unggahnya.\n\n### Catatan\nTautan langsung ke folder Google Drive tidak ditampilkan pada daftar dokumen. Seluruh pemeriksaan dokumen dilakukan melalui **Preview**, **Tab Baru**, dan **Riwayat Versi**.',
    question_type: 'How-to',
    search_keywords: ['preview', 'riwayat versi', 'buka dokumen', 'lihat risalah', 'tab baru', 'unduh', 'navigasi step', 'versi v1 v2'],
    synonyms: [
      'cara melihat dokumen risalah',
      'cek versi sebelumnya',
      'preview pdf',
      'mana tombol buka drive',
      'cara lihat file step'
    ],
    tags: ['risalah 8-step', 'preview', 'riwayat versi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Dokumentasi Risalah QCC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'DocumentVersionHistoryModal.tsx & RisalahFullVersionPreviewModal.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi konsisten pada Circle, Facilitator, dan Business Unit Committee.',
    mappings: [
      { workspace_id: 'circle', category_id: 'cat-circle-risalah', display_order: 7 },
      { workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 7 },
      { workspace_id: 'business_unit_committee', category_id: 'cat-bu-monitoring', display_order: 5 }
    ]
  },

  // =========================================================================
  // CIRCLE WORKSPACE FAQs (12 Total Published with Shared FAQs)
  // =========================================================================
  {
    id: 'faq-circle-upload-step',
    question: 'Bagaimana cara mengunggah dan mengirimkan Step Risalah 8-Step untuk direview?',
    answer:
      'Setiap Step Risalah (Step 1 hingga Step 8) diunggah langsung melalui menu **Risalah 8-Step**. Dokumen yang berhasil diunggah otomatis masuk ke daftar pemeriksaan Facilitator.\n\n### Sebelum Memulai\n- Siapkan dokumen dalam format **PDF**.\n- Pastikan ukuran file maksimal **10 MB**.\n\n### Langkah-Langkah\n1. Buka menu **Risalah 8-Step** di sidebar kiri.\n2. Pilih Step yang akan diunggah (mulai dari **Step 1 – Menentukan Tema** sampai **Step 8 – Standarisasi dan Rencana ke Depan**).\n3. Klik tombol **Pilih File**, lalu pilih dokumen PDF dari perangkat Anda.\n4. Klik tombol **Upload PDF** untuk menyimpan dokumen sebagai versi aktif (`V1`, `V2`, dan seterusnya).\n\n### Menambahkan Video Pendukung (Opsional)\n- Tepat di bawah area upload PDF pada **Step 1–8**, centang pertanyaan **Apakah Anda ingin menambahkan video pendukung untuk Step ini?**.\n- Unggah video berformat **MP4 / MOV / WEBM** (**tanpa batas ukuran**, otomatis tersimpan di folder Google Drive Circle `Evidence/<ParticipationID>/Video/`).\n- Video bersifat **opsional** dan tidak memengaruhi persentase progres 8-Step. Jika Facilitator meminta **Perlu Revisi** pada Step tersebut, video akan **otomatis terhapus dari Google Drive** untuk menghemat penyimpanan.\n\n### Jika Mengalami Kendala\n- Jika tombol unggah tidak aktif, pastikan file PDF sudah dipilih dan memenuhi batas ukuran 10 MB.\n- Jika tampilan status belum langsung berubah setelah unggah selesai, klik tombol **Refresh** di kanan atas header.',
    question_type: 'How-to',
    search_keywords: ['submit', 'kirim', 'upload', 'unggah', 'pengajuan', 'pengiriman', 'serahkan', 'review', 'risalah', 'step'],
    synonyms: [
      'cara submit step',
      'kirim risalah ke facilitator',
      'bagaimana menyerahkan step',
      'mengajukan step untuk diperiksa',
      'kenapa risalah saya tidak bisa dikirim',
      'cara mengirimkan hasil pekerjaan',
      'upload pdf step'
    ],
    tags: ['risalah 8-step', 'upload', 'pengiriman review'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'RisalahUploadTab.tsx',
    content_version: '2.0',
    review_notes: 'Prosedur upload Step 1–8 diverifikasi sesuai implementasi RisalahUploadTab.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-risalah', display_order: 1 }]
  },
  {
    id: 'faq-circle-replace-document',
    question: 'Bagaimana cara mengganti dokumen Step yang salah unggah atau ingin diperbarui?',
    answer:
      'Jika Anda mengunggah file yang keliru atau ingin memperbarui isi Step sebelum maupun sesudah direview, Anda dapat mengunggah versi pengganti langsung pada Step yang sama.\n\n### Langkah-Langkah\n1. Buka menu **Risalah 8-Step** dan pilih nomor Step yang ingin diganti.\n2. Klik tombol **Ganti File** / unggah versi baru pada kartu dokumen aktif.\n3. Pilih file perbaikan berformat **PDF** (maksimal **10 MB**).\n4. Konfirmasi pengunggahan. Sistem menyimpan file baru sebagai versi berikutnya (`V2`, `V3`, dst.) sementara file lama tetap tercatat di **Riwayat Versi**.\n\n### Catatan\n- Jika Step sudah pernah disetujui lalu Anda mengunggah versi baru, dokumen versi terbaru akan kembali berstatus menunggu pemeriksaan Facilitator.\n- Jika pengunggahan terkunci karena masa penjurian telah aktif, perubahan dokumen tidak lagi dapat dilakukan secara mandiri.',
    question_type: 'How-to',
    search_keywords: ['ganti file', 'salah upload', 'unggah ulang', 'reupload', 'update dokumen', 'versi baru', 'timpa file'],
    synonyms: [
      'salah kirim dokumen step',
      'cara ganti file risalah yang sudah diupload',
      'hapus file yang salah upload',
      'upload ulang risalah'
    ],
    tags: ['risalah 8-step', 'ganti file', 'revisi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'RisalahUploadTab.tsx Replacement Flow',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai mekanisme replacement dan versioning di RisalahUploadTab.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-risalah', display_order: 2 }]
  },
  {
    id: 'faq-circle-abstrak-template',
    question: 'Bagaimana cara mengunduh Template Abstrak dan mengunggah Abstrak finalisasi QCC?',
    answer:
      'Abstrak adalah dokumen wajib untuk finalisasi QCC yang otomatis ditempatkan sebagai **Halaman 1** pada **Risalah Full Version**.\n\n### Langkah-Langkah\n1. Buka menu **Risalah 8-Step**, lalu pilih bagian **Abstrak** di bawah daftar Step 1–8.\n2. Klik **Unduh Template Abstrak** untuk mengunduh file resmi `Template_Abstrak_AICON_2027.docx`.\n3. Isi Abstrak menggunakan template tersebut, lalu simpan atau ekspor menjadi file **PDF** (maksimal **10 MB**).\n4. Kembali ke bagian **Abstrak**, klik **Pilih File**, lalu klik **Upload Abstrak**.\n\n### Catatan\n- Template yang diunduh berformat Word (`.docx`), tetapi file yang diunggah kembali ke aplikasi harus berformat **PDF**.\n- Facilitator baru dapat menyetujui **Abstrak** setelah seluruh **Step 1 hingga Step 8** berstatus **Approved**.',
    question_type: 'How-to',
    search_keywords: ['abstrak', 'template abstrak', 'unduh template', 'docx', 'finalisasi qcc', 'halaman 1', 'full version'],
    synonyms: [
      'download template abstrak',
      'cara upload abstrak',
      'format file abstrak',
      'risalah full version halaman 1',
      'kenapa abstrak belum diapprove'
    ],
    tags: ['abstrak', 'template', 'finalisasi qcc'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'RisalahUploadTab.tsx & abstrakTemplate.ts',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai fitur Unduh Template Abstrak (Template_Abstrak_AICON_2027.docx).',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-risalah', display_order: 3 }]
  },
  {
    id: 'faq-circle-review-status',
    question: 'Apa arti status Approved, Revisi, dan Belum Approve pada menu Review & Feedback?',
    answer:
      'Menu **Review & Feedback** merangkum kondisi persetujuan Facilitator untuk seluruh 8 Step Risalah Anda.\n\n### Arti Setiap Status\n- **Approved:** Dokumen Step sudah diperiksa dan disetujui oleh Facilitator.\n- **Belum Approve:** Dokumen belum mendapat persetujuan akhir dari Facilitator — baik karena sedang **menunggu pemeriksaan Facilitator**, **memerlukan revisi** (periksa catatan feedback pada kartu Step terkait), maupun **belum diunggah**.\n\n### Catatan\nGunakan filter **Semua** atau **Facilitator** di kanan atas halaman **Review & Feedback** serta tombol riwayat pada setiap Step untuk melihat detail status dan catatan komentar lengkap dari Facilitator.',
    question_type: 'Information',
    search_keywords: ['approved', 'revisi', 'perlu revisi', 'belum approve', 'belum submit', 'lulus review', 'feedback', 'status review'],
    synonyms: [
      'arti status revisi',
      'apa maksud lulus review',
      'kenapa status masih belum approve',
      'melihat komentar facilitator'
    ],
    tags: ['review & feedback', 'status', 'revisi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewFeedbackTab.tsx',
    content_version: '2.1',
    review_notes: 'Disesuaikan dengan badge tunggal Belum Approve dan catatan status/feedback di kartu.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-review', display_order: 4 }]
  },
  {
    id: 'faq-circle-follow-up-revision',
    question: 'Apa yang harus dilakukan jika Step Risalah mendapat status Revisi dari Facilitator?',
    answer:
      'Saat sebuah Step berstatus **Revisi**, Anda perlu memperbaiki dokumen sesuai catatan Facilitator lalu mengunggahnya kembali sebagai versi baru.\n\n### Langkah-Langkah\n1. Buka menu **Review & Feedback** dan lihat bagian **Belum Approve • Revisi**.\n2. Baca seluruh catatan perbaikan yang ditulis oleh Facilitator pada Step terkait.\n3. Perbaiki dokumen PDF Anda di perangkat.\n4. Klik tombol menuju Step tersebut (atau buka langsung menu **Risalah 8-Step**), lalu unggah dokumen perbaikan sebagai versi baru (`V2`, `V3`, dst.).\n\n### Langkah Setelah Unggah Revisi\nSetelah dokumen perbaikan berhasil diunggah, status Step otomatis berpindah ke **Belum Approve • Belum Direview** dan muncul kembali di daftar pemeriksaan Facilitator untuk direview ulang.',
    question_type: 'How-to',
    search_keywords: ['tindak lanjut revisi', 'perbaikan risalah', 'upload revisi', 'komentar revisi', 'revisi facilitator'],
    synonyms: [
      'cara memperbaiki revisi facilitator',
      'langkah setelah dapat revisi',
      'cara kirim ulang step revisi',
      'bagaimana balas feedback facilitator'
    ],
    tags: ['revisi', 'review & feedback', 'tindak lanjut'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewFeedbackTab.tsx & RisalahUploadTab.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai alur unggah revisi dan sinkronisasi status.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-review', display_order: 5 }]
  },
  {
    id: 'faq-circle-progress-complete',
    question: 'Kapan persentase progres Circle bertambah dan kapan Circle dinyatakan Selesai?',
    answer:
      'Persentase progres Circle dihitung berdasarkan jumlah Step Risalah (Step 1 sampai Step 8) yang sudah berstatus **Approved** oleh Facilitator, bukan hanya yang baru diunggah.\n\n### Cara Perhitungan Progres\n- Setiap 1 Step yang mendapat **Approved** menambah progres sebesar **12,5%** (`1/8` hingga `8/8`).\n- Dokumen yang baru diunggah tetapi belum direview atau sedang berstatus **Revisi** belum menambah persentase progres.\n- Circle dinyatakan mencapai status **Selesai (100%)** apabila seluruh **8 dari 8 Step** Risalah telah berstatus **Approved** oleh Facilitator.\n\n### Langkah Lanjutan Setelah 8/8 Step Approved\nPastikan dokumen **Abstrak** sudah diunggah di menu **Risalah 8-Step → Abstrak** agar **Risalah Full Version** lengkap mulai dari Halaman 1 (Abstrak) hingga Step 8 dan siap diperiksa untuk finalisasi.',
    question_type: 'Information',
    search_keywords: ['progres', 'persentase', 'progress 100%', 'selesai', '8/8', 'kenapa progres 0%', 'finalisasi'],
    synonyms: [
      'kenapa persentase belum naik setelah upload',
      'kapan qcc dianggap selesai',
      'cara menghitung progres risalah',
      'sudah upload tapi progres masih 0'
    ],
    tags: ['progres', 'selesai', 'risalah 8-step'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'risalahDocumentVersioning.ts — calculateApprovedProgressPct & evaluateCircleCompletionStatus',
    content_version: '2.0',
    review_notes: 'Diverifikasi langsung dari rumus approvedCount / 8 * 100 dan isFinalized.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-review', display_order: 6 }]
  },
  {
    id: 'faq-circle-members-rules',
    question: 'Berapa jumlah anggota Circle QCC dan bagaimana cara menambah atau menghapus anggota?',
    answer:
      'Satu Circle QCC terdiri dari **1 Circle Leader** dan **2 hingga 11 Anggota tambahan** (total **3 sampai 12 orang**), dengan **1 orang Facilitator** sebagai pembimbing.\n\n### Langkah Mengelola Anggota\n1. Buka menu **Members** di sidebar Circle Workspace.\n2. Untuk menambah anggota, klik tombol **Add Member**, cari nama atau NIP karyawan, lalu pilih karyawan tersebut.\n3. Untuk menghapus anggota tambahan, klik tombol hapus pada baris anggota yang bersangkutan lalu konfirmasi.\n\n### Ketentuan Penting\n- **Circle Leader** dan **Facilitator** tidak dapat dihapus dari daftar anggota; keduanya dikelola melalui menu **Circle Profile**.\n- Karyawan yang menjabat sebagai Facilitator tidak bisa dimasukkan sebagai anggota biasa dalam Circle yang sama.\n- Jika tombol **Add Member** berubah menjadi **Roster Terkunci**, berarti tahap pengumpulan akhir sudah selesai dan perubahan anggota hanya dapat diproses melalui Komite AICON.',
    question_type: 'How-to',
    search_keywords: ['anggota', 'members', 'jumlah anggota', 'add member', 'tambah anggota', 'hapus member', 'roster terkunci'],
    synonyms: [
      'minimal maksimal anggota circle',
      'cara tambah anggota qcc',
      'kenapa tidak bisa tambah anggota',
      'hapus anggota circle'
    ],
    tags: ['members', 'ketentuan qcc'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'MembersTab.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai tombol Add Member, pengecualian Leader/Facilitator, dan status Roster Terkunci.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-profile', display_order: 8 }]
  },
  {
    id: 'faq-circle-profile-facilitator',
    question: 'Bagaimana cara mengubah data Circle Profile atau mengganti Facilitator?',
    answer:
      'Data identitas organisasi Circle dan penugasan Facilitator dikelola melalui menu **Circle Profile** selama pengumpulan akhir belum dikunci.\n\n### Cara Mengubah Data Circle Profile\n1. Buka menu **Circle Profile** di sidebar kiri.\n2. Klik tombol **Edit Profile** di bagian kanan atas kartu.\n3. Perbarui **Nama Circle**, **Divisi**, **Sub Divisi**, atau **Departemen** sesuai kondisi aktual.\n4. Klik simpan agar perubahan tercatat pada data Circle.\n\n### Cara Mengganti Facilitator\n1. Di halaman **Circle Profile**, buka bagian informasi **Facilitator**.\n2. Gunakan tombol ganti Facilitator yang tersedia, lalu cari karyawan pengganti berdasarkan nama atau NIP.\n3. Simpan penugasan baru agar Circle Anda otomatis muncul di daftar **Data Circle** milik Facilitator pengganti.\n\n### Catatan\nJika kartu menampilkan status **Terkunci (Final)**, profil Circle sudah tidak dapat diubah mandiri. Hubungi PIC Unit Usaha atau Komite HC bila diperlukan penyesuaian.',
    question_type: 'How-to',
    search_keywords: ['circle profile', 'edit profile', 'ubah nama circle', 'ganti facilitator', 'divisi', 'departemen'],
    synonyms: [
      'cara ganti facilitator circle',
      'ubah departemen circle',
      'edit profil circle',
      'kenapa tombol edit profile tidak muncul'
    ],
    tags: ['circle profile', 'facilitator', 'profil'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CircleProfileTab.tsx & FacilitatorReassignmentModal.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai form Edit Profile dan fitur penggantian Facilitator.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-profile', display_order: 9 }]
  },
  {
    id: 'faq-circle-upload-troubleshoot',
    question: 'Mengapa file Risalah atau Abstrak gagal diunggah atau tidak muncul di Risalah Full Version?',
    answer:
      'Kegagalan unggah biasanya terjadi karena format file tidak sesuai, ukuran melebihi batas, atau koneksi jaringan terputus saat proses pengiriman.\n\n### Cara Mengatasi\n1. **Periksa format file:** Gunakan hanya format `.pdf`. File selain PDF (seperti `.docx`, `.xlsx`, atau `.zip`) akan ditolak.\n2. **Periksa ukuran file:** Pastikan ukuran dokumen tidak lebih dari **10 MB**. Kompres gambar di dalam slide atau PDF jika ukurannya terlalu besar.\n3. **Segarkan tampilan:** Klik tombol **Refresh** di kanan atas header untuk memuat versi terbaru dari server.\n4. **Periksa Risalah Full Version:** Preview **Risalah Full Version** menyusun **Abstrak** (Halaman 1) diikuti **Step 1 hingga Step 8** yang sudah diunggah melalui fitur **Navigasi Step**, **Tab Baru**, dan **Unduh**.\n\n### Jika Masih Gagal\nCatat pesan error yang muncul di layar lalu laporkan kepada Facilitator atau PIC Unit Usaha Anda.',
    question_type: 'Troubleshooting',
    search_keywords: ['gagal upload', 'tidak bisa unggah', 'error upload', 'ukuran file', '10 mb', 'full version', 'tidak muncul'],
    synonyms: [
      'kenapa file gagal diupload',
      'kenapa risalah tidak bisa diunggah',
      'error saat upload pdf',
      'dokumen tidak tampil di full version'
    ],
    tags: ['troubleshooting', 'upload', 'risalah 8-step'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'RisalahUploadTab.tsx & RisalahFullVersionPreviewModal.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai validasi upload dan modal Preview Risalah Full Version.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-trouble', display_order: 10 }]
  },
  {
    id: 'faq-circle-login-access',
    question: 'Mengapa saya gagal masuk ke Circle Workspace atau tombol unggah terkunci?',
    answer:
      'Kendala akses biasanya disebabkan oleh pilihan Program/Role yang tidak sesuai saat login atau karena periode penjurian telah mengunci perubahan dokumen.\n\n### Cara Memeriksa Saat Gagal Login\n1. Pastikan Anda memilih program **QCC** (sesuai pendaftaran Circle Anda) di halaman Login.\n2. Pada pilihan Role, pilih **Circle** (atau **Facilitator** menggunakan NIP yang terdaftar).\n3. Periksa kembali penulisan **Username** atau **NIP** dan **Password** (perhatikan huruf besar/kecil serta spasi).\n4. Jika tetap gagal karena lupa kata sandi, klik **Lupa Password** di halaman Login atau hubungi PIC Unit Usaha.\n\n### Catatan Pendaftaran & Akun Facilitator\n- Saat registrasi Circle baru, **Password** wajib diisi 2 kali (dengan konfirmasi), **Circle Leader** harus minimal level **Staff ke atas** (bukan Operator), dan kontak wajib yang disimpan adalah **Nomor WhatsApp / Telepon Facilitator**.\n- Setelah pendaftaran berhasil, halaman sukses menampilkan **Username & Password Circle** (ikon mata buka/tutup) sekaligus **Username/NIP & Password Default Facilitator** beserta tombol salin pesan agar Facilitator langsung mengetahui bahwa ia terdaftar.\n\n### Mengapa Tombol Unggah atau Edit Terkunci?\n- Pengunggahan Risalah dapat dikunci otomatis apabila **Central Committee - HC** mengaktifkan kunci periode penjurian.\n- Pengeditan **Circle Profile** dan **Members** akan berstatus terkunci setelah pengumpulan akhir selesai.',
    question_type: 'Troubleshooting',
    search_keywords: ['gagal login', 'tidak bisa masuk', 'terkunci', 'lock', 'penjurian', 'role salah', 'username nip'],
    synonyms: [
      'kenapa tidak bisa login circle',
      'akses ditolak saat login',
      'kenapa upload terkunci',
      'tombol upload mati'
    ],
    tags: ['login', 'troubleshooting', 'akses'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Circle Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'LoginPage.tsx & hcSettings.ts Judging Lock',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai validasi login role dan kunci penjurian.',
    mappings: [{ workspace_id: 'circle', category_id: 'cat-circle-trouble', display_order: 11 }]
  },

  // =========================================================================
  // FACILITATOR WORKSPACE FAQs (10 Total Published with Shared FAQs)
  // =========================================================================
  {
    id: 'faq-fac-review-step',
    question: 'Bagaimana cara membuka Data Circle dan melakukan review dokumen Risalah 8-Step?',
    answer:
      'Seluruh pemeriksaan dan keputusan review (**Lulus Review / Approved** atau **Perlu Revisi**) dilakukan melalui halaman detail Circle di menu **Data Circle**.\n\n### Langkah-Langkah\n1. Klik tulisan **Data Circle** di sidebar untuk membuka tabel daftar Circle bimbingan Anda, atau klik ikon panah di kanan tulisan **Data Circle** untuk langsung memilih Circle dari daftar sub-menu.\n2. Klik Circle yang ingin diperiksa untuk membuka halaman detail Circle.\n3. Pada bagian **Dokumen Risalah 8-Step**, pilih Step yang sudah diunggah oleh Circle.\n4. Klik **Preview** untuk memeriksa isi dokumen (atau **Riwayat Versi** untuk mengecek unggahan sebelumnya).\n5. Pilih keputusan **Lulus Review** atau **Perlu Revisi**, isi catatan feedback yang jelas, lalu kirim keputusan review.\n\n### Catatan\nKeputusan dan catatan feedback yang Anda kirim langsung tampil di menu **Review & Feedback** milik Circle terkait.',
    question_type: 'How-to',
    search_keywords: ['review', 'feedback', 'approve', 'approved', 'lulus review', 'perlu revisi', 'data circle', 'menilai risalah'],
    synonyms: [
      'cara approve step circle',
      'memberikan revisi risalah',
      'membuka daftar circle pendampingan',
      'cara menilai step qcc'
    ],
    tags: ['data circle', 'review', 'feedback'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewerDashboard.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai alur navigasi Data Circle dan panel keputusan review.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 1 }]
  },
  {
    id: 'faq-fac-sequential-approval',
    question: 'Mengapa tombol Lulus Review (Approve) atau Perlu Revisi pada suatu Step belum bisa diklik?',
    answer:
      'Sistem AICON 2027 menerapkan **persetujuan berjenjang (berurutan)** dari **Step 1 sampai Step 8** agar kualitas analisis QCC terjaga secara runtut, serta **penguncian otomatis saat Masa Penjurian (Penyisihan)**.\n\n### Penyebab Tombol Belum Aktif\n- **Step sebelumnya belum Approved:** Misalnya, Anda tidak dapat menyetujui **Step 3** apabila **Step 1** atau **Step 2** masih berstatus belum direview, perlu revisi, atau belum diunggah.\n- **Belum ada dokumen pada Step tersebut:** Persetujuan hanya dapat diberikan jika Circle sudah mengunggah dokumen pada Step terkait.\n- **Periode sudah masuk Penyisihan (Masa Penjurian):** Saat tanggal program memasuki tahap **Penyisihan**, tombol **Lulus Review / Approve** dan **Perlu Revisi** milik Facilitator otomatis **terkunci** agar data penilaian tetap final.\n\n### Yang Tetap Dapat Anda Lakukan\n- Saat belum masuk masa Penyisihan, Anda tetap bisa membuka **Preview** dokumen Step berikutnya dan tetap dapat memberikan keputusan **Perlu Revisi** pada Step mana pun yang sudah diunggah.\n- Selesaikan persetujuan Step sebelumnya secara berurutan agar tombol **Lulus Review** pada Step berikutnya terbuka otomatis.',
    question_type: 'Troubleshooting',
    search_keywords: ['tombol approve terkunci', 'tidak bisa approve', 'berurutan', 'sequential', 'step sebelumnya', 'lulus review terkunci', 'penyisihan', 'masa penjurian', 'kunci aksi'],
    synonyms: [
      'kenapa tidak bisa lulus review step 2',
      'kenapa tombol setujui tidak aktif',
      'aturan urutan approval step',
      'approve step loncat',
      'kenapa approve dan revisi terkunci saat penyisihan'
    ],
    tags: ['review', 'approval berjenjang', 'penjurian', 'troubleshooting'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'risalahDocumentVersioning.ts & ReviewerDashboard.tsx (Penyisihan Judging Lock)',
    content_version: '2.1',
    review_notes: 'Ditambahkan penjelasan penguncian otomatis Approve & Perlu Revisi saat tahap Penyisihan (Masa Penjurian).',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 2 }]
  },
  {
    id: 'faq-fac-revision-cascade',
    question: 'Apa dampaknya jika saya memberi status Perlu Revisi pada Step yang sudah pernah disetujui?',
    answer:
      'Facilitator tetap dapat memberikan **Perlu Revisi** pada Step yang sebelumnya sudah **Approved** apabila ditemukan hal penting yang perlu diperbaiki oleh Circle.\n\n### Dampak pada Step & Video Pendukung\n- Step yang diberi status **Perlu Revisi** akan diminta unggah ulang oleh Circle.\n- Jika Step tersebut memiliki **video pendukung**, video akan **otomatis dihapus (dipindahkan ke Trash) di Google Drive** untuk menghemat kapasitas penyimpanan.\n- Seluruh Step setelahnya yang sudah sempat disetujui (misalnya Step 3 dan Step 4 ketika Step 2 diminta revisi) akan otomatis **direset ke status menunggu review ulang** agar selaras dengan perbaikan pada Step sebelumnya.\n- Dokumen PDF yang sudah pernah diunggah Circle dan catatan review terdahulu **tidak akan terhapus** dan tetap tersimpan lengkap di **Riwayat Versi**.\n\n### Langkah Lanjutan\nSetelah Circle mengunggah dokumen revisi pada Step tersebut, tinjau dan setujui kembali secara berurutan mulai dari Step yang direvisi.',
    question_type: 'Information',
    search_keywords: ['perlu revisi', 'cascade reset', 'revisi step sudah approve', 'reset step', 'dampak revisi'],
    synonyms: [
      'kenapa step selanjutnya ikut reset',
      'revisi ulang step yang sudah disetujui',
      'apakah dokumen hilang jika direvisi',
      'efek beri revisi di step awal'
    ],
    tags: ['revisi', 'approval berjenjang', 'review'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'risalahDocumentVersioning.ts — Cascade Reset Policy',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai kebijakan cascade reset non-destruktif.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 3 }]
  },
  {
    id: 'faq-fac-review-reupload',
    question: 'Bagaimana cara mengetahui Circle yang sudah mengunggah revisi dan melakukan review ulang?',
    answer:
      'Setiap kali Circle mengunggah versi perbaikan (`V2`, `V3`, dst.), sistem otomatis menandai Step tersebut sebagai menunggu pemeriksaan ulang.\n\n### Langkah-Langkah\n1. Buka halaman **Overview** dan periksa panel **Prioritas Tindak Lanjut** untuk melihat Circle yang memiliki Step menunggu review.\n2. Klik nama Circle terkait (atau buka melalui menu **Data Circle**).\n3. Periksa nomor versi aktif terbaru (`V2`, `V3`, dst.) pada baris Step, lalu klik **Preview** untuk mengecek perbaikan yang dilakukan Circle.\n4. Bila ingin membandingkan dengan file sebelumnya, klik **Riwayat Versi**.\n5. Kirim keputusan terbaru (**Lulus Review** atau **Perlu Revisi**) beserta catatan feedback.',
    question_type: 'How-to',
    search_keywords: ['review ulang', 'revisi terbaru', 'prioritas tindak lanjut', 'versi v2', 'unggah ulang circle'],
    synonyms: [
      'cek circle yang sudah upload revisi',
      'cara review versi baru',
      'bagaimana tahu circle sudah perbaiki dokumen'
    ],
    tags: ['overview', 'review', 'revisi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewerDashboard.tsx — Prioritas Tindak Lanjut',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai panel Prioritas Tindak Lanjut dan versi dokumen aktif.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 4 }]
  },
  {
    id: 'faq-fac-abstrak-review',
    question: 'Kapan dan bagaimana cara Facilitator melakukan review dokumen Abstrak?',
    answer:
      'Dokumen **Abstrak** dapat dilihat melalui **Preview** kapan saja setelah Circle mengunggahnya, tetapi persetujuan (approval) Abstrak baru dibuka setelah seluruh **Step 1 hingga Step 8** berstatus **Approved**.\n\n### Langkah-Langkah\n1. Pastikan seluruh **Step 1 sampai Step 8** pada Circle terkait sudah berstatus **Approved**.\n2. Buka bagian **Abstrak** pada halaman detail Circle di menu **Data Circle**.\n3. Klik **Preview** untuk memeriksa kesesuaian isi Abstrak dengan hasil QCC.\n4. Berikan keputusan **Lulus Review** jika sudah sesuai, atau pilih **Perlu Revisi** disertai catatan perbaikan.\n\n### Jika Tombol Approval Abstrak Masih Terkunci\nPeriksa kembali daftar **Step 1–8**. Jika masih ada satu Step yang belum **Approved**, selesaikan persetujuan Step tersebut terlebih dahulu.',
    question_type: 'How-to',
    search_keywords: ['abstrak', 'review abstrak', 'approve abstrak', 'abstrak terkunci', 'finalisasi'],
    synonyms: [
      'kenapa tombol approve abstrak terkunci',
      'kapan bisa setujui abstrak',
      'cara memeriksa abstrak circle'
    ],
    tags: ['abstrak', 'review', 'data circle'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'risalahDocumentVersioning.ts — ABSTRAK_APPROVAL_LOCK_MESSAGE',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai penguncian approval Abstrak hingga 8/8 Step Approved.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 5 }]
  },
  {
    id: 'faq-fac-overview-status',
    question: 'Apa arti status On Track, Terlambat, Selesai, dan Posisi Bottleneck di Overview?',
    answer:
      'Halaman **Overview** merangkum progres seluruh Circle bimbingan Anda berdasarkan jadwal resmi **Pendampingan Periode 1 dan Periode 2** yang ditetapkan HC Pusat.\n\n### Arti Indikator\n- **On Track:** Progres Circle masih berada dalam tenggat jadwal pendampingan aktif.\n- **Terlambat:** Progres Step Circle sudah melewati batas waktu jadwal atau belum mengunggah dokumen sama sekali.\n- **Selesai:** Seluruh **8/8 Step** Risalah Circle telah berstatus **Approved**.\n- **Posisi Bottleneck:** Menunjukkan penyebab utama hambatan pada Circle terlambat, misalnya tertahan di tahap **Revisi**, menunggu **Review Facilitator**, atau **Belum Submit**.\n\n### Cara Cepat Menindaklanjuti\nKlik kartu **Status Progres** atau baris pada **Prioritas Tindak Lanjut** untuk langsung membuka daftar **Data Circle** yang relevan.',
    question_type: 'Information',
    search_keywords: ['on track', 'terlambat', 'selesai', 'bottleneck', 'status progres', 'overview', 'pendampingan'],
    synonyms: [
      'arti on track terlambat',
      'apa itu posisi bottleneck',
      'cara melihat circle terlambat',
      'ringkasan progres circle bimbingan'
    ],
    tags: ['overview', 'status progres', 'bottleneck'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewerDashboard.tsx & DelayedBottleneckCard.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai kalkulasi status dan kartu Overview Facilitator.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-overview', display_order: 6 }]
  },
  {
    id: 'faq-fac-missing-circle',
    question: 'Mengapa Circle yang saya dampingi tidak muncul di daftar Data Circle?',
    answer:
      'Menu **Data Circle** hanya menampilkan Circle yang mencantumkan **NIP akun Anda** sebagai Facilitator pada profil Circle mereka.\n\n### Cara Memeriksa dan Mengatasi\n1. Klik tombol **Refresh** di kanan atas header untuk memuat data terbaru.\n2. Konfirmasi kepada Circle Leader bahwa NIP Anda sudah terdaftar sebagai Facilitator di menu **Circle Profile** pada Circle Workspace mereka.\n3. Jika sebelumnya ada pergantian Facilitator, pastikan Circle sudah menyimpan penugasan Facilitator baru.\n4. Bila NIP sudah sesuai tetapi Circle tetap belum muncul, hubungi PIC Business Unit Committee atau Komite HC.',
    question_type: 'Troubleshooting',
    search_keywords: ['circle tidak muncul', 'daftar kosong', 'nip facilitator', 'data circle kosong', 'tidak tampil'],
    synonyms: [
      'kenapa circle bimbingan tidak ada',
      'circle saya tidak tampil di data circle',
      'data circle tidak muncul'
    ],
    tags: ['troubleshooting', 'data circle', 'penugasan'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewerDashboard.tsx — Facilitator NIP Assignment Matching',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai aturan pemetaan NIP Facilitator.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-account', display_order: 8 }]
  },
  {
    id: 'faq-fac-sync-refresh',
    question: 'Mengapa dokumen baru dari Circle atau status review belum langsung terbarui di layar?',
    answer:
      'Jika Circle baru saja mengunggah dokumen saat halaman Facilitator Workspace sedang terbuka, tampilan layar mungkin masih menyimpan data sebelum unggahan masuk.\n\n### Cara Menyegarkan Data\n1. Klik tombol **Refresh** di bagian kanan atas header.\n2. Tunggu hingga proses pemuatan selesai, lalu periksa kembali nomor versi dokumen (`V1`, `V2`, dst.) pada Step terkait.\n3. Jika koneksi sempat terputus saat Anda mengirim review, periksa apakah keputusan review sudah muncul pada daftar status Step; bila belum, kirim ulang keputusan review Anda.',
    question_type: 'Troubleshooting',
    search_keywords: ['refresh', 'data belum update', 'sinkronisasi', 'dokumen baru belum muncul', 'status tidak berubah'],
    synonyms: [
      'circle sudah upload tapi belum masuk',
      'cara memperbarui data facilitator',
      'status review tidak berubah'
    ],
    tags: ['troubleshooting', 'refresh', 'sinkronisasi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Facilitator Workspace',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'ReviewerDashboard.tsx — Refresh Action',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai mekanisme penyegaran data di Facilitator Workspace.',
    mappings: [{ workspace_id: 'facilitator', category_id: 'cat-fac-account', display_order: 9 }]
  },

  // =========================================================================
  // BUSINESS UNIT COMMITTEE WORKSPACE FAQs (8 Total Published with Shared FAQs)
  // =========================================================================
  {
    id: 'faq-bu-dashboard-followup',
    question: 'Bagaimana cara memantau Circle terlambat dan mengirim pengingat tindak lanjut unit?',
    answer:
      'Halaman **Dashboard** menampilkan ringkasan progres, **Posisi Bottleneck**, **Prioritas Tindak Lanjut**, dan **Monitoring Facilitator** khusus untuk unit usaha yang menjadi wilayah PIC Anda.\n\n### Langkah-Langkah\n1. Pilih program **QCC** atau **QCP** serta filter **Periode** di kanan atas header.\n2. Periksa kartu **Status Progres** (`Total Circle`, `On Track`, `Terlambat`, `Selesai`) dan panel **Posisi Bottleneck** untuk melihat hambatan utama unit.\n3. Pada panel **Prioritas Tindak Lanjut**, klik tombol **Salin WA** pada baris terkait, lalu tempelkan pesan tersebut ke WhatsApp **Facilitator** yang memegang Circle tersebut (1 pesan otomatis menggabungkan seluruh Circle bimbingan Facilitator terkait dalam format reminder/tugas).\n4. Klik baris Circle atau menu **Monitoring Circle** untuk menelusuri detail progres Step 1–8.',
    question_type: 'How-to',
    search_keywords: ['prioritas tindak lanjut', 'salin wa', 'pengingat', 'circle terlambat', 'bottleneck', 'dashboard unit', 'facilitator'],
    synonyms: [
      'cara follow up circle terlambat',
      'kirim pengingat wa ke facilitator',
      'cara cek circle terlambat di unit'
    ],
    tags: ['dashboard', 'tindak lanjut', 'monitoring unit'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx — Unit View & Salin WA ke Facilitator',
    content_version: '2.1',
    review_notes: 'Disesuaikan: tujuan Salin WA Komite Unit Usaha khusus ditujukan ke Facilitator (gabungan seluruh Circle pegangannya).',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-dashboard', display_order: 1 }]
  },
  {
    id: 'faq-bu-unit-scope',
    question: 'Mengapa saya hanya dapat melihat data Circle dari unit usaha saya sendiri?',
    answer:
      'Setiap akun **Business Unit Committee** dipetakan otomatis ke **Unit Usaha (PIC Unit)** masing-masing sehingga data Circle, Facilitator, dan progres yang tampil dibatasi strictly pada unit usaha Anda.\n\n### Tujuan Pembatasan Lingkup Data\n- Memastikan PIC Unit fokus memantau dan menindaklanjuti Circle binaan unitnya tanpa tercampur data unit lain.\n- Menjaga kerahasiaan data antar-unit usaha. Pemantauan lintas seluruh unit secara nasional hanya tersedia pada **Central Committee - Human Capital**.\n\n### Jika Penugasan Unit Anda Tidak Sesuai\nJika unit usaha yang tampil pada workspace tidak cocok dengan penugasan resmi Anda, hubungi **Central Committee - Human Capital** untuk penyesuaian data PIC Unit.',
    question_type: 'Information',
    search_keywords: ['unit usaha', 'pic unit', 'lintas unit', 'lingkup data', 'hanya unit sendiri', 'akses unit'],
    synonyms: [
      'kenapa hanya muncul unit saya saja',
      'cara melihat unit usaha lain',
      'data unit lain tidak tampil'
    ],
    tags: ['hak akses', 'lingkup unit', 'pic unit'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'committeeUnits.ts & CommitteeDashboard.tsx Scope Filtering',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai isolasi data berbasis PIC Unit.',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-dashboard', display_order: 2 }]
  },
  {
    id: 'faq-bu-readonly-scope',
    question: 'Mengapa Business Unit Committee hanya memiliki akses Read-Only pada dokumen dan jadwal?',
    answer:
      'Dalam alur kerja AICON 2027, **Business Unit Committee** berperan sebagai pengawas dan koordinator monitoring di tingkat unit usaha, sehingga seluruh dokumen Risalah dan jadwal pusat bersifat **Read-Only**.\n\n### Batasan Kewenangan\n- **Review & Approval Risalah:** Komite Unit dapat melihat dokumen via **Preview** dan **Riwayat Versi** serta membaca hasil review, tetapi keputusan **Approved** atau **Perlu Revisi** hanya dapat diberikan oleh **Facilitator** yang mendampingi Circle.\n- **Jadwal Pendampingan:** Pengaturan **Jadwal Pendampingan Periode 1 & 2** dan agenda konvensi hanya dapat diubah oleh **Central Committee - Human Capital**.',
    question_type: 'Information',
    search_keywords: ['read only', 'hak akses', 'tidak bisa edit', 'ubah jadwal', 'approve', 'kewenangan komite unit'],
    synonyms: [
      'kenapa tidak bisa approve risalah',
      'kenapa jadwal tidak bisa diubah',
      'akses read only komite unit',
      'mengapa tombol edit tidak ada'
    ],
    tags: ['hak akses', 'read-only', 'monitoring circle'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx & HcSlaReadOnlyBanner.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai pemisahan izin Unit (Read-Only) vs Facilitator & HC Pusat.',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-monitoring', display_order: 3 }]
  },
  {
    id: 'faq-bu-monitor-facilitator',
    question: 'Bagaimana cara memantau kinerja pendampingan Facilitator dan mengunduh rekap CSV?',
    answer:
      'Anda dapat mengecek antrean review pada setiap Facilitator unit melalui panel **Monitoring Facilitator** dan mengunduh laporan monitoring dalam format CSV.\n\n### Langkah Memantau Facilitator\n1. Buka halaman **Dashboard** pada Business Unit Committee Workspace.\n2. Gulir ke bagian **Monitoring Facilitator** untuk melihat jumlah Circle bimbingan, progres, serta Step yang masih menunggu review pada masing-masing Facilitator.\n3. Klik **Salin WA** pada baris Facilitator bila perlu mengirimkan pengingat koordinasi.\n\n### Langkah Mengunduh Rekap CSV\n1. Terapkan filter program (**QCC / QCP**) dan **Periode** yang diinginkan.\n2. Klik tombol **Export CSV** untuk mengunduh rekap data monitoring unit usaha ke perangkat Anda.',
    question_type: 'How-to',
    search_keywords: ['monitoring facilitator', 'export csv', 'unduh laporan', 'rekap unit', 'salin wa facilitator'],
    synonyms: [
      'cara memantau facilitator unit',
      'download csv monitoring unit',
      'ekspor data circle unit'
    ],
    tags: ['monitoring facilitator', 'export csv', 'dashboard'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'MonitoringFacilitatorSection.tsx & CommitteeDashboard.tsx Export CSV',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai panel Monitoring Facilitator dan tombol Export CSV.',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-monitoring', display_order: 4 }]
  },
  {
    id: 'faq-bu-review-discrepancy',
    question: 'Apa yang harus dilakukan jika ditemukan ketidaksesuaian pada dokumen Risalah Circle?',
    answer:
      'Karena akun Business Unit Committee bersifat **Read-Only** terhadap keputusan review, tindak lanjut atas ketidaksesuaian dokumen dilakukan melalui koordinasi langsung dengan Facilitator dan Circle Leader.\n\n### Langkah Tindak Lanjut\n1. Buka detail Circle pada menu **Monitoring Circle** dan periksa dokumen melalui **Preview** serta **Riwayat Versi**.\n2. Catat nomor Step, versi dokumen, dan poin ketidaksesuaian yang ditemukan.\n3. Gunakan tombol **Salin WA** atau hubungi **Facilitator** pembimbing Circle tersebut agar Facilitator dapat memberikan status **Perlu Revisi** beserta catatan resmi di sistem.\n4. Pantau pembaruan status dan versi dokumen berikutnya melalui **Monitoring Circle** dan tombol **Refresh**.',
    question_type: 'How-to',
    search_keywords: ['ketidaksesuaian', 'dokumen salah', 'koordinasi facilitator', 'tindak lanjut temuan', 'revisi'],
    synonyms: [
      'apa yang dilakukan jika risalah salah',
      'cara minta revisi dari komite unit',
      'temuan pemeriksaan dokumen unit'
    ],
    tags: ['monitoring circle', 'tindak lanjut', 'koordinasi'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx — Read-Only Monitoring Workflow',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai alur koordinasi Read-Only Komite Unit.',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-monitoring', display_order: 6 }]
  },
  {
    id: 'faq-bu-filter-refresh',
    question: 'Bagaimana cara menyaring daftar Monitoring Circle berdasarkan Departemen, Facilitator, atau Status?',
    answer:
      'Menu **Monitoring Circle** menyediakan pencarian dan filter berlapis untuk membantu Anda menemukan Circle tertentu secara cepat.\n\n### Langkah-Langkah\n1. Buka menu **Monitoring Circle** di sidebar kiri.\n2. Gunakan kolom pencarian untuk mengetik **Nama Circle** atau nama anggota/leader.\n3. Pilih filter **Departemen**, **Facilitator**, atau **Status** (`On Track`, `Terlambat`, `Selesai`, dsb.) sesuai kebutuhan.\n4. Klik baris Circle untuk membuka detail **Risalah 8-Step** secara Read-Only.\n\n### Jika Data Belum Terbaru\nKlik tombol **Refresh** di kanan atas header untuk memuat pembaruan terbaru dari server, atau reset filter apabila daftar terlihat kosong.',
    question_type: 'How-to',
    search_keywords: ['filter', 'monitoring circle', 'departemen', 'status', 'cari circle', 'refresh'],
    synonyms: [
      'cara cari circle di unit',
      'filter berdasarkan departemen',
      'kenapa tabel monitoring kosong'
    ],
    tags: ['monitoring circle', 'filter', 'pencarian'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Process Owner Business Unit Committee',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx — Monitoring Circle Table & Filters',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai kontrol filter pada Monitoring Circle Komite Unit.',
    mappings: [{ workspace_id: 'business_unit_committee', category_id: 'cat-bu-account', display_order: 7 }]
  },

  // =========================================================================
  // CENTRAL COMMITTEE - HUMAN CAPITAL FAQs (8 Total Published with Shared FAQs)
  // =========================================================================
  {
    id: 'faq-hc-national-monitoring',
    question: 'Bagaimana cara memantau progres program QCC dan QCP lintas Unit Usaha secara nasional?',
    answer:
      'Central Committee - Human Capital memiliki akses pemantauan menyeluruh lintas seluruh Unit Usaha melalui menu **Dashboard HC** dan **Monitoring Circle**.\n\n### Langkah-Langkah\n1. Di bagian kanan atas header, pilih program **QCC** atau **QCP**, filter **Periode**, serta filter **Semua Unit (PIC)** jika ingin memfokuskan ke unit tertentu.\n2. Pada **Dashboard HC**, pantau ringkasan eksekutif, grafik capaian antar-unit, dan panel **Prioritas Tindak Lanjut (PIC Unit Usaha)**.\n3. Buka menu **Monitoring Circle** untuk melihat analisa lanjutan dan direktori seluruh Circle lintas unit.\n4. Klik nama unit usaha pada **Prioritas Tindak Lanjut** untuk langsung memfilter dashboard ke unit tersebut.',
    question_type: 'How-to',
    search_keywords: ['monitoring nasional', 'lintas unit', 'qcc qcp', 'dashboard hc', 'semua unit', 'perbandingan unit'],
    synonyms: [
      'cara memantau progres program di tingkat pusat',
      'lihat semua circle seluruh unit',
      'ganti tampilan qcc ke qcp',
      'filter pic unit usaha'
    ],
    tags: ['dashboard hc', 'monitoring lintas unit', 'qcc & qcp'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx & HcExecutiveCharts.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai modul Dashboard HC dan filter lintas unit.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-dashboard', display_order: 1 }
    ]
  },
  {
    id: 'faq-hc-monitoring-views',
    question: 'Apa perbedaan Analisa Per Bulan, Distribusi Per Step (0/8–8/8), dan Data All Circle?',
    answer:
      'Menu **Monitoring Circle** pada Central Committee - HC menyediakan tiga sudut pandang untuk mengevaluasi progres secara menyeluruh:\n\n- **Analisa Per Bulan:** Menampilkan tren perkembangan dan capaian penyelesaian Circle dari bulan ke bulan lintas unit usaha.\n- **Distribusi Per Step (0/8–8/8):** Memetakan sebaran jumlah Circle pada setiap tingkat penyelesaian Step Risalah, mulai dari belum mulai (`0/8`) hingga selesai (`8/8`).\n- **Data All Circle:** Direktori lengkap seluruh Circle dari semua unit usaha dilengkapi pencarian, filter unit/status, serta akses **Preview** dokumen Risalah 8-Step.',
    question_type: 'Information',
    search_keywords: ['analisa per bulan', 'distribusi per step', '0/8', '8/8', 'data all circle', 'monitoring lintas unit'],
    synonyms: [
      'fungsi analisa per bulan',
      'cara melihat distribusi step nasional',
      'rekap semua circle hc'
    ],
    tags: ['monitoring circle', 'analisa', 'distribusi step'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'HcMonthlyMonitoringView, HcStepMonitoringView, HcAllCirclesView',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai ketiga sub-view Monitoring Circle HC.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-monitoring', display_order: 2 }
    ]
  },
  {
    id: 'faq-hc-schedule-wa',
    question: 'Bagaimana cara mengatur Jadwal Pendampingan, Presentasi Final, Penganugerahan, dan notifikasi WhatsApp PIC Unit?',
    answer:
      'Jadwal resmi AICON 2027 (termasuk pemisahan tahap **Presentasi Final** dan **Penganugerahan / Awarding**) serta daftar nomor WhatsApp PIC Unit dikelola secara terpusat melalui menu **Jadwal & Notif WA**.\n\n### Langkah Mengatur Jadwal & Kontak PIC\n1. Buka menu **Jadwal & Notif WA** di sidebar Central Committee - HC.\n2. Atur tanggal **Jadwal Pendampingan Periode 1 & 2**, tahap **Penyisihan**, serta nomor WhatsApp masing-masing **PIC Unit Usaha**.\n3. Pada bagian akhir timeline, atur dua tahap secara terpisah:\n   - **Presentasi Final:** Isi tanggal mulai, tanggal selesai, dan keterangan penjurian final makalah.\n   - **Penganugerahan (Awarding):** Pilih mode **Tetapkan Tanggal** (lengkap dengan lokasi, waktu, dan catatan acara) atau mode **Dilaksanakan di Lain Waktu (TBA)** jika jadwal puncak belum ditentukan. Gunakan opsi **Terapkan Jadwal Penganugerahan ke Periode 1 & Periode 2** bila acara puncak digabung.\n4. Klik **Simpan Jadwal** agar seluruh perubahan langsung tersinkron ke semua role.\n\n### Langkah Mengirim Notifikasi WA ke PIC Unit\n1. Pada **Dashboard HC**, buka panel **Prioritas Tindak Lanjut (PIC Unit Usaha)**.\n2. Klik **Kirim WA PIC Unit** untuk menyalin atau membuka pesan pengingat, atau gunakan **Kirim Otomatis WA** apabila konfigurasi WA Gateway sudah diisi pada menu **Jadwal & Notif WA**.',
    question_type: 'How-to',
    search_keywords: ['jadwal pendampingan', 'periode 1', 'periode 2', 'presentasi final', 'penganugerahan', 'awarding', 'tba', 'notif wa', 'whatsapp', 'wa gateway', 'pic unit'],
    synonyms: [
      'cara mengubah jadwal aicon',
      'setting tanggal periode pendampingan',
      'atur jadwal penganugerahan awarding tba',
      'terapkan jadwal ke periode 1 dan 2',
      'kirim wa otomatis ke pic unit',
      'konfigurasi nomor wa pic unit'
    ],
    tags: ['jadwal', 'awarding', 'notif wa', 'pengaturan hc'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'HcScheduleSettingsTab.tsx, ProgramScheduleTimeline.tsx & hcSettingsService.ts',
    content_version: '2.1',
    review_notes: 'Ditambahkan panduan pemisahan Presentasi Final & Penganugerahan (Awarding), mode TBA, dan Terapkan ke Periode 1 & 2.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-schedule', display_order: 3 }
    ]
  },
  {
    id: 'faq-hc-bottleneck-escalation',
    question: 'Bagaimana cara mengidentifikasi Circle terlambat, bottleneck, dan revisi tertunda lintas unit?',
    answer:
      'Anda dapat mendeteksi hambatan program secara cepat dari **Dashboard HC** dan sub-menu **Monitoring Circle** tanpa perlu memeriksa unit satu per satu.\n\n### Langkah-Langkah\n1. Pada **Dashboard HC**, lihat panel **Posisi Bottleneck** untuk mengetahui apakah hambatan terbesar berasal dari Circle yang **Belum Submit**, menunggu **Review Facilitator**, atau tertahan di tahap **Revisi**.\n2. Periksa daftar **Prioritas Tindak Lanjut (PIC Unit Usaha)** yang mengurutkan unit usaha dengan jumlah Circle terlambat terbanyak.\n3. Klik baris unit terkait untuk memfilter tampilan ke unit tersebut, lalu gunakan **Kirim WA PIC Unit** untuk eskalasi tindak lanjut.\n4. Buka **Distribusi Per Step (0/8–8/8)** di menu **Monitoring Circle** untuk melihat di Step mana mayoritas Circle tertahan.',
    question_type: 'How-to',
    search_keywords: ['bottleneck', 'circle terlambat', 'revisi tertunda', 'eskalasi', 'prioritas tindak lanjut', 'pic unit'],
    synonyms: [
      'cara deteksi unit terlambat',
      'melihat hambatan qcc nasional',
      'unit mana yang paling banyak terlambat'
    ],
    tags: ['bottleneck', 'eskalasi', 'dashboard hc'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx & DelayedBottleneckCard.tsx',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai alur identifikasi bottleneck dan eskalasi PIC Unit.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-dashboard', display_order: 4 }
    ]
  },
  {
    id: 'faq-hc-step-abstrak-status',
    question: 'Bagaimana cara memeriksa status persetujuan Step 1–8 dan Abstrak pada setiap Circle?',
    answer:
      'Detail status persetujuan setiap Step dan kelengkapan dokumen Abstrak dapat dilihat langsung dari direktori **Data All Circle**.\n\n### Langkah-Langkah\n1. Buka menu **Monitoring Circle**, lalu pilih tab **Data All Circle**.\n2. Cari Circle berdasarkan nama atau saring berdasarkan **Unit Usaha** dan **Status**.\n3. Klik baris Circle untuk membuka rincian **Dokumen Risalah 8-Step** beserta status masing-masing Step (`Approved`, `Perlu Revisi`, `Belum Direview`, atau `Belum Submit`) dan status dokumen **Abstrak**.\n4. Klik **Preview** atau **Riwayat Versi** bila ingin meninjau isi dokumen langsung di aplikasi.',
    question_type: 'How-to',
    search_keywords: ['status step', 'abstrak', 'data all circle', 'cek approval', 'preview dokumen', 'risalah full version'],
    synonyms: [
      'cara cek circle mana yang sudah upload abstrak',
      'lihat dokumen risalah dari hc',
      'periksa status approval step 1-8'
    ],
    tags: ['monitoring circle', 'abstrak', 'risalah 8-step'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'HcAllCirclesView & Circle Detail Read-Only Preview',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai tampilan detail Circle dari Data All Circle.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-monitoring', display_order: 5 }
    ]
  },
  {
    id: 'faq-hc-export-sync',
    question: 'Bagaimana cara mengekspor laporan rekap CSV dan memastikan data monitoring selalu terbaru?',
    answer:
      'Anda dapat mengunduh laporan monitoring sesuai filter yang sedang aktif dan menyegarkan data kapan saja dari header workspace.\n\n### Langkah Ekspor Laporan\n1. Atur filter **Program (QCC / QCP)**, **Periode**, dan **Unit Usaha** sesuai cakupan laporan yang dibutuhkan.\n2. Klik tombol **Export CSV** untuk mengunduh file rekap yang siap dibuka di Microsoft Excel atau Google Sheets.\n\n### Memastikan Data Terbaru\n- Klik tombol **Refresh** di kanan atas header untuk menarik pembaruan unggahan dokumen dan keputusan review terbaru dari seluruh unit.\n- Jika file CSV terlihat tidak menampilkan semua unit, pastikan filter unit di header sudah diatur ke **Semua Unit (PIC)**.',
    question_type: 'How-to',
    search_keywords: ['export csv', 'unduh laporan', 'excel', 'refresh', 'sinkronisasi data', 'rekap nasional'],
    synonyms: [
      'cara download laporan qcc nasional',
      'ekspor data semua unit',
      'kenapa data csv hanya 1 unit'
    ],
    tags: ['export csv', 'laporan', 'refresh'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'CommitteeDashboard.tsx — Export CSV & Refresh',
    content_version: '2.0',
    review_notes: 'Diverifikasi sesuai fitur ekspor CSV dan penyegaran data HC Pusat.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-account', display_order: 6 }
    ]
  },
  {
    id: 'faq-hc-program-governance',
    question: 'Mengapa perubahan di menu Jadwal & Notif WA otomatis memengaruhi seluruh workspace?',
    answer:
      'Menu **Jadwal & Notif WA** merupakan sumber acuan tunggal (single source of truth) untuk tenggat waktu **Periode 1**, **Periode 2**, dan pengaturan kunci penjurian pada AICON 2027.\n\n### Dampak Perubahan Pengaturan\n- **Perubahan Tanggal Periode:** Langsung menjadi dasar perhitungan status **On Track** dan **Terlambat** di Circle Workspace, Facilitator Workspace, Business Unit Committee, dan Dashboard HC.\n- **Kunci Penjurian (Judging Lock):** Saat periode memasuki tanggal tahap **Penyisihan (Masa Penjurian)**, sistem otomatis mengunci pengunggahan dokumen oleh **Circle** sekaligus mengunci aksi review (**Lulus Review / Approve** dan **Perlu Revisi**) oleh **Facilitator** agar seluruh berkas penjurian tetap final dan konsisten.\n\n### Saran Sebelum Menyimpan\nPeriksa kembali tanggal mulai dan batas akhir setiap periode sebelum klik simpan, dan informasikan perubahan jadwal besar kepada seluruh PIC Unit Usaha.',
    question_type: 'Information',
    search_keywords: ['jadwal & notif wa', 'dampak jadwal', 'sinkronisasi jadwal', 'judging lock', 'kunci penjurian', 'penyisihan', 'approve revisi terkunci'],
    synonyms: [
      'efek ubah tanggal periode pendampingan',
      'cara kerja kunci penjurian',
      'kenapa status terlambat berubah setelah ubah jadwal',
      'kenapa facilitator tidak bisa approve saat penyisihan'
    ],
    tags: ['jadwal', 'tata kelola', 'penjurian'],
    media: [],
    status: 'Published',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Head of Program AICON 2027 - HC',
    publisher: 'Developer AICON 2027',
    last_reviewed_at: VERIFIED_REVIEW_DATE,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'hcSettingsService.ts, HcScheduleSettingsTab.tsx & ReviewerDashboard.tsx',
    content_version: '2.1',
    review_notes: 'Diperbarui: Kunci Penjurian (Penyisihan) mencakup penguncian upload Circle serta aksi Approve/Revisi Facilitator.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-schedule', display_order: 7 }
    ]
  },

  // =========================================================================
  // GOVERNANCE LIFECYCLE RECORDS (Non-Published: MUST NEVER leak to regular users!)
  // =========================================================================
  {
    id: 'faq-gov-draft-qcp-guide',
    question: 'Bagaimana ketentuan detail penyusunan dokumen DMAIC untuk program QCP 2027?',
    answer:
      'Draf panduan penyusunan dokumentasi DMAIC untuk program QCP 2027. Konten ini masih menunggu finalisasi format resmi sebelum diajukan ke tahap Review.',
    question_type: 'Information',
    search_keywords: ['dmaic', 'qcp', 'dokumen qcp', 'draft panduan'],
    synonyms: ['cara isi dokumen qcp', 'panduan dmaic qcp'],
    tags: ['qcp', 'dmaic'],
    media: [],
    status: 'Draft',
    content_owner: 'Developer AICON 2027',
    reviewer: null,
    publisher: null,
    last_reviewed_at: null,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'Pending — Draft Panduan QCP 2027',
    content_version: '0.1',
    review_notes: 'Menunggu verifikasi prosedur resmi dari pemilik proses QCP.',
    mappings: [
      { workspace_id: 'central_committee_hc', category_id: 'cat-hc-dashboard', display_order: 99 }
    ]
  },
  {
    id: 'faq-gov-review-judging-prep',
    question: 'Bagaimana persiapan dokumen untuk Penjurian Tahap 1 dan Penjurian Final AICON 2027?',
    answer:
      'Dokumen **Risalah Full Version** yang tersusun dari **Abstrak (Halaman 1)** serta **Step 1 hingga Step 8** berstatus **Approved** menjadi acuan utama penjurian. Panduan ini sedang dalam tahap Review sebelum dipublikasikan.',
    question_type: 'How-to',
    search_keywords: ['penjurian', 'tahap 1', 'penjurian final', 'persiapan juri'],
    synonyms: ['syarat ikut penjurian aicon', 'persiapan final konvensi'],
    tags: ['penjurian', 'finalisasi'],
    media: [],
    status: 'Review',
    content_owner: 'Developer AICON 2027',
    reviewer: 'Tim Penjurian AICON 2027',
    publisher: null,
    last_reviewed_at: null,
    next_review_date: NEXT_REVIEW_DATE,
    source_reference: 'Pedoman Penjurian AICON 2027 (Review Internal)',
    content_version: '0.9',
    review_notes: 'Diajukan untuk verifikasi substansi oleh pemilik proses penjurian.',
    mappings: [
      { workspace_id: 'circle', category_id: 'cat-circle-risalah', display_order: 99 },
      { workspace_id: 'facilitator', category_id: 'cat-fac-review', display_order: 99 }
    ]
  }
];

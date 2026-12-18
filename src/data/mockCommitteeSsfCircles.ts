// src/data/mockCommitteeSsfCircles.ts
// Dataset simulasi 10 Circle untuk Unit Usaha SSF SPIN ON (Lokasi: SS-TGR, PIC: Joko Supriyanto).
// Digunakan untuk preview & validasi Dashboard Monitoring-Only Komite QCC AICON 2027
// tanpa menimpa data live Google Sheets.

import type { CircleMember, CircleUser, Employee } from '../types/circle';
import type {
  GasEvidenceFile,
  GasReviewRecord,
  GasReviewerCircleItem
} from '../services/gasApi';

export const MOCK_COMMITTEE_JOKO_USER: CircleUser = {
  userId: 'USR-COM-SSF-SPINON',
  username: 'com_ssf_spin_on',
  role: 'COMMITTEE',
  circleId: 'SSF SPIN ON',
  participationId: 'PIC-SSF-SPINON',
  leaderEmployeeId: 'EMP-COM-JOKO',
  email: 'joko.supriyanto@adr-group.com',
  circleName: 'Joko Supriyanto',
  picUnit: 'SSF SPIN ON',
  lokasi: 'SS-TGR'
};

const STEP_FILE_SLUGS: Record<number, string> = {
  1: 'Step1_Menentukan_Tema',
  2: 'Step2_Analisa_Kondisi',
  3: 'Step3_Menetapkan_Target',
  4: 'Step4_Analisa_Sebab_Akibat',
  5: 'Step5_Rencana_Penanggulangan',
  6: 'Step6_Implementasi_Penanggulangan',
  7: 'Step7_Evaluasi_Hasil',
  8: 'Step8_Standarisasi_Rencana_Berikutnya'
};

const STEP_TITLES_SHORT: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisa Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisa Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penanggulangan',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi dan Rencana Berikutnya'
};

const STEP_DATES: Record<number, string> = {
  1: '2026-07-18T09:15:00+07:00',
  2: '2026-08-12T10:30:00+07:00',
  3: '2026-09-09T14:20:00+07:00',
  4: '2026-10-08T11:05:00+07:00',
  5: '2026-11-05T15:40:00+07:00',
  6: '2026-11-24T13:25:00+07:00',
  7: '2026-12-08T10:12:00+07:00',
  8: '2026-12-14T16:05:00+07:00'
};

function makeEmp(
  nip: string,
  namaLengkap: string,
  departemen: string,
  jabatan: string,
  levelJabatan: Employee['levelJabatan']
): Employee {
  return {
    employeeId: `EMP-${nip}`,
    nip,
    namaLengkap,
    namaPanggilan: namaLengkap.split(' ')[0],
    divisi: 'Manufacturing',
    subDivisi: 'SSF SPIN ON',
    departemen,
    jabatan,
    levelJabatan,
    lokasi: 'SS-TGR',
    picUnit: 'SSF SPIN ON'
  };
}

function makeMembers(
  pid: string,
  leader: Employee,
  extraNames: { nip: string; nama: string; jabatan: string }[]
): { member: CircleMember; employee: Employee }[] {
  const list: { member: CircleMember; employee: Employee }[] = [
    {
      member: {
        participationId: pid,
        employeeId: leader.employeeId,
        memberRole: 'LEADER',
        addedAt: '2026-07-02T08:00:00+07:00',
        addedBy: leader.namaLengkap
      },
      employee: leader
    }
  ];

  extraNames.forEach((m, idx) => {
    const emp = makeEmp(m.nip, m.nama, leader.departemen, m.jabatan, 'Operator');
    list.push({
      member: {
        participationId: pid,
        employeeId: emp.employeeId,
        memberRole: 'MEMBER',
        addedAt: `2026-07-0${Math.min(9, idx + 3)}T08:30:00+07:00`,
        addedBy: leader.namaLengkap
      },
      employee: emp
    });
  });

  return list;
}

function buildFiles(
  circleSlug: string,
  pid: string,
  leaderName: string,
  maxStep: number,
  options?: {
    multiVersionSteps?: number[];
    pptSteps?: number[];
  }
): GasEvidenceFile[] {
  const files: GasEvidenceFile[] = [];
  const multiSteps = new Set(options?.multiVersionSteps || []);
  const pptSteps = new Set(options?.pptSteps || []);

  for (let s = 1; s <= maxStep; s += 1) {
    const isPpt = pptSteps.has(s);
    const ext = isPpt ? 'pptx' : 'pdf';
    const mimeType = isPpt
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/pdf';
    const baseDate = STEP_DATES[s] || '2026-12-01T10:00:00+07:00';

    if (multiSteps.has(s)) {
      const v1Time = new Date(new Date(baseDate).getTime() - 4 * 24 * 60 * 60 * 1000).toISOString();
      files.push({
        evidenceId: `EV-${pid}-S${s}-V1`,
        fileId: '',
        fileName: `${circleSlug}_${STEP_FILE_SLUGS[s]}_V1.${ext}`,
        mimeType,
        sizeBytes: 1240000 + s * 115000,
        viewUrl: '',
        uploadedAt: v1Time,
        uploadedBy: leaderName,
        step: s,
        label: `Risalah Step ${s}`
      });
    }

    files.push({
      evidenceId: `EV-${pid}-S${s}-V${multiSteps.has(s) ? '2' : '1'}`,
      fileId: '',
      fileName: `${circleSlug}_${STEP_FILE_SLUGS[s]}${multiSteps.has(s) ? '_V2' : ''}.${ext}`,
      mimeType,
      sizeBytes: 1480000 + s * 132000,
      viewUrl: '',
      uploadedAt: baseDate,
      uploadedBy: leaderName,
      step: s,
      label: `Risalah Step ${s}`
    });
  }

  return files;
}

function makeReview(params: {
  id: string;
  pid: string;
  seq: number;
  step: number;
  versionTag?: string;
  recordType: 'FACILITATOR_REVIEW';
  decision: 'LULUS_REVIEW' | 'PERLU_REVISI';
  actor: Employee;
  comment: string;
  timestamp: string;
}): GasReviewRecord {
  const verSuffix = params.versionTag ? ` (${params.versionTag})` : ' (V1)';
  return {
    recordId: params.id,
    recordType: params.recordType,
    sequence: params.seq,
    participationId: params.pid,
    versionId: `Step ${params.step}${verSuffix} - ${STEP_TITLES_SHORT[params.step]}`,
    decision: params.decision,
    actorId: params.actor.employeeId,
    actorName: params.actor.namaLengkap,
    actorRole: 'FACILITATOR',
    comment: params.comment,
    timestamp: params.timestamp
  };
}

// Shared Facilitators for SSF SPIN ON (Lokasi: SS-TGR)
const facRizki = makeEmp('012410', 'Muhamad Rizki Saputra', 'Quality Control', 'Section Head QC', 'Seksi');
const facHendri = makeEmp('011904', 'Hendri Kurniawan', 'Engineering', 'Section Head Process Eng.', 'Seksi');
const facWahyu = makeEmp('010822', 'Wahyu Setiawan', 'Spin-On Assembly', 'Section Head Produksi', 'Seksi');
const facAgung = makeEmp('011345', 'Agung Prasetyo', 'Maintenance', 'Section Head Maintenance', 'Seksi');
const facRina = makeEmp('013108', 'Rina Oktaviani', 'PPIC & Logistik', 'Section Head PPIC', 'Seksi');

function createCircle(config: {
  seq: number;
  circleId: string;
  pid: string;
  name: string;
  slug: string;
  departemen: string;
  classification: 'Technical' | 'Non-Technical';
  leader: Employee;
  facilitator: Employee;
  extraMembers: { nip: string; nama: string; jabatan: string }[];
  maxStep: number;
  multiVersionSteps?: number[];
  pptSteps?: number[];
  reviews: GasReviewRecord[];
  createdAt: string;
  updatedAt: string;
}): GasReviewerCircleItem {
  return {
    participation: {
      participationId: config.pid,
      conventionId: 'AICON-2027',
      circleId: config.circleId,
      circleNameSnapshot: config.name,
      divisi: 'Manufacturing',
      subDivisi: 'SSF SPIN ON',
      departemen: config.departemen,
      leaderEmployeeId: config.leader.employeeId,
      facilitatorEmployeeId: config.facilitator.employeeId,
      projectId: `PRJ-${config.circleId}`,
      classification: config.classification,
      status: config.maxStep >= 8 ? 'COMPLETED' : 'ACTIVE',
      registrationSequence: config.seq,
      createdAt: config.createdAt,
      createdBy: config.leader.namaLengkap,
      updatedAt: config.updatedAt,
      updatedBy: config.leader.namaLengkap
    },
    leaderEmployee: config.leader,
    facilitatorEmployee: config.facilitator,
    members: makeMembers(config.pid, config.leader, config.extraMembers),
    files: buildFiles(config.slug, config.pid, config.leader.namaLengkap, config.maxStep, {
      multiVersionSteps: config.multiVersionSteps,
      pptSteps: config.pptSteps
    }),
    reviews: config.reviews,
    lokasi: 'SS-TGR',
    picUnit: 'SSF SPIN ON'
  };
}

// 10 Circle Dummy SSF SPIN ON (PIC: Joko Supriyanto) — Alur sampai Fasilitator
// Distribusi Realistis:
// - 1 Selesai (100%, Lulus Review Fasilitator Step 8)
// - 5 On Track (50%–88%, kombinasi Siap Step Berikutnya & Menunggu Fasilitator)
// - 2 Perlu Perhatian (50%–63%, Revisi Aktif dari Fasilitator)
// - 2 Terlambat (0%, Terhambat di Peserta — belum unggah Step 1)

const leader1 = makeEmp('016201', 'Dewi Lestari', 'Quality Control', 'Leader Inspection Line', 'Sub Seksi');
const leader2 = makeEmp('016315', 'Adit Pratama', 'Engineering', 'Process Engineer', 'Sub Seksi');
const leader3 = makeEmp('016440', 'Nadia Putri', 'Spin-On Assembly', 'Leader Assembly Line 2', 'Sub Seksi');
const leader4 = makeEmp('016512', 'Ilham Satria', 'Maintenance', 'Leader Preventive Maint.', 'Sub Seksi');
const leader5 = makeEmp('016688', 'Bagas Nugroho', 'Stamping & Press', 'Leader Press Line B', 'Sub Seksi');
const leader6 = makeEmp('016734', 'Siti Rahma', 'Welding Line', 'Leader Seam Welding', 'Sub Seksi');
const leader7 = makeEmp('016820', 'Bima Ananta', 'Quality Control', 'QC Incoming Analyst', 'Sub Seksi');
const leader8 = makeEmp('016905', 'Rizky Maulana', 'Engineering', 'Tooling & Die Engineer', 'Sub Seksi');
const leader9 = makeEmp('017018', 'Fajar Hidayat', 'PPIC & Logistik', 'Staff Warehouse Control', 'Sub Seksi');
const leader10 = makeEmp('017142', 'Ayu Wulandari', 'HRGA & Safety', 'Safety Patrol Coordinator', 'Sub Seksi');

export const MOCK_SSF_SPIN_ON_CIRCLES: GasReviewerCircleItem[] = [
  // 1. SELESAI (8/8 = 100%) — Lulus Review Fasilitator Step 8
  createCircle({
    seq: 1,
    circleId: 'C001',
    pid: 'CP-SSF-001',
    name: 'QCC Prima',
    slug: 'QCC_Prima',
    departemen: 'Quality Control',
    classification: 'Technical',
    leader: leader1,
    facilitator: facRizki,
    extraMembers: [
      { nip: '018101', nama: 'Arif Budiman', jabatan: 'Operator QC Final' },
      { nip: '018102', nama: 'Larasati Ningrum', jabatan: 'Operator Lab Test' },
      { nip: '018103', nama: 'Deni Kurnia', jabatan: 'Operator Leak Test' },
      { nip: '018104', nama: 'Fitri Handayani', jabatan: 'Admin Data QC' }
    ],
    maxStep: 8,
    multiVersionSteps: [4, 7],
    pptSteps: [7, 8],
    createdAt: '2026-07-02T08:00:00+07:00',
    updatedAt: '2026-12-15T14:20:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-001-1',
        pid: 'CP-SSF-001',
        seq: 1,
        step: 7,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'PERLU_REVISI',
        actor: facRizki,
        comment: 'Tambahkan grafik perbandingan reject leak test sebelum & sesudah perbaikan beserta estimasi cost saving.',
        timestamp: '2026-12-05T11:20:00+07:00'
      }),
      makeReview({
        id: 'REV-001-2',
        pid: 'CP-SSF-001',
        seq: 2,
        step: 7,
        versionTag: 'V2',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facRizki,
        comment: 'Data evaluasi hasil sudah lengkap dan validasi penurunan defect 48% sangat meyakinkan.',
        timestamp: '2026-12-09T09:40:00+07:00'
      }),
      makeReview({
        id: 'REV-001-3',
        pid: 'CP-SSF-001',
        seq: 3,
        step: 8,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facRizki,
        comment: 'Standar kerja (IK-QC-042) sudah terbit dan disosialisasikan ke seluruh shift. Lulus seluruh 8-Step.',
        timestamp: '2026-12-14T17:15:00+07:00'
      })
    ]
  }),

  // 2. ON TRACK (7/8 = 88%) — Siap Step 8 (Lulus Review Fasilitator pada Step 7)
  createCircle({
    seq: 2,
    circleId: 'C002',
    pid: 'CP-SSF-002',
    name: 'QCC Sigma',
    slug: 'QCC_Sigma',
    departemen: 'Engineering',
    classification: 'Technical',
    leader: leader2,
    facilitator: facHendri,
    extraMembers: [
      { nip: '018201', nama: 'Yusuf Pratama', jabatan: 'Teknisi Jig & Fixture' },
      { nip: '018202', nama: 'Galih Ramadhan', jabatan: 'Teknisi Automasi' },
      { nip: '018203', nama: 'Novi Kartika', jabatan: 'Drafting Engineer' },
      { nip: '018204', nama: 'Reza Pahlevi', jabatan: 'Operator Trial Line' }
    ],
    maxStep: 7,
    multiVersionSteps: [5, 7],
    pptSteps: [7],
    createdAt: '2026-07-03T08:30:00+07:00',
    updatedAt: '2026-12-15T10:24:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-002-1',
        pid: 'CP-SSF-002',
        seq: 1,
        step: 6,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facHendri,
        comment: 'Implementasi modifikasi sensor seaming berjalan sesuai jadwal dan aman.',
        timestamp: '2026-11-26T15:10:00+07:00'
      }),
      makeReview({
        id: 'REV-002-2',
        pid: 'CP-SSF-002',
        seq: 2,
        step: 7,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'PERLU_REVISI',
        actor: facHendri,
        comment: 'Lengkapi perhitungan OEE sebelum dan sesudah modifikasi pada slide 5.',
        timestamp: '2026-12-06T13:15:00+07:00'
      }),
      makeReview({
        id: 'REV-002-3',
        pid: 'CP-SSF-002',
        seq: 3,
        step: 7,
        versionTag: 'V2',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facHendri,
        comment: 'Revisi V2 sudah sangat baik, OEE naik 11,4%. Silakan lanjut ke Step 8 (Standarisasi).',
        timestamp: '2026-12-15T10:24:00+07:00'
      })
    ]
  }),

  // 3. ON TRACK (6/8 = 75%) — Siap Step 7 (Lulus Review Fasilitator pada Step 6)
  createCircle({
    seq: 3,
    circleId: 'C003',
    pid: 'CP-SSF-003',
    name: 'QCC Cendekia',
    slug: 'QCC_Cendekia',
    departemen: 'Spin-On Assembly',
    classification: 'Technical',
    leader: leader3,
    facilitator: facWahyu,
    extraMembers: [
      { nip: '018301', nama: 'Hendra Wijaya', jabatan: 'Operator Crimping' },
      { nip: '018302', nama: 'Tika Amelia', jabatan: 'Operator Gasket' },
      { nip: '018303', nama: 'Bayu Saputra', jabatan: 'Operator Printing' },
      { nip: '018304', nama: 'Roni Hermawan', jabatan: 'Operator Packing' }
    ],
    maxStep: 6,
    multiVersionSteps: [4],
    pptSteps: [6],
    createdAt: '2026-07-04T09:00:00+07:00',
    updatedAt: '2026-12-12T16:15:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-003-1',
        pid: 'CP-SSF-003',
        seq: 1,
        step: 5,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facWahyu,
        comment: 'Rencana penanggulangan 5W2H sudah realistis dan PIC tiap aktivitas jelas.',
        timestamp: '2026-11-10T10:45:00+07:00'
      }),
      makeReview({
        id: 'REV-003-2',
        pid: 'CP-SSF-003',
        seq: 2,
        step: 6,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facWahyu,
        comment: 'Dokumentasi before-after di Line Assembly 2 rapi. Silakan lanjut penyusunan Step 7.',
        timestamp: '2026-12-12T16:15:00+07:00'
      })
    ]
  }),

  // 4. ON TRACK (6/8 = 75%) — Menunggu Review Fasilitator pada Step 6
  createCircle({
    seq: 4,
    circleId: 'C004',
    pid: 'CP-SSF-004',
    name: 'QCC Kaizen',
    slug: 'QCC_Kaizen',
    departemen: 'Maintenance',
    classification: 'Technical',
    leader: leader4,
    facilitator: facAgung,
    extraMembers: [
      { nip: '018401', nama: 'Samsul Arifin', jabatan: 'Teknisi Elektrikal' },
      { nip: '018402', nama: 'Eko Purnomo', jabatan: 'Teknisi Mekanikal' },
      { nip: '018403', nama: 'Dimas Prayoga', jabatan: 'Teknisi Pneumatik' },
      { nip: '018404', nama: 'Andi Firmansyah', jabatan: 'Staff Sparepart' }
    ],
    maxStep: 6,
    multiVersionSteps: [3],
    createdAt: '2026-07-05T08:45:00+07:00',
    updatedAt: '2026-12-13T11:30:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-004-1',
        pid: 'CP-SSF-004',
        seq: 1,
        step: 5,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facAgung,
        comment: 'Rencana pengurangan downtime mesin seamer sudah terukur. Lanjut implementasi Step 6.',
        timestamp: '2026-11-12T14:20:00+07:00'
      })
    ]
  }),

  // 5. ON TRACK (5/8 = 63%) — Menunggu Review Fasilitator pada Step 5
  createCircle({
    seq: 5,
    circleId: 'C005',
    pid: 'CP-SSF-005',
    name: 'QCC Vortex',
    slug: 'QCC_Vortex',
    departemen: 'Stamping & Press',
    classification: 'Technical',
    leader: leader5,
    facilitator: facWahyu,
    extraMembers: [
      { nip: '018501', nama: 'Rian Hidayat', jabatan: 'Operator Press 110T' },
      { nip: '018502', nama: 'Teguh Santoso', jabatan: 'Operator Die Change' },
      { nip: '018503', nama: 'Mulyadi', jabatan: 'Operator Material Feed' },
      { nip: '018504', nama: 'Yoga Pratama', jabatan: 'Operator Press 80T' }
    ],
    maxStep: 5,
    createdAt: '2026-07-06T09:10:00+07:00',
    updatedAt: '2026-12-10T15:05:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-005-1',
        pid: 'CP-SSF-005',
        seq: 1,
        step: 4,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facWahyu,
        comment: 'Analisa 5-Why penyebab scratch housing canister sudah tajam dan terverifikasi lapangan.',
        timestamp: '2026-10-18T11:00:00+07:00'
      })
    ]
  }),

  // 6. ON TRACK (4/8 = 50%) — Siap Step 5 (Lulus Review Fasilitator pada Step 4)
  createCircle({
    seq: 6,
    circleId: 'C006',
    pid: 'CP-SSF-006',
    name: 'QCC Catalyst',
    slug: 'QCC_Catalyst',
    departemen: 'Welding Line',
    classification: 'Technical',
    leader: leader6,
    facilitator: facAgung,
    extraMembers: [
      { nip: '018601', nama: 'Putra Mahendra', jabatan: 'Operator Spot Welding' },
      { nip: '018602', nama: 'Indra Lesmana', jabatan: 'Operator Seam Welding' },
      { nip: '018603', nama: 'Nurfadilah', jabatan: 'Operator Visual Check' },
      { nip: '018604', nama: 'Rendi Kurniawan', jabatan: 'Helper Line Welding' }
    ],
    maxStep: 4,
    createdAt: '2026-07-07T08:20:00+07:00',
    updatedAt: '2026-12-09T13:50:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-006-1',
        pid: 'CP-SSF-006',
        seq: 1,
        step: 4,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facAgung,
        comment: 'Diagram tulang ikan dan uji korelasi arus las sudah sesuai metodologi QCC. Lanjut ke Step 5.',
        timestamp: '2026-12-09T13:50:00+07:00'
      })
    ]
  }),

  // 7. PERLU PERHATIAN (5/8 = 63%) — Revisi Aktif dari Fasilitator pada Step 5
  createCircle({
    seq: 7,
    circleId: 'C007',
    pid: 'CP-SSF-007',
    name: 'QCC Andromeda',
    slug: 'QCC_Andromeda',
    departemen: 'Quality Control',
    classification: 'Technical',
    leader: leader7,
    facilitator: facRizki,
    extraMembers: [
      { nip: '018701', nama: 'Candra Wijaya', jabatan: 'Inspector Thread Gauge' },
      { nip: '018702', nama: 'Salsa Bila', jabatan: 'Inspector Dimensi' },
      { nip: '018703', nama: 'Taufik Rahman', jabatan: 'Operator Sampling' },
      { nip: '018704', nama: 'Vina Marlina', jabatan: 'Operator QC Line' },
      { nip: '018705', nama: 'Dika Prasetya', jabatan: 'Admin Kalibrasi' }
    ],
    maxStep: 5,
    multiVersionSteps: [4],
    createdAt: '2026-07-08T08:50:00+07:00',
    updatedAt: '2026-12-14T16:40:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-007-1',
        pid: 'CP-SSF-007',
        seq: 1,
        step: 4,
        versionTag: 'V2',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'LULUS_REVIEW',
        actor: facRizki,
        comment: 'Validasi akar penyebab thread NG sudah akurat.',
        timestamp: '2026-10-20T14:00:00+07:00'
      }),
      makeReview({
        id: 'REV-007-2',
        pid: 'CP-SSF-007',
        seq: 2,
        step: 5,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'PERLU_REVISI',
        actor: facRizki,
        comment: 'Mohon lengkapi estimasi biaya poka-yoke dan target tanggal selesai pada tabel rencana penanggulangan Step 5.',
        timestamp: '2026-12-14T16:40:00+07:00'
      })
    ]
  }),

  // 8. PERLU PERHATIAN (4/8 = 50%) — Revisi Aktif dari Fasilitator pada Step 4
  createCircle({
    seq: 8,
    circleId: 'C008',
    pid: 'CP-SSF-008',
    name: 'QCC Horizon',
    slug: 'QCC_Horizon',
    departemen: 'Engineering',
    classification: 'Non-Technical',
    leader: leader8,
    facilitator: facHendri,
    extraMembers: [
      { nip: '018801', nama: 'Miftahul Huda', jabatan: 'Staff Document Control' },
      { nip: '018802', nama: 'Kurnia Sari', jabatan: 'Admin Engineering' },
      { nip: '018803', nama: 'Raka Aditya', jabatan: 'Junior CAD Designer' },
      { nip: '018804', nama: 'Dian Permata', jabatan: 'Staff BOM Control' }
    ],
    maxStep: 4,
    createdAt: '2026-07-09T10:15:00+07:00',
    updatedAt: '2026-12-11T09:12:00+07:00',
    reviews: [
      makeReview({
        id: 'REV-008-1',
        pid: 'CP-SSF-008',
        seq: 1,
        step: 4,
        versionTag: 'V1',
        recordType: 'FACILITATOR_REVIEW',
        decision: 'PERLU_REVISI',
        actor: facHendri,
        comment: 'Penyebab dominan keterlambatan rilis drawing belum didukung bukti data lead-time 3 bulan terakhir. Mohon diperbaiki.',
        timestamp: '2026-12-11T09:12:00+07:00'
      })
    ]
  }),

  // 9. TERLAMBAT (0/8 = 0%) — Terhambat di Peserta (Belum unggah Step 1)
  createCircle({
    seq: 9,
    circleId: 'C009',
    pid: 'CP-SSF-009',
    name: 'QCC Solid',
    slug: 'QCC_Solid',
    departemen: 'PPIC & Logistik',
    classification: 'Non-Technical',
    leader: leader9,
    facilitator: facRina,
    extraMembers: [
      { nip: '018901', nama: 'Wawan Setiadi', jabatan: 'Operator Forklift' },
      { nip: '018902', nama: 'Rudi Hartono', jabatan: 'Admin Delivery' },
      { nip: '018903', nama: 'Mei Ling', jabatan: 'Staff Inventory' },
      { nip: '018904', nama: 'Agus Salim', jabatan: 'Checker Material' }
    ],
    maxStep: 0,
    createdAt: '2026-07-12T08:00:00+07:00',
    updatedAt: '2026-07-12T08:00:00+07:00',
    reviews: []
  }),

  // 10. TERLAMBAT (0/8 = 0%) — Terhambat di Peserta (Belum unggah Step 1)
  createCircle({
    seq: 10,
    circleId: 'C010',
    pid: 'CP-SSF-010',
    name: 'QCC Momentum',
    slug: 'QCC_Momentum',
    departemen: 'HRGA & Safety',
    classification: 'Non-Technical',
    leader: leader10,
    facilitator: facRina,
    extraMembers: [
      { nip: '019001', nama: 'Irfan Hakim', jabatan: 'Staff HSE' },
      { nip: '019002', nama: 'Siska Oktavia', jabatan: 'Staff General Affairs' },
      { nip: '019003', nama: 'Budi Santoso', jabatan: 'Koordinator 5R' }
    ],
    maxStep: 0,
    createdAt: '2026-07-14T09:30:00+07:00',
    updatedAt: '2026-07-14T09:30:00+07:00',
    reviews: []
  })
];

// ============================================================================
// Committee HC (Pusat) Mock Account & Multi-Unit Simulation Dataset
// ============================================================================

export const MOCK_COMMITTEE_HC_USER: CircleUser = {
  userId: 'USR-COM-HC-PUSAT',
  username: 'com_hc',
  role: 'COMMITTEE',
  circleId: 'ALL',
  participationId: 'PIC-HC-PUSAT',
  leaderEmployeeId: 'EMP-COM-HC',
  email: 'committee.hc@adr-group.com',
  circleName: 'Komite HC Pusat',
  picUnit: 'ALL',
  lokasi: ''
};

function daysAgoIso(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

function createCrossUnitCircle(config: {
  seq: number;
  circleId: string;
  pid: string;
  name: string;
  slug: string;
  theme: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  lokasi: string;
  picUnit: string;
  classification: 'Technical' | 'Non-Technical';
  leaderNip: string;
  leaderName: string;
  facNip: string;
  facName: string;
  maxStep: number;
  createdAt: string;
  updatedAt: string;
  reviews?: GasReviewRecord[];
}): GasReviewerCircleItem {
  const leader: Employee = {
    employeeId: `EMP-${config.leaderNip}`,
    nip: config.leaderNip,
    namaLengkap: config.leaderName,
    namaPanggilan: config.leaderName.split(' ')[0],
    divisi: config.divisi,
    subDivisi: config.subDivisi,
    departemen: config.departemen,
    jabatan: 'Circle Leader',
    levelJabatan: 'Sub Seksi',
    lokasi: config.lokasi,
    picUnit: config.picUnit
  };
  const facilitator: Employee = {
    employeeId: `EMP-${config.facNip}`,
    nip: config.facNip,
    namaLengkap: config.facName,
    namaPanggilan: config.facName.split(' ')[0],
    divisi: config.divisi,
    subDivisi: config.subDivisi,
    departemen: config.departemen,
    jabatan: 'Section Head',
    levelJabatan: 'Seksi',
    lokasi: config.lokasi,
    picUnit: config.picUnit
  };

  return {
    participation: {
      participationId: config.pid,
      conventionId: 'AICON-2027',
      circleId: config.circleId,
      circleNameSnapshot: config.name,
      divisi: config.divisi,
      subDivisi: config.subDivisi,
      departemen: config.departemen,
      leaderEmployeeId: leader.employeeId,
      facilitatorEmployeeId: facilitator.employeeId,
      projectId: `PRJ-${config.circleId}`,
      classification: config.classification,
      status: config.maxStep >= 8 ? 'COMPLETED' : 'ACTIVE',
      registrationSequence: config.seq,
      createdAt: config.createdAt,
      createdBy: leader.namaLengkap,
      updatedAt: config.updatedAt,
      updatedBy: leader.namaLengkap
    },
    leaderEmployee: leader,
    facilitatorEmployee: facilitator,
    members: [
      {
        member: {
          participationId: config.pid,
          employeeId: leader.employeeId,
          memberRole: 'LEADER',
          addedAt: config.createdAt,
          addedBy: leader.namaLengkap
        },
        employee: leader
      }
    ],
    files: buildFiles(config.slug, config.pid, leader.namaLengkap, config.maxStep),
    reviews: config.reviews || [],
    lokasi: config.lokasi,
    picUnit: config.picUnit,
    theme: config.theme
  };
}

const HC_EXTRA_CROSS_UNIT_CIRCLES: GasReviewerCircleItem[] = [
  // SSF ELEMENT — Selesai (8/8)
  createCrossUnitCircle({
    seq: 11,
    circleId: 'C011',
    pid: 'CP-ELM-001',
    name: 'QCC Pleat Master',
    slug: 'QCC_Pleat_Master',
    theme: 'Menurunkan Scrap Media Filter Pleating Line 3 sebesar 35%',
    divisi: 'Manufacturing',
    subDivisi: 'SSF ELEMENT',
    departemen: 'Pleating & Curing',
    lokasi: 'SS-E/T',
    picUnit: 'SSF ELEMENT',
    classification: 'Technical',
    leaderNip: '021101',
    leaderName: 'Dian Kusuma',
    facNip: '020101',
    facName: 'Hendra Gunawan',
    maxStep: 8,
    createdAt: '2026-08-05T08:30:00+07:00',
    updatedAt: '2026-12-10T15:00:00+07:00',
    reviews: [
      {
        recordId: 'REV-ELM-001',
        recordType: 'FACILITATOR_REVIEW',
        sequence: 1,
        participationId: 'CP-ELM-001',
        versionId: 'Step 8 (V1) - Standarisasi dan Rencana Berikutnya',
        decision: 'LULUS_REVIEW',
        actorId: 'EMP-020101',
        actorName: 'Hendra Gunawan',
        actorRole: 'FACILITATOR',
        comment: 'Standarisasi kerja sudah dijalankan konsisten di seluruh shift.',
        timestamp: '2026-12-10T16:10:00+07:00'
      }
    ]
  }),
  // SSF ELEMENT — On Track (Step 3)
  createCrossUnitCircle({
    seq: 12,
    circleId: 'C012',
    pid: 'CP-ELM-002',
    name: 'QCC Eco Resin',
    slug: 'QCC_Eco_Resin',
    theme: 'Efisiensi Pemakaian Lem Plastisol pada End-Cap Assembly',
    divisi: 'Manufacturing',
    subDivisi: 'SSF ELEMENT',
    departemen: 'Element Assembly',
    lokasi: 'SS-E/T',
    picUnit: 'SSF ELEMENT',
    classification: 'Technical',
    leaderNip: '021102',
    leaderName: 'Rama Wijaya',
    facNip: '020101',
    facName: 'Hendra Gunawan',
    maxStep: 3,
    createdAt: '2026-09-10T09:00:00+07:00',
    updatedAt: '2026-11-18T11:20:00+07:00'
  }),
  // SSF ELEMENT — Perlu Perhatian (Usia ~24 hari, 0/8 — mendekati tenggat 30 hari, >= 21 hari)
  createCrossUnitCircle({
    seq: 13,
    circleId: 'C013',
    pid: 'CP-ELM-003',
    name: 'QCC Zero Jam',
    slug: 'QCC_Zero_Jam',
    theme: 'Mengurangi Downtime Mesin Slitting Media Filter',
    divisi: 'Manufacturing',
    subDivisi: 'SSF ELEMENT',
    departemen: 'Maintenance Element',
    lokasi: 'SS-E/T',
    picUnit: 'SSF ELEMENT',
    classification: 'Technical',
    leaderNip: '021103',
    leaderName: 'Teguh Santoso',
    facNip: '020101',
    facName: 'Hendra Gunawan',
    maxStep: 0,
    createdAt: daysAgoIso(24),
    updatedAt: daysAgoIso(24)
  }),
  // SSF P5 — On Track (Step 2)
  createCrossUnitCircle({
    seq: 14,
    circleId: 'C014',
    pid: 'CP-P5-001',
    name: 'QCC Precision P5',
    slug: 'QCC_Precision_P5',
    theme: 'Optimasi Cycle Time Welding Housing Filter P5',
    divisi: 'Manufacturing',
    subDivisi: 'SSF P5',
    departemen: 'Production P5',
    lokasi: 'SS-P5',
    picUnit: 'SSF P5',
    classification: 'Technical',
    leaderNip: '022101',
    leaderName: 'Bayu Pratama',
    facNip: '020201',
    facName: 'Suryo Wibowo',
    maxStep: 2,
    createdAt: '2026-10-04T08:15:00+07:00',
    updatedAt: '2026-11-28T14:00:00+07:00'
  }),
  // SSF P5 — On Track (Baru daftar 10 hari lalu, 0/8 — di bawah batas 21 hari)
  createCrossUnitCircle({
    seq: 15,
    circleId: 'C015',
    pid: 'CP-P5-002',
    name: 'QCC Spark P5',
    slug: 'QCC_Spark_P5',
    theme: 'Digitalisasi Checksheet Patroli Kualitas Incoming P5',
    divisi: 'Manufacturing',
    subDivisi: 'SSF P5',
    departemen: 'QC P5',
    lokasi: 'SS-P5',
    picUnit: 'SSF P5',
    classification: 'Non-Technical',
    leaderNip: '022102',
    leaderName: 'Nisa Aulia',
    facNip: '020201',
    facName: 'Suryo Wibowo',
    maxStep: 0,
    createdAt: daysAgoIso(10),
    updatedAt: daysAgoIso(10)
  }),
  // SSF P5 — Terlambat (Usia 38 hari, 0/8 — melewati batas 30 hari)
  createCrossUnitCircle({
    seq: 16,
    circleId: 'C016',
    pid: 'CP-P5-003',
    name: 'QCC Rapid Pack',
    slug: 'QCC_Rapid_Pack',
    theme: 'Mempercepat Lead Time Packing Ekspor Plant 5',
    divisi: 'Manufacturing',
    subDivisi: 'SSF P5',
    departemen: 'Logistik P5',
    lokasi: 'SS-P5',
    picUnit: 'SSF P5',
    classification: 'Non-Technical',
    leaderNip: '022103',
    leaderName: 'Galih Permana',
    facNip: '020201',
    facName: 'Suryo Wibowo',
    maxStep: 0,
    createdAt: daysAgoIso(38),
    updatedAt: daysAgoIso(38)
  }),
  // Corporate Engineering — On Track (Step 1)
  createCrossUnitCircle({
    seq: 17,
    circleId: 'C017',
    pid: 'CP-ENG-001',
    name: 'QCC Smart Mold',
    slug: 'QCC_Smart_Mold',
    theme: 'Standardisasi Desain Die Casting untuk Pengurangan Trial Error',
    divisi: 'Engineering & R&D',
    subDivisi: 'CORPORATE ENGINEERING',
    departemen: 'Mold & Die Design',
    lokasi: 'HO-TGR',
    picUnit: 'CORPORATE ENGINEERING',
    classification: 'Technical',
    leaderNip: '023101',
    leaderName: 'Kevin Hartanto',
    facNip: '020301',
    facName: 'Bambang Sudrajat',
    maxStep: 1,
    createdAt: '2026-11-03T10:00:00+07:00',
    updatedAt: '2026-12-02T11:30:00+07:00'
  }),
  // Corporate Engineering — Perlu Perhatian (Revisi Aktif di Step 5)
  createCrossUnitCircle({
    seq: 18,
    circleId: 'C018',
    pid: 'CP-ENG-002',
    name: 'QCC Energy Pulse',
    slug: 'QCC_Energy_Pulse',
    theme: 'Penghematan Konsumsi Listrik Kompresor Sentral sebesar 18%',
    divisi: 'Engineering & R&D',
    subDivisi: 'CORPORATE ENGINEERING',
    departemen: 'Utility & Energy',
    lokasi: 'HO-TGR',
    picUnit: 'CORPORATE ENGINEERING',
    classification: 'Technical',
    leaderNip: '023102',
    leaderName: 'Yoga Pradana',
    facNip: '020301',
    facName: 'Bambang Sudrajat',
    maxStep: 5,
    createdAt: '2026-08-20T09:00:00+07:00',
    updatedAt: '2026-12-12T10:15:00+07:00',
    reviews: [
      {
        recordId: 'REV-ENG-002',
        recordType: 'FACILITATOR_REVIEW',
        sequence: 1,
        participationId: 'CP-ENG-002',
        versionId: 'Step 5 (V1) - Rencana Penanggulangan',
        decision: 'PERLU_REVISI',
        actorId: 'EMP-020301',
        actorName: 'Bambang Sudrajat',
        actorRole: 'FACILITATOR',
        comment: 'Mohon lengkapi perhitungan ROI pembelian inverter dan jadwal shutdown instalasi.',
        timestamp: '2026-12-12T13:45:00+07:00'
      }
    ]
  })
];

export const MOCK_HC_ALL_CIRCLES: GasReviewerCircleItem[] = [
  ...MOCK_SSF_SPIN_ON_CIRCLES,
  ...HC_EXTRA_CROSS_UNIT_CIRCLES
];


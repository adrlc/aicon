// src/data/mockCommitteeSsfCircles.ts
// Dataset simulasi lengkap untuk 12 Unit Usaha Komite QCC AICON 2027 (15 Circle per Unit = 180 Circle)
// + 1 akun Super Komite (Semua Unit).
// Alur review sesuai ketentuan terbaru: hanya sampai Fasilitator (tanpa Dept Head).
// Catatan: Nama PIC selain Joko Supriyanto (SSF SPIN ON) dapat diganti kapan saja pada daftar COMMITTEE_UNIT_SPECS di bawah.

import type { CircleMember, CircleUser, Employee } from '../types/circle';
import type {
  GasEvidenceFile,
  GasReviewRecord,
  GasReviewerCircleItem
} from '../services/gasApi';

export interface CommitteeUnitSpec {
  unitCode: string;
  picUnit: string;
  lokasi: string;
  subDivisi: string;
  divisi: string;
  username: string;
  picName: string;
  picEmail: string;
  departments: string[];
  /** Jumlah Circle per status dari total 15 Circle: [selesai, onTrack, perluPerhatian, terlambat] */
  statusSplit: [number, number, number, number];
}

export const COMMITTEE_UNIT_SPECS: CommitteeUnitSpec[] = [
  {
    unitCode: 'SSE',
    picUnit: 'SSF ELEMENT',
    lokasi: 'SS-E/T',
    subDivisi: 'SSF ELEMENT',
    divisi: 'Manufacturing',
    username: 'com_ssf_element',
    picName: 'Budi Santoso',
    picEmail: 'budi.santoso@adr-group.com',
    departments: ['Pleating Line', 'Curing & Oven', 'Quality Control', 'Engineering', 'Maintenance'],
    statusSplit: [2, 8, 3, 2]
  },
  {
    unitCode: 'SSP',
    picUnit: 'SSF P5',
    lokasi: 'SS-P5',
    subDivisi: 'SSF P5',
    divisi: 'Manufacturing',
    username: 'com_ssf_p5',
    picName: 'Andi Wijaya',
    picEmail: 'andi.wijaya@adr-group.com',
    departments: ['Plant 5 Assembly', 'Injection Molding', 'Quality Control', 'PPIC & Logistik', 'Maintenance'],
    statusSplit: [1, 9, 3, 2]
  },
  {
    unitCode: 'SSF',
    picUnit: 'SSF SPIN ON',
    lokasi: 'SS-TGR',
    subDivisi: 'SSF SPIN ON',
    divisi: 'Manufacturing',
    username: 'com_ssf_spin_on',
    picName: 'Joko Supriyanto',
    picEmail: 'joko.supriyanto@adr-group.com',
    departments: ['Quality Control', 'Engineering', 'Spin-On Assembly', 'Maintenance', 'Stamping & Press', 'Welding Line', 'PPIC & Logistik', 'HRGA & Safety'],
    statusSplit: [2, 8, 3, 2]
  },
  {
    unitCode: 'SSO',
    picUnit: 'SSO',
    lokasi: 'SS-TGR-NF',
    subDivisi: 'SSO',
    divisi: 'Manufacturing',
    username: 'com_sso',
    picName: 'Dedi Kurniawan',
    picEmail: 'dedi.kurniawan@adr-group.com',
    departments: ['Non-Filter Production', 'Metal Forming', 'Quality Assurance', 'Engineering', 'Warehouse'],
    statusSplit: [1, 7, 4, 3]
  },
  {
    unitCode: 'DB',
    picUnit: 'DB',
    lokasi: 'DJB-TGR',
    subDivisi: 'DB',
    divisi: 'Manufacturing',
    username: 'com_db',
    picName: 'Hendra Gunawan',
    picEmail: 'hendra.gunawan@adr-group.com',
    departments: ['Radiator Assembly', 'Brazing & Furnace', 'Quality Control', 'Maintenance', 'PPIC'],
    statusSplit: [2, 7, 3, 3]
  },
  {
    unitCode: 'HPK',
    picUnit: 'HPK / HPSC',
    lokasi: 'HYP-KAROSERI',
    subDivisi: 'HPK / HPSC',
    divisi: 'Manufacturing',
    username: 'com_hpk_hpsc',
    picName: 'Slamet Riyadi',
    picEmail: 'slamet.riyadi@adr-group.com',
    departments: ['Karoseri Fabrication', 'Painting & Finishing', 'Hydraulic Assembly', 'Quality Control', 'Engineering'],
    statusSplit: [3, 8, 2, 2]
  },
  {
    unitCode: 'HPM',
    picUnit: 'HPME',
    lokasi: 'HYP-ME',
    subDivisi: 'HPME',
    divisi: 'Manufacturing',
    username: 'com_hpme',
    picName: 'Rudi Hartono',
    picEmail: 'rudi.hartono@adr-group.com',
    departments: ['Machining CNC', 'Tooling & Dies', 'Heat Treatment', 'Quality Control', 'Maintenance'],
    statusSplit: [1, 8, 4, 2]
  },
  {
    unitCode: 'RUP',
    picUnit: 'RUP',
    lokasi: 'RUP-TGR',
    subDivisi: 'RUP',
    divisi: 'Manufacturing',
    username: 'com_rup',
    picName: 'Eko Prasetyo',
    picEmail: 'eko.prasetyo@adr-group.com',
    departments: ['Rubber Mixing', 'Compression Molding', 'Lab & QC Rubber', 'Engineering', 'PPIC'],
    statusSplit: [2, 6, 4, 3]
  },
  {
    unitCode: 'HEP',
    picUnit: 'SS HEP',
    lokasi: 'KAPUK',
    subDivisi: 'SS HEP',
    divisi: 'Manufacturing',
    username: 'com_ss_hep',
    picName: 'Tri Wahyudi',
    picEmail: 'tri.wahyudi@adr-group.com',
    departments: ['Heavy Equipment Filter', 'Seaming & Crimping', 'Quality Control', 'Warehouse Kapuk', 'Maintenance'],
    statusSplit: [1, 9, 2, 3]
  },
  {
    unitCode: 'PHI',
    picUnit: 'PHI',
    lokasi: 'PHI-TGR',
    subDivisi: 'PHI',
    divisi: 'Manufacturing',
    username: 'com_phi',
    picName: 'Agus Setiawan',
    picEmail: 'agus.setiawan@adr-group.com',
    departments: ['Plastics Injection', 'Blow Molding', 'Quality Assurance', 'Mold Maintenance', 'PPIC'],
    statusSplit: [2, 8, 3, 2]
  },
  {
    unitCode: 'PTC',
    picUnit: 'PTC',
    lokasi: 'PTC-TANGERANG',
    subDivisi: 'PTC',
    divisi: 'Manufacturing',
    username: 'com_ptc',
    picName: 'Wahyudi Rahman',
    picEmail: 'wahyudi.rahman@adr-group.com',
    departments: ['Tube Mill', 'Cutting & Bending', 'Quality Control', 'Engineering', 'Logistik'],
    statusSplit: [1, 8, 3, 3]
  },
  {
    unitCode: 'MD',
    picUnit: 'MD',
    lokasi: 'MD-TGR',
    subDivisi: 'MD',
    divisi: 'Manufacturing',
    username: 'com_md',
    picName: 'Fajar Nugroho',
    picEmail: 'fajar.nugroho@adr-group.com',
    departments: ['Mold Design', 'EDM & Wirecut', 'Fitting & Trial', 'Quality Control', 'Admin & PPIC'],
    statusSplit: [2, 7, 4, 2]
  }
];

export const MOCK_COMMITTEE_SUPER_USER: CircleUser = {
  userId: 'USR-COM-ALL',
  username: 'committee_qcc',
  role: 'COMMITTEE',
  circleId: 'ALL',
  participationId: 'PIC-ALL-UNITS',
  leaderEmployeeId: 'EMP-COM-ALL',
  email: 'committee.aicon@adr-group.com',
  circleName: 'Komite QCC (Semua Unit)',
  picUnit: 'ALL',
  lokasi: ''
};

export const MOCK_COMMITTEE_PIC_ACCOUNTS: CircleUser[] = COMMITTEE_UNIT_SPECS.map((spec, idx) => ({
  userId: spec.picUnit === 'SSF SPIN ON' ? 'USR-COM-SSF-SPINON' : `USR-COM-${spec.unitCode}`,
  username: spec.username,
  role: 'COMMITTEE',
  circleId: spec.picUnit,
  participationId: `PIC-${spec.unitCode}`,
  leaderEmployeeId: `EMP-COM-${String(idx + 1).padStart(3, '0')}`,
  email: spec.picEmail,
  circleName: spec.picName,
  picUnit: spec.picUnit,
  lokasi: spec.lokasi
}));

export const MOCK_COMMITTEE_JOKO_USER: CircleUser =
  MOCK_COMMITTEE_PIC_ACCOUNTS.find(u => u.picUnit === 'SSF SPIN ON') || MOCK_COMMITTEE_PIC_ACCOUNTS[0];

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

const CIRCLE_NAME_POOL = [
  'Prima',
  'Sigma',
  'Cendekia',
  'Kaizen',
  'Vortex',
  'Catalyst',
  'Andromeda',
  'Horizon',
  'Solid',
  'Momentum',
  'Sinergi',
  'Optima',
  'Dinamis',
  'Karya',
  'Inovatif'
];

const LEADER_NAME_POOL = [
  'Dewi Lestari',
  'Adit Pratama',
  'Nadia Putri',
  'Ilham Satria',
  'Bagas Nugroho',
  'Siti Rahma',
  'Bima Ananta',
  'Rizky Maulana',
  'Fajar Hidayat',
  'Ayu Wulandari',
  'Galih Ramadhan',
  'Larasati Ningrum',
  'Yusuf Pratama',
  'Putra Mahendra',
  'Salsa Bila'
];

const FACILITATOR_NAME_POOL = [
  'Muhamad Rizki Saputra',
  'Hendri Kurniawan',
  'Wahyu Setiawan',
  'Agung Prasetyo',
  'Rina Oktaviani'
];

const MEMBER_NAME_POOL = [
  'Arif Budiman',
  'Deni Kurnia',
  'Fitri Handayani',
  'Novi Kartika',
  'Reza Pahlevi',
  'Hendra Wijaya',
  'Tika Amelia',
  'Bayu Saputra',
  'Roni Hermawan',
  'Samsul Arifin',
  'Eko Purnomo',
  'Dimas Prayoga',
  'Andi Firmansyah',
  'Rian Hidayat',
  'Teguh Santoso',
  'Yoga Pratama',
  'Indra Lesmana',
  'Nurfadilah',
  'Candra Wijaya',
  'Taufik Rahman'
];

const REVISION_COMMENTS = [
  'Mohon lengkapi estimasi biaya poka-yoke dan target tanggal selesai pada tabel rencana penanggulangan.',
  'Penyebab dominan belum didukung bukti data lead-time 3 bulan terakhir. Mohon diperbaiki dan unggah V2.',
  'Tambahkan grafik perbandingan defect sebelum & sesudah perbaikan beserta validasi pengukuran lapangan.',
  'Diagram fishbone perlu diperdalam sampai akar penyebab teknis (5-Why) yang terverifikasi.'
];

const APPROVED_COMMENTS = [
  'Dokumen lengkap, analisa data kuat dan sesuai metodologi QCC 8-Step. Lulus review Fasilitator.',
  'Implementasi before-after terdokumentasi rapi dan target perbaikan tercapai sesuai rencana.',
  'Standar kerja (IK) sudah terbit dan disosialisasikan ke seluruh shift. Lulus seluruh 8-Step.'
];

function makeEmp(
  nip: string,
  namaLengkap: string,
  spec: CommitteeUnitSpec,
  departemen: string,
  jabatan: string,
  levelJabatan: Employee['levelJabatan']
): Employee {
  return {
    employeeId: `EMP-${nip}`,
    nip,
    namaLengkap,
    namaPanggilan: namaLengkap.split(' ')[0],
    divisi: spec.divisi,
    subDivisi: spec.subDivisi,
    departemen,
    jabatan,
    levelJabatan,
    lokasi: spec.lokasi,
    picUnit: spec.picUnit
  };
}

function buildFilesForCircle(
  circleSlug: string,
  pid: string,
  leaderName: string,
  maxStep: number,
  multiVersionSteps: number[],
  pptSteps: number[]
): GasEvidenceFile[] {
  const files: GasEvidenceFile[] = [];
  const multiSet = new Set(multiVersionSteps);
  const pptSet = new Set(pptSteps);

  for (let s = 1; s <= maxStep; s += 1) {
    const isPpt = pptSet.has(s);
    const ext = isPpt ? 'pptx' : 'pdf';
    const mimeType = isPpt
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/pdf';
    const baseDate = STEP_DATES[s] || '2026-12-01T10:00:00+07:00';

    if (multiSet.has(s)) {
      const v1Time = new Date(new Date(baseDate).getTime() - 4 * 24 * 60 * 60 * 1000).toISOString();
      files.push({
        evidenceId: `EV-${pid}-S${s}-V1`,
        fileId: '',
        fileName: `${circleSlug}_${STEP_FILE_SLUGS[s]}_V1.${ext}`,
        mimeType,
        sizeBytes: 1210000 + s * 112000,
        viewUrl: '',
        uploadedAt: v1Time,
        uploadedBy: leaderName,
        step: s,
        label: `Risalah Step ${s}`
      });
    }

    files.push({
      evidenceId: `EV-${pid}-S${s}-V${multiSet.has(s) ? '2' : '1'}`,
      fileId: '',
      fileName: `${circleSlug}_${STEP_FILE_SLUGS[s]}${multiSet.has(s) ? '_V2' : ''}.${ext}`,
      mimeType,
      sizeBytes: 1450000 + s * 128000,
      viewUrl: '',
      uploadedAt: baseDate,
      uploadedBy: leaderName,
      step: s,
      label: `Risalah Step ${s}`
    });
  }

  return files;
}

function makeFacReview(params: {
  id: string;
  pid: string;
  seq: number;
  step: number;
  versionTag: string;
  decision: 'LULUS_REVIEW' | 'PERLU_REVISI';
  actor: Employee;
  comment: string;
  timestamp: string;
}): GasReviewRecord {
  return {
    recordId: params.id,
    recordType: 'FACILITATOR_REVIEW',
    sequence: params.seq,
    participationId: params.pid,
    versionId: `Step ${params.step} (${params.versionTag}) - ${STEP_TITLES_SHORT[params.step]}`,
    decision: params.decision,
    actorId: params.actor.employeeId,
    actorName: params.actor.namaLengkap,
    actorRole: 'FACILITATOR',
    comment: params.comment,
    timestamp: params.timestamp
  };
}

function generateCirclesForUnit(spec: CommitteeUnitSpec, unitIdx: number): GasReviewerCircleItem[] {
  const [nSelesai, nOnTrack, nRevisi, nTerlambat] = spec.statusSplit;
  const totalInUnit = nSelesai + nOnTrack + nRevisi + nTerlambat; // 15
  const result: GasReviewerCircleItem[] = [];

  for (let i = 0; i < totalInUnit; i += 1) {
    const globalNum = unitIdx * 15 + i + 1;
    const circleId = `C${String(globalNum).padStart(3, '0')}`;
    const pid = `CP-${spec.unitCode}-${String(i + 1).padStart(3, '0')}`;
    const baseName = CIRCLE_NAME_POOL[i % CIRCLE_NAME_POOL.length];
    const circleName =
      spec.picUnit === 'SSF SPIN ON' ? `QCC ${baseName}` : `QCC ${baseName} ${spec.unitCode}`;
    const slug = circleName.replace(/[^a-zA-Z0-9]+/g, '_');
    const dept = spec.departments[i % spec.departments.length];
    const classification: 'Technical' | 'Non-Technical' = i % 4 === 3 ? 'Non-Technical' : 'Technical';

    const leaderNip = String(20000 + globalNum * 10).padStart(6, '0');
    const facNip = String(11000 + unitIdx * 20 + (i % 5)).padStart(6, '0');
    const leaderName = LEADER_NAME_POOL[(i + unitIdx * 3) % LEADER_NAME_POOL.length];
    const facName = FACILITATOR_NAME_POOL[(i + unitIdx) % FACILITATOR_NAME_POOL.length];

    const leader = makeEmp(leaderNip, leaderName, spec, dept, `Leader ${dept}`, 'Sub Seksi');
    const facilitator = makeEmp(facNip, facName, spec, dept, `Section Head ${dept}`, 'Seksi');

    // 4-5 total members (Leader + 3-4 Operators)
    const extraCount = 3 + (i % 2);
    const members: { member: CircleMember; employee: Employee }[] = [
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
    for (let m = 0; m < extraCount; m += 1) {
      const mNip = String(30000 + globalNum * 10 + m).padStart(6, '0');
      const mName = MEMBER_NAME_POOL[(globalNum * 3 + m) % MEMBER_NAME_POOL.length];
      const mEmp = makeEmp(mNip, mName, spec, dept, `Operator ${dept}`, 'Operator');
      members.push({
        member: {
          participationId: pid,
          employeeId: mEmp.employeeId,
          memberRole: 'MEMBER',
          addedAt: `2026-07-0${m + 3}T08:30:00+07:00`,
          addedBy: leader.namaLengkap
        },
        employee: mEmp
      });
    }

    let maxStep = 0;
    let multiVersionSteps: number[] = [];
    let pptSteps: number[] = [];
    const reviews: GasReviewRecord[] = [];
    let updatedAt = '2026-12-15T14:20:00+07:00';

    if (i < nSelesai) {
      // SELESAI (8/8)
      maxStep = 8;
      multiVersionSteps = [4, 7];
      pptSteps = [7, 8];
      reviews.push(
        makeFacReview({
          id: `REV-${pid}-1`,
          pid,
          seq: 1,
          step: 7,
          versionTag: 'V1',
          decision: 'PERLU_REVISI',
          actor: facilitator,
          comment: REVISION_COMMENTS[2],
          timestamp: '2026-12-05T11:20:00+07:00'
        }),
        makeFacReview({
          id: `REV-${pid}-2`,
          pid,
          seq: 2,
          step: 7,
          versionTag: 'V2',
          decision: 'LULUS_REVIEW',
          actor: facilitator,
          comment: APPROVED_COMMENTS[1],
          timestamp: '2026-12-09T09:40:00+07:00'
        }),
        makeFacReview({
          id: `REV-${pid}-3`,
          pid,
          seq: 3,
          step: 8,
          versionTag: 'V1',
          decision: 'LULUS_REVIEW',
          actor: facilitator,
          comment: APPROVED_COMMENTS[2],
          timestamp: '2026-12-15T14:20:00+07:00'
        })
      );
    } else if (i < nSelesai + nOnTrack) {
      // ON TRACK (Step 3..7, no active revision)
      const onTrackSteps = [7, 6, 6, 5, 5, 4, 4, 3, 6];
      maxStep = onTrackSteps[(i - nSelesai) % onTrackSteps.length];
      multiVersionSteps = maxStep >= 5 ? [maxStep - 1] : [];
      pptSteps = maxStep >= 6 ? [maxStep] : [];
      if (maxStep > 1) {
        reviews.push(
          makeFacReview({
            id: `REV-${pid}-1`,
            pid,
            seq: 1,
            step: maxStep - 1,
            versionTag: multiVersionSteps.includes(maxStep - 1) ? 'V2' : 'V1',
            decision: 'LULUS_REVIEW',
            actor: facilitator,
            comment: APPROVED_COMMENTS[i % 2],
            timestamp: '2026-12-10T10:15:00+07:00'
          })
        );
      }
      updatedAt = '2026-12-14T11:30:00+07:00';
    } else if (i < nSelesai + nOnTrack + nRevisi) {
      // PERLU PERHATIAN (Revisi Aktif dari Fasilitator pada Step 3..5)
      const revIdx = i - (nSelesai + nOnTrack);
      maxStep = 5 - (revIdx % 3); // 5, 4, 3
      multiVersionSteps = maxStep > 2 ? [maxStep - 1] : [];
      reviews.push(
        makeFacReview({
          id: `REV-${pid}-1`,
          pid,
          seq: 1,
          step: maxStep,
          versionTag: 'V1',
          decision: 'PERLU_REVISI',
          actor: facilitator,
          comment: REVISION_COMMENTS[(revIdx + unitIdx) % REVISION_COMMENTS.length],
          timestamp: '2026-12-14T16:40:00+07:00'
        })
      );
      updatedAt = '2026-12-14T16:40:00+07:00';
    } else {
      // TERLAMBAT (0/8 — Terhambat di Peserta)
      maxStep = 0;
      updatedAt = '2026-07-12T08:00:00+07:00';
    }

    result.push({
      participation: {
        participationId: pid,
        conventionId: 'AICON-2027',
        circleId,
        circleNameSnapshot: circleName,
        divisi: spec.divisi,
        subDivisi: spec.subDivisi,
        departemen: dept,
        leaderEmployeeId: leader.employeeId,
        facilitatorEmployeeId: facilitator.employeeId,
        projectId: `PRJ-${circleId}`,
        classification,
        status: maxStep >= 8 ? 'COMPLETED' : 'ACTIVE',
        registrationSequence: globalNum,
        createdAt: '2026-07-02T08:00:00+07:00',
        createdBy: leader.namaLengkap,
        updatedAt,
        updatedBy: leader.namaLengkap
      },
      leaderEmployee: leader,
      facilitatorEmployee: facilitator,
      members,
      files: buildFilesForCircle(slug, pid, leader.namaLengkap, maxStep, multiVersionSteps, pptSteps),
      reviews,
      lokasi: spec.lokasi,
      picUnit: spec.picUnit
    });
  }

  return result;
}

/** Seluruh 180 Circle Dummy (12 Unit Usaha × 15 Circle) */
export const MOCK_ALL_COMMITTEE_CIRCLES: GasReviewerCircleItem[] = COMMITTEE_UNIT_SPECS.flatMap(
  (spec, idx) => generateCirclesForUnit(spec, idx)
);

/** Helper: ambil 15 Circle milik unit usaha tertentu, atau semua 180 Circle jika 'ALL' */
export function getMockCommitteeCirclesByUnit(picUnit?: string | null): GasReviewerCircleItem[] {
  const target = String(picUnit || '').trim().toUpperCase();
  if (!target || target === 'ALL' || target === 'SEMUA UNIT' || target === 'SEMUA UNIT QCC') {
    return MOCK_ALL_COMMITTEE_CIRCLES;
  }
  return MOCK_ALL_COMMITTEE_CIRCLES.filter(
    c => String(c.picUnit || '').trim().toUpperCase() === target
  );
}

/** Helper: cari akun PIC Komite dummy berdasarkan username / nama / unit */
export function findMockCommitteeAccount(identifier: string): CircleUser | null {
  const q = String(identifier || '').trim().toLowerCase();
  if (!q) return null;
  if (q === 'committee_qcc' || q === 'all' || q === 'super') {
    return MOCK_COMMITTEE_SUPER_USER;
  }
  if (q === 'joko' || q === 'ssf') {
    return MOCK_COMMITTEE_JOKO_USER;
  }
  return (
    MOCK_COMMITTEE_PIC_ACCOUNTS.find(
      acc =>
        acc.username.toLowerCase() === q ||
        String(acc.picUnit || '').toLowerCase() === q ||
        acc.circleName.toLowerCase() === q ||
        acc.circleName.toLowerCase().startsWith(`${q} `)
    ) || null
  );
}

/** Backward-compatible export: 15 Circle Unit SSF SPIN ON (PIC: Joko Supriyanto) */
export const MOCK_SSF_SPIN_ON_CIRCLES: GasReviewerCircleItem[] =
  getMockCommitteeCirclesByUnit('SSF SPIN ON');

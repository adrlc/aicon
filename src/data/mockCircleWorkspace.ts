import { Employee, CircleParticipation, CircleMember, ProjectData } from '../types/circle';
import { EMPLOYEE_MASTER } from '../services/circleService';

export type WorkspaceSimulatedState =
  | 'DRAFT'                  // Pre-submission, editable profile & members
  | 'AWAITING_REVIEW'        // Post-submission, locked, waiting for Facilitator/Dept Head
  | 'REVISION_REQUIRED'      // Feedback returned, needs changes in Risalah Step 3
  | 'PREPARING_RISALAH'      // Standard active state, Step 3 in progress
  | 'READY_FOR_NEXT_STAGE'   // Risalah approved, ready for convention presentation
  | 'EMPTY_PROJECT';         // Fresh circle, no project created yet

export interface WorkspaceMockConfig {
  state: WorkspaceSimulatedState;
  stateLabel: string;
  /** Circle profile and roster remain editable until the final Risalah submission is completed. */
  circleDataEditableUntilFinalSubmission: boolean;
  registrationStatus: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'ACTIVE';
  risalahStatus: 'NOT_STARTED' | 'IN_PROGRESS' | 'REVISION_REQUIRED' | 'UNDER_REVIEW' | 'APPROVED';
  departmentHead: {
    namaLengkap: string;
    nip: string;
    jabatan: string;
    departemen: string;
  };
  activeCycle: string;
  nextAction: {
    title: string;
    description: string;
    actionLabel: string;
    targetTab: 'overview' | 'profile' | 'members' | 'risalah' | 'feedback';
    isImplemented: boolean;
  };
  timelines: {
    id: string;
    title: string;
    date: string;
    status: 'COMPLETED' | 'UPCOMING' | 'OVERDUE';
    note?: string;
  }[];
  reviewFeedbacks: {
    id: string;
    reviewerRole: 'Facilitator QCC' | 'Department Head QCC' | 'Committee QCC';
    reviewerName: string;
    date: string;
    status: 'REVISION_REQUIRED' | 'APPROVED' | 'NOTE';
    relatedStep: string;
    stepNumber: number;
    message: string;
  }[];
}

export interface WorkspaceCircleRecord {
  participation: CircleParticipation;
  leaderEmployee: Employee;
  facilitatorEmployee: Employee;
  members: { member: CircleMember; employee: Employee }[];
  project: ProjectData | null;
  config: WorkspaceMockConfig;
}

export const WORKSPACE_PRESETS: Record<WorkspaceSimulatedState, WorkspaceMockConfig> = {
  PREPARING_RISALAH: {
    state: 'PREPARING_RISALAH',
    stateLabel: 'Preparing Risalah (Normal Active)',
    circleDataEditableUntilFinalSubmission: true,
    registrationStatus: 'APPROVED',
    risalahStatus: 'IN_PROGRESS',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Lanjutkan penyusunan Risalah PDCA',
      description: 'Tim Anda sedang menyusun Langkah 3: Analisis Faktor Penyebab. Lengkapi verifikasi 4M+1E sebelum beralih ke Langkah 4.',
      actionLabel: 'Buka Risalah 8-Step',
      targetTab: 'risalah',
      isImplemented: true
    },
    timelines: [
      { id: 't1', title: 'Penerimaan Registrasi Circle QCC (Demo)', date: '15 Feb 2026', status: 'COMPLETED' },
      { id: 't2', title: 'Endorsement Facilitator & Sponsor (Demo)', date: '28 Feb 2026', status: 'COMPLETED' },
      { id: 't3', title: 'Target Review Tengah Periode Risalah (Demo)', date: '10 Apr 2026', status: 'UPCOMING' },
      { id: 't4', title: 'Batas Akhir Penyerahan Risalah (Demo)', date: '02 Mei 2026', status: 'UPCOMING' }
    ],
    reviewFeedbacks: [
      {
        id: 'rf1',
        reviewerRole: 'Facilitator QCC',
        reviewerName: 'Bambang Wibowo (QA Specialist - Simulasi Demo)',
        date: '10 Mar 2026, 11:20 WIB',
        status: 'NOTE',
        relatedStep: 'Step 2: Menentukan Kondisi Saat Ini (Status Quo)',
        stepNumber: 2,
        message: 'Data baseline cacat pengelasan sudah representatif. Lanjutkan ke identifikasi faktor 4M+1E pada Langkah 3.'
      }
    ]
  },

  REVISION_REQUIRED: {
    state: 'REVISION_REQUIRED',
    stateLabel: 'Revision Required (Feedback Actionable)',
    circleDataEditableUntilFinalSubmission: true,
    registrationStatus: 'APPROVED',
    risalahStatus: 'REVISION_REQUIRED',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Tinjau catatan revisi dan perbarui risalah',
      description: 'Facilitator meminta klarifikasi pada Langkah 3 (Analisis Faktor). Perbarui diagram sebab-akibat dengan data pendukung.',
      actionLabel: 'Lihat Catatan Revisi',
      targetTab: 'feedback',
      isImplemented: true
    },
    timelines: [
      { id: 't1', title: 'Penerimaan Registrasi Circle QCC (Demo)', date: '15 Feb 2026', status: 'COMPLETED' },
      { id: 't2', title: 'Endorsement Facilitator & Sponsor (Demo)', date: '28 Feb 2026', status: 'COMPLETED' },
      { id: 't3', title: 'Batas Waktu Perbaikan Revisi (Demo)', date: '20 Mar 2026', status: 'OVERDUE', note: 'Melewati jadwal estimasi — menunggu perbaikan dari circle' },
      { id: 't4', title: 'Batas Akhir Penyerahan Risalah (Demo)', date: '02 Mei 2026', status: 'UPCOMING' }
    ],
    reviewFeedbacks: [
      {
        id: 'rf2',
        reviewerRole: 'Facilitator QCC',
        reviewerName: 'Dr. Rian Pratama (Quality Manager - Simulasi Demo)',
        date: '18 Mar 2026, 16:45 WIB',
        status: 'REVISION_REQUIRED',
        relatedStep: 'Step 3: Analisis Faktor & Akar Masalah',
        stepNumber: 3,
        message: 'Mohon perbaiki diagram fishbone pada kategori Metode. Hubungan sebab-akibat kecepatan rute dan antrian barang perlu didukung data time-motion study.'
      },
      {
        id: 'rf3',
        reviewerRole: 'Department Head QCC',
        reviewerName: 'Ir. H. Gunawan Soedirgo (Sponsor - Simulasi Demo)',
        date: '19 Mar 2026, 09:15 WIB',
        status: 'NOTE',
        relatedStep: 'Step 1: Menentukan Tema & Target',
        stepNumber: 1,
        message: 'Pastikan penyesuaian tata letak rak diselaraskan dengan standar keselamatan gudang.'
      }
    ]
  },

  DRAFT: {
    state: 'DRAFT',
    stateLabel: 'Pre-Submission (Draft - Editable)',
    circleDataEditableUntilFinalSubmission: true,
    registrationStatus: 'DRAFT',
    risalahStatus: 'NOT_STARTED',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Lengkapi dan verifikasi susunan Circle',
      description: 'Pendaftaran circle Anda dalam status draf. Anda dapat menyunting nama circle dan komposisi anggota sebelum diajukan ke komite.',
      actionLabel: 'Sunting Profil Circle',
      targetTab: 'profile',
      isImplemented: true
    },
    timelines: [
      { id: 't1', title: 'Pembuatan Draf Registrasi (Demo)', date: '24 Feb 2026', status: 'COMPLETED' },
      { id: 't2', title: 'Penutupan Registrasi Gelombang 1 (Demo)', date: '05 Apr 2026', status: 'UPCOMING' },
      { id: 't3', title: 'Periode Verifikasi Komite (Demo)', date: '15 Apr 2026', status: 'UPCOMING' }
    ],
    reviewFeedbacks: []
  },

  AWAITING_REVIEW: {
    state: 'AWAITING_REVIEW',
    stateLabel: 'Awaiting Committee Approval (Editable Until Final Submission)',
    circleDataEditableUntilFinalSubmission: true,
    registrationStatus: 'SUBMITTED',
    risalahStatus: 'UNDER_REVIEW',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Menunggu Verifikasi Komite QCC',
      description: 'Berkas registrasi telah diajukan. Komposisi anggota terkunci selama proses audit kepatuhan oleh Komite AICON.',
      actionLabel: 'Lihat Profil Circle',
      targetTab: 'profile',
      isImplemented: true
    },
    timelines: [
      { id: 't1', title: 'Registrasi Diajukan (Demo)', date: '01 Mar 2026', status: 'COMPLETED' },
      { id: 't2', title: 'Jadwal Verifikasi Sekretariat (Demo)', date: '01 Apr 2026', status: 'UPCOMING' },
      { id: 't3', title: 'Kickoff Risalah Resmi (Demo)', date: '15 Apr 2026', status: 'UPCOMING' }
    ],
    reviewFeedbacks: [
      {
        id: 'rf4',
        reviewerRole: 'Committee QCC',
        reviewerName: 'Sekretariat AICON XII (Simulasi Demo)',
        date: '05 Mar 2026, 10:00 WIB',
        status: 'NOTE',
        relatedStep: 'Verifikasi Administrasi Registrasi',
        stepNumber: 0,
        message: 'Berkas registrasi telah diterima oleh Sekretariat. Proses verifikasi administrasi dan kelayakan divisi sedang berlangsung.'
      }
    ]
  },

  READY_FOR_NEXT_STAGE: {
    state: 'READY_FOR_NEXT_STAGE',
    stateLabel: 'Final Risalah Submission Completed (Locked)',
    circleDataEditableUntilFinalSubmission: false,
    registrationStatus: 'APPROVED',
    risalahStatus: 'APPROVED',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Tidak ada tindakan yang diperlukan saat ini',
      description: 'Dokumentasi risalah telah diverifikasi oleh Facilitator dan Department Head. Menunggu pengumuman jadwal konvensi.',
      actionLabel: 'Lihat Risalah Lengkap',
      targetTab: 'risalah',
      isImplemented: true
    },
    timelines: [
      { id: 't1', title: 'Registrasi Disetujui (Demo)', date: '15 Feb 2026', status: 'COMPLETED' },
      { id: 't2', title: 'Seluruh Langkah Risalah 1-8 Diverifikasi (Demo)', date: '25 Mar 2026', status: 'COMPLETED' },
      { id: 't3', title: 'Jadwal Alur Presentasi Konvensi (Demo)', date: '10 Mei 2026', status: 'UPCOMING' }
    ],
    reviewFeedbacks: [
      {
        id: 'rf5',
        reviewerRole: 'Committee QCC',
        reviewerName: 'Sekretariat AICON XII (Simulasi Demo)',
        date: '25 Mar 2026, 15:30 WIB',
        status: 'APPROVED',
        relatedStep: 'Pemeriksaan Akhir Risalah',
        stepNumber: 8,
        message: 'Seluruh tahapan 8-Langkah Risalah telah diverifikasi lengkap dan memenuhi kaidah metodologi QCC.'
      }
    ]
  },

  EMPTY_PROJECT: {
    state: 'EMPTY_PROJECT',
    stateLabel: 'Fresh Circle (Empty Risalah)',
    circleDataEditableUntilFinalSubmission: true,
    registrationStatus: 'APPROVED',
    risalahStatus: 'NOT_STARTED',
    activeCycle: 'AICON 2026 · Cycle 1',
    departmentHead: {
      namaLengkap: 'Ir. H. Gunawan Soedirgo',
      nip: '100012',
      jabatan: 'Division Head & Sponsor',
      departemen: 'Operation & Manufacturing'
    },
    nextAction: {
      title: 'Inisialisasi Dokumentasi Risalah',
      description: 'Circle Anda telah disetujui. Silakan mulai menyusun Langkah 1 (Menentukan Tema dan Sasaran).',
      actionLabel: 'Mulai Risalah 8-Step',
      targetTab: 'risalah',
      isImplemented: true
    },
    timelines: [],
    reviewFeedbacks: []
  }
};

// Helper to look up an employee from master or provide a typed fallback
function findEmployee(employeeId: string, fallback: Employee): Employee {
  const found = EMPLOYEE_MASTER.find(e => e.employeeId === employeeId);
  return found || fallback;
}

/**
 * Authoritative Demonstration Circle Dataset for Circle Workspace
 * Each record is completely self-contained with typed leadership, roster, and stage config.
 */
export const MOCK_WORKSPACE_CIRCLES: WorkspaceCircleRecord[] = [
  // 1. QCC HPK (Active normal, Step 3 in progress)
  {
    participation: {
      participationId: 'CP00001',
      conventionId: 'AICON2026',
      circleId: 'C001',
      circleNameSnapshot: 'QCC HPK',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 1 Operations',
      departemen: 'Welding & Assembly',
      leaderEmployeeId: 'EMP-104821',
      facilitatorEmployeeId: 'EMP-101004',
      projectId: 'PRJ-2026-001',
      classification: 'Technical',
      status: 'ACTIVE',
      registrationSequence: 1,
      createdAt: '2026-02-15 09:35:00',
      createdBy: 'USR-C001',
      updatedAt: '2026-03-10 16:00:00',
      updatedBy: 'COMMITTEE'
    },
    leaderEmployee: findEmployee('EMP-104821', {
      employeeId: 'EMP-104821',
      nip: '104821',
      namaLengkap: 'Andri Suseno',
      namaPanggilan: 'Andri',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 1 Operations',
      departemen: 'Welding & Assembly',
      jabatan: 'Line Leader'
    }),
    facilitatorEmployee: findEmployee('EMP-101004', {
      employeeId: 'EMP-101004',
      nip: '101004',
      namaLengkap: 'Bambang Wibowo',
      namaPanggilan: 'Bambang',
      divisi: 'QUALITY ASSURANCE & ENG',
      subDivisi: 'Quality Management',
      departemen: 'Quality Engineering',
      jabatan: 'QA Specialist'
    }),
    members: [
      {
        member: { participationId: 'CP00001', employeeId: 'EMP-105211', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
        employee: findEmployee('EMP-105211', { employeeId: 'EMP-105211', nip: '105211', namaLengkap: 'Rudi Hermawan', namaPanggilan: 'Rudi', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 1 Operations', departemen: 'Welding & Assembly', jabatan: 'Welder Senior' })
      },
      {
        member: { participationId: 'CP00001', employeeId: 'EMP-106342', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
        employee: findEmployee('EMP-106342', { employeeId: 'EMP-106342', nip: '106342', namaLengkap: 'Ahmad Dani', namaPanggilan: 'Dani', divisi: 'QUALITY ASSURANCE & ENG', subDivisi: 'Quality Management', departemen: 'Quality Control (Incoming)', jabatan: 'Quality Inspector' })
      },
      {
        member: { participationId: 'CP00001', employeeId: 'EMP-107890', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
        employee: findEmployee('EMP-107890', { employeeId: 'EMP-107890', nip: '107890', namaLengkap: 'Hadi Purnomo', namaPanggilan: 'Hadi', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 1 Operations', departemen: 'Welding & Assembly', jabatan: 'Maintenance Tech' })
      },
      {
        member: { participationId: 'CP00001', employeeId: 'EMP-108112', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
        employee: findEmployee('EMP-108112', { employeeId: 'EMP-108112', nip: '108112', namaLengkap: 'Dedi Kusnadi', namaPanggilan: 'Dedi', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 1 Operations', departemen: 'Welding & Assembly', jabatan: 'Welder' })
      }
    ],
    project: {
      projectId: 'PRJ-2026-001',
      title: 'Eliminasi Cacat Micro-Spatter pada Pengelasan Sub-Assembly Frame Menggunakan Nozel Gas-Flow Sinkron',
      currentStep: 3,
      stepName: 'Step 3: Analisis Faktor & Verifikasi Akar Masalah',
      status: 'IN_PROGRESS',
      summary: 'Desain nozel mikro-diffuser sinkron untuk mengurangi cacat percikan las hingga 87% (Simulasi Proyek Prototype).',
      theme: 'Quality Defect & Scrap Reduction',
      targetSaving: 'Rp 148,500,000 / tahun (Estimasi)',
      updatedAt: '2026-03-15'
    },
    config: WORKSPACE_PRESETS.PREPARING_RISALAH
  },

  // 2. QCC Alpha Flow (Revision Required)
  {
    participation: {
      participationId: 'CP00002',
      conventionId: 'AICON2026',
      circleId: 'C002',
      circleNameSnapshot: 'QCC Alpha Flow',
      divisi: 'SUPPLY CHAIN & LOGISTICS',
      subDivisi: 'Materials & Planning',
      departemen: 'Warehouse Raw Materials',
      leaderEmployeeId: 'EMP-108922',
      facilitatorEmployeeId: 'EMP-100981',
      projectId: 'PRJ-2026-002',
      classification: 'Non-Technical',
      status: 'ACTIVE',
      registrationSequence: 2,
      createdAt: '2026-02-20 14:20:00',
      createdBy: 'USR-C002',
      updatedAt: '2026-03-12 10:30:00',
      updatedBy: 'COMMITTEE'
    },
    leaderEmployee: findEmployee('EMP-108922', {
      employeeId: 'EMP-108922',
      nip: '108922',
      namaLengkap: 'Hendra Setiawan',
      namaPanggilan: 'Hendra',
      divisi: 'SUPPLY CHAIN & LOGISTICS',
      subDivisi: 'Materials & Planning',
      departemen: 'Warehouse Raw Materials',
      jabatan: 'Warehouse Supervisor'
    }),
    facilitatorEmployee: findEmployee('EMP-100981', {
      employeeId: 'EMP-100981',
      nip: '100981',
      namaLengkap: 'Dr. Rian Pratama',
      namaPanggilan: 'Rian',
      divisi: 'QUALITY ASSURANCE & ENG',
      subDivisi: 'Quality Management',
      departemen: 'Quality Management',
      jabatan: 'Quality Manager'
    }),
    members: [
      {
        member: { participationId: 'CP00002', employeeId: 'EMP-109012', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
        employee: findEmployee('EMP-109012', { employeeId: 'EMP-109012', nip: '109012', namaLengkap: 'Siti Rahma', namaPanggilan: 'Siti', divisi: 'SUPPLY CHAIN & LOGISTICS', subDivisi: 'Materials & Planning', departemen: 'Warehouse Raw Materials', jabatan: 'Inventory Admin' })
      },
      {
        member: { participationId: 'CP00002', employeeId: 'EMP-109455', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
        employee: findEmployee('EMP-109455', { employeeId: 'EMP-109455', nip: '109455', namaLengkap: 'Wahyu Pratama', namaPanggilan: 'Wahyu', divisi: 'SUPPLY CHAIN & LOGISTICS', subDivisi: 'Materials & Planning', departemen: 'Warehouse Raw Materials', jabatan: 'Material Handler' })
      },
      {
        member: { participationId: 'CP00002', employeeId: 'EMP-109887', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
        employee: findEmployee('EMP-109887', { employeeId: 'EMP-109887', nip: '109887', namaLengkap: 'Fajar Sidiq', namaPanggilan: 'Fajar', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 1 Operations', departemen: 'Welding & Assembly', jabatan: 'Logistics Liaison' })
      }
    ],
    project: {
      projectId: 'PRJ-2026-002',
      title: 'Optimalisasi Rute Pengambilan Kan-Ban Digital untuk Memangkas Lead Time Gudang Sebesar 42%',
      currentStep: 3,
      stepName: 'Step 3: Analisis Faktor (Dalam Perbaikan Revisi)',
      status: 'IN_PROGRESS',
      summary: 'Perancangan ulang zonasi penyimpanan bahan baku berbasis frekuensi pemakaian kan-ban (Simulasi Proyek Prototype).',
      theme: 'Logistics Lead-Time & Workflow Streamlining',
      targetSaving: 'Rp 92,000,000 / tahun (Estimasi)',
      updatedAt: '2026-03-12'
    },
    config: WORKSPACE_PRESETS.REVISION_REQUIRED
  },

  // 3. QCC Delta Kaizen (Fresh Circle - Empty Project)
  {
    participation: {
      participationId: 'CP00003',
      conventionId: 'AICON2026',
      circleId: 'C003',
      circleNameSnapshot: 'QCC Delta Kaizen',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 2 Operations',
      departemen: 'Machining Center',
      leaderEmployeeId: 'EMP-110234',
      facilitatorEmployeeId: 'EMP-101150',
      projectId: null,
      classification: null,
      status: 'ACTIVE',
      registrationSequence: 3,
      createdAt: '2026-03-01 11:05:00',
      createdBy: 'USR-C003',
      updatedAt: '2026-03-01 11:05:00',
      updatedBy: 'USR-C003'
    },
    leaderEmployee: findEmployee('EMP-110234', {
      employeeId: 'EMP-110234',
      nip: '110234',
      namaLengkap: 'Ahmad Fauzi',
      namaPanggilan: 'Fauzi',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 2 Operations',
      departemen: 'Machining Center',
      jabatan: 'CNC Specialist'
    }),
    facilitatorEmployee: findEmployee('EMP-101150', {
      employeeId: 'EMP-101150',
      nip: '101150',
      namaLengkap: 'Sigit Purnomo',
      namaPanggilan: 'Sigit',
      divisi: 'QUALITY ASSURANCE & ENG',
      subDivisi: 'Engineering & Process Design',
      departemen: 'Manufacturing Engineering',
      jabatan: 'Senior Engineer'
    }),
    members: [
      {
        member: { participationId: 'CP00003', employeeId: 'EMP-110567', memberRole: 'MEMBER', addedAt: '2026-03-01 11:05:00', addedBy: 'USR-C003' },
        employee: findEmployee('EMP-110567', { employeeId: 'EMP-110567', nip: '110567', namaLengkap: 'Tri Wahyudi', namaPanggilan: 'Yudi', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 2 Operations', departemen: 'Machining Center', jabatan: 'Machining Operator' })
      },
      {
        member: { participationId: 'CP00003', employeeId: 'EMP-110899', memberRole: 'MEMBER', addedAt: '2026-03-01 11:05:00', addedBy: 'USR-C003' },
        employee: findEmployee('EMP-110899', { employeeId: 'EMP-110899', nip: '110899', namaLengkap: 'Nurul Hidayah', namaPanggilan: 'Nurul', divisi: 'QUALITY ASSURANCE & ENG', subDivisi: 'Quality Management', departemen: 'Quality Control (Incoming)', jabatan: 'Material Inspector' })
      }
    ],
    project: null,
    config: WORKSPACE_PRESETS.EMPTY_PROJECT
  },

  // 4. QCC Prima Optima (Pre-submission Draft)
  {
    participation: {
      participationId: 'CP00004',
      conventionId: 'AICON2026',
      circleId: 'C004',
      circleNameSnapshot: 'QCC Prima Optima',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 1 Operations',
      departemen: 'Press & Stamping',
      leaderEmployeeId: 'EMP-111002',
      facilitatorEmployeeId: 'EMP-101004',
      projectId: null,
      classification: null,
      status: 'ACTIVE',
      registrationSequence: 4,
      createdAt: '2026-03-05 08:30:00',
      createdBy: 'USR-C004',
      updatedAt: '2026-03-05 08:30:00',
      updatedBy: 'USR-C004'
    },
    leaderEmployee: findEmployee('EMP-111002', {
      employeeId: 'EMP-111002',
      nip: '111002',
      namaLengkap: 'Bayu Saputra',
      namaPanggilan: 'Bayu',
      divisi: 'OPERATION & MANUFACTURING',
      subDivisi: 'Plant 1 Operations',
      departemen: 'Press & Stamping',
      jabatan: 'Stamping Operator'
    }),
    facilitatorEmployee: findEmployee('EMP-101004', {
      employeeId: 'EMP-101004',
      nip: '101004',
      namaLengkap: 'Bambang Wibowo',
      namaPanggilan: 'Bambang',
      divisi: 'QUALITY ASSURANCE & ENG',
      subDivisi: 'Quality Management',
      departemen: 'Quality Engineering',
      jabatan: 'QA Specialist'
    }),
    members: [
      {
        member: { participationId: 'CP00004', employeeId: 'EMP-105211', memberRole: 'MEMBER', addedAt: '2026-03-05 08:30:00', addedBy: 'USR-C004' },
        employee: findEmployee('EMP-105211', { employeeId: 'EMP-105211', nip: '105211', namaLengkap: 'Rudi Hermawan', namaPanggilan: 'Rudi', divisi: 'OPERATION & MANUFACTURING', subDivisi: 'Plant 1 Operations', departemen: 'Welding & Assembly', jabatan: 'Welder Senior' })
      }
    ],
    project: null,
    config: WORKSPACE_PRESETS.DRAFT
  },

  // 5. QCC Aero Tech (Awaiting Review)
  {
    participation: {
      participationId: 'CP00005',
      conventionId: 'AICON2026',
      circleId: 'C005',
      circleNameSnapshot: 'QCC Aero Tech',
      divisi: 'SUPPORT & SERVICES',
      subDivisi: 'Finance & Controlling',
      departemen: 'Cost Accounting',
      leaderEmployeeId: 'EMP-111450',
      facilitatorEmployeeId: 'EMP-101150',
      projectId: null,
      classification: null,
      status: 'ACTIVE',
      registrationSequence: 5,
      createdAt: '2026-03-02 14:00:00',
      createdBy: 'USR-C005',
      updatedAt: '2026-03-02 14:00:00',
      updatedBy: 'USR-C005'
    },
    leaderEmployee: findEmployee('EMP-111450', {
      employeeId: 'EMP-111450',
      nip: '111450',
      namaLengkap: 'Dian Permata',
      namaPanggilan: 'Dian',
      divisi: 'SUPPORT & SERVICES',
      subDivisi: 'Finance & Controlling',
      departemen: 'Cost Accounting',
      jabatan: 'Cost Analyst'
    }),
    facilitatorEmployee: findEmployee('EMP-101150', {
      employeeId: 'EMP-101150',
      nip: '101150',
      namaLengkap: 'Sigit Purnomo',
      namaPanggilan: 'Sigit',
      divisi: 'QUALITY ASSURANCE & ENG',
      subDivisi: 'Engineering & Process Design',
      departemen: 'Manufacturing Engineering',
      jabatan: 'Senior Engineer'
    }),
    members: [
      {
        member: { participationId: 'CP00005', employeeId: 'EMP-109012', memberRole: 'MEMBER', addedAt: '2026-03-02 14:00:00', addedBy: 'USR-C005' },
        employee: findEmployee('EMP-109012', { employeeId: 'EMP-109012', nip: '109012', namaLengkap: 'Siti Rahma', namaPanggilan: 'Siti', divisi: 'SUPPLY CHAIN & LOGISTICS', subDivisi: 'Materials & Planning', departemen: 'Warehouse Raw Materials', jabatan: 'Inventory Admin' })
      }
    ],
    project: null,
    config: WORKSPACE_PRESETS.AWAITING_REVIEW
  }
];

/**
 * Authoritative lookup function for Circle Workspace demonstration data.
 * CRITICAL RULE: Returns null if no match is found. Must NOT fall back to another circle!
 */
export function getWorkspaceCircleData(identifier?: string | null): WorkspaceCircleRecord | null {
  if (!identifier) return null;
  const target = identifier.trim().toLowerCase();

  const record = MOCK_WORKSPACE_CIRCLES.find(
    c =>
      c.participation.participationId.toLowerCase() === target ||
      c.participation.circleId.toLowerCase() === target ||
      c.participation.circleNameSnapshot.toLowerCase() === target
  );

  if (!record) return null;

  // Return a cloned copy so in-memory mutations during a session do not overwrite the baseline template
  return JSON.parse(JSON.stringify(record));
}

/**
 * List of available demo circles for explicit switching or not-found assistance
 */
export function getAllWorkspaceDemoCircles() {
  return MOCK_WORKSPACE_CIRCLES.map(c => ({
    circleId: c.participation.circleId,
    participationId: c.participation.participationId,
    circleName: c.participation.circleNameSnapshot,
    stageLabel: c.config.stateLabel,
    state: c.config.state,
    departemen: c.participation.departemen
  }));
}

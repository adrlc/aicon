import {
  Employee,
  CircleMaster,
  ConventionMaster,
  CircleParticipation,
  CircleMember,
  JudgingAssignment,
  ProjectData,
  CircleUser,
  OrganizationStructure,
  QccPeriodConfig
} from '../types/circle';

// Storage Keys
const STORAGE_PREFIX = 'aicon_2026_';
const KEYS = {
  CIRCLES: `${STORAGE_PREFIX}circles`,
  PARTICIPATIONS: `${STORAGE_PREFIX}participations`,
  MEMBERS: `${STORAGE_PREFIX}members`,
  PROJECTS: `${STORAGE_PREFIX}projects`,
  JUDGING: `${STORAGE_PREFIX}judging`,
  USERS: `${STORAGE_PREFIX}users`,
  PASSWORDS: `${STORAGE_PREFIX}passwords`,
};

// 1. Master Organization Hierarchy
export const MASTER_ORGANIZATION: OrganizationStructure[] = [
  {
    divisi: 'OPERATION & MANUFACTURING',
    subDivisiList: [
      {
        subDivisi: 'Plant 1 Operations',
        departemenList: ['Press & Stamping', 'Welding & Assembly', 'Paint Shop', 'Final Inspection']
      },
      {
        subDivisi: 'Plant 2 Operations',
        departemenList: ['Machining Center', 'Sub-Assembly Line', 'Die Casting', 'Tooling & Maintenance']
      }
    ]
  },
  {
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisiList: [
      {
        subDivisi: 'Quality Management',
        departemenList: ['Quality Control (Incoming)', 'Quality Control (Process)', 'Quality Engineering', 'Customer Quality Assurance']
      },
      {
        subDivisi: 'Engineering & Process Design',
        departemenList: ['Manufacturing Engineering', 'New Product Introduction', 'R&D Innovation']
      }
    ]
  },
  {
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisiList: [
      {
        subDivisi: 'Materials & Planning',
        departemenList: ['Production Planning & Inventory (PPIC)', 'Warehouse Raw Materials', 'Warehouse Finished Goods']
      },
      {
        subDivisi: 'Logistics & Distribution',
        departemenList: ['Inbound Logistics', 'Outbound Fleet', 'Customs & Export']
      }
    ]
  },
  {
    divisi: 'SUPPORT & SERVICES',
    subDivisiList: [
      {
        subDivisi: 'Human Capital & GA',
        departemenList: ['HR Operations', 'Training & Continuous Improvement', 'General Affairs & HSE']
      },
      {
        subDivisi: 'Finance & Controlling',
        departemenList: ['Cost Accounting', 'Financial Planning & Analysis', 'Internal Audit']
      }
    ]
  }
];

// 2. Master Employees (Truth of Employee Identity - Aligned to Organization Hierarchy)
// Note: Preserves source workbook header "N I P" mapping and job levels
export const EMPLOYEE_MASTER: Employee[] = [
  // --- PLANT 1: Welding & Assembly ---
  {
    employeeId: 'EMP-100120',
    nip: '100120',
    namaLengkap: 'Ir. Bambang Triyono',
    namaPanggilan: 'Bambang',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Dept Head Welding & Assembly',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-102340',
    nip: '102340',
    namaLengkap: 'Hendra Gunawan',
    namaPanggilan: 'Hendra G',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Section Head Welding',
    levelJabatan: 'Seksi'
  },
  {
    employeeId: 'EMP-104821',
    nip: '104821',
    namaLengkap: 'Andri Suseno',
    namaPanggilan: 'Andri',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Line Leader Robotic Welding',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-105211',
    nip: '105211',
    namaLengkap: 'Rudi Hartono',
    namaPanggilan: 'Rudi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Welding Technician',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-107890',
    nip: '107890',
    namaLengkap: 'Eko Prasetyo',
    namaPanggilan: 'Eko',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Senior Operator Assembly',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-108455',
    nip: '108455',
    namaLengkap: 'Joko Susanto',
    namaPanggilan: 'Joko',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Robotic Welding Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-108620',
    nip: '108620',
    namaLengkap: 'Arif Hidayat',
    namaPanggilan: 'Arif',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Spot Welding Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-108780',
    nip: '108780',
    namaLengkap: 'Dedi Kurniawan',
    namaPanggilan: 'Dedi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Sub Section Coordinator',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-108910',
    nip: '108910',
    namaLengkap: 'Agung Pratama',
    namaPanggilan: 'Agung',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Jig & Fixture Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109150',
    nip: '109150',
    namaLengkap: 'Wahyu Nugroho',
    namaPanggilan: 'Wahyu',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Welding Quality Inspector',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109280',
    nip: '109280',
    namaLengkap: 'Rahmat Setiawan',
    namaPanggilan: 'Rahmat',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'CO2 Welding Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109390',
    nip: '109390',
    namaLengkap: 'Fajar Ramadhan',
    namaPanggilan: 'Fajar',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Sub-Assembly Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109520',
    nip: '109520',
    namaLengkap: 'Ilham Saputra',
    namaPanggilan: 'Ilham',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Line Finishing Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109650',
    nip: '109650',
    namaLengkap: 'Teguh Santoso',
    namaPanggilan: 'Teguh',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    jabatan: 'Material Feeder Operator',
    levelJabatan: 'Operator'
  },

  // --- PLANT 1: Press & Stamping ---
  {
    employeeId: 'EMP-100145',
    nip: '100145',
    namaLengkap: 'Ir. Budi Santoso',
    namaPanggilan: 'Budi S',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Dept Head Press & Stamping',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-102180',
    nip: '102180',
    namaLengkap: 'Suryadi Pratama',
    namaPanggilan: 'Suryadi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Section Head Stamping',
    levelJabatan: 'Seksi'
  },
  {
    employeeId: 'EMP-108112',
    nip: '108112',
    namaLengkap: 'Dewi Lestari',
    namaPanggilan: 'Dewi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Process Control Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-108220',
    nip: '108220',
    namaLengkap: 'Asep Supriatna',
    namaPanggilan: 'Asep',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Stamping Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-108340',
    nip: '108340',
    namaLengkap: 'Teguh Wibowo',
    namaPanggilan: 'Teguh W',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Die Setup Technician',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-108460',
    nip: '108460',
    namaLengkap: 'Yanto Permana',
    namaPanggilan: 'Yanto',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Press & Stamping',
    jabatan: 'Press Machine Operator',
    levelJabatan: 'Operator'
  },

  // --- PLANT 1: Paint Shop & Final Inspection ---
  {
    employeeId: 'EMP-100155',
    nip: '100155',
    namaLengkap: 'Ir. Agus Salim',
    namaPanggilan: 'Agus S',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Paint Shop',
    jabatan: 'Dept Head Surface Treatment',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-111002',
    nip: '111002',
    namaLengkap: 'Bayu Saputra',
    namaPanggilan: 'Bayu',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Paint Shop',
    jabatan: 'Paint Specialist Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-111044',
    nip: '111044',
    namaLengkap: 'Rian Hidayat',
    namaPanggilan: 'Rian H',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Paint Shop',
    jabatan: 'Spray Booth Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-100160',
    nip: '100160',
    namaLengkap: 'Hj. Ratna Sari',
    namaPanggilan: 'Ratna',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Final Inspection',
    jabatan: 'Dept Head Quality Control',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-111120',
    nip: '111120',
    namaLengkap: 'Lukman Hakim',
    namaPanggilan: 'Lukman',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Final Inspection',
    jabatan: 'Final Inspector Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-111140',
    nip: '111140',
    namaLengkap: 'Gandi Pratama',
    namaPanggilan: 'Gandi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Final Inspection',
    jabatan: 'Quality Line Inspector',
    levelJabatan: 'Operator'
  },

  // --- PLANT 2: Machining Center & Tooling ---
  {
    employeeId: 'EMP-100188',
    nip: '100188',
    namaLengkap: 'Ir. Heru Santoso',
    namaPanggilan: 'Heru',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    jabatan: 'Dept Head Machining',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-110234',
    nip: '110234',
    namaLengkap: 'Ahmad Fauzi',
    namaPanggilan: 'Fauzi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    jabatan: 'CNC Section Supervisor',
    levelJabatan: 'Seksi'
  },
  {
    employeeId: 'EMP-110567',
    nip: '110567',
    namaLengkap: 'Tri Wahyudi',
    namaPanggilan: 'Yudi',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    jabatan: 'Machining Line Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-110580',
    nip: '110580',
    namaLengkap: 'Rizky Firmansyah',
    namaPanggilan: 'Rizky',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    jabatan: 'CAM Milling Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-110595',
    nip: '110595',
    namaLengkap: 'Gunawan Wibisono',
    namaPanggilan: 'Gunawan',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    jabatan: 'Lathe CNC Operator',
    levelJabatan: 'Operator'
  },
  {
    employeeId: 'EMP-109887',
    nip: '109887',
    namaLengkap: 'Doni Kusuma',
    namaPanggilan: 'Doni',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Tooling & Maintenance',
    jabatan: 'Maintenance Line Leader',
    levelJabatan: 'Sub Seksi'
  },

  // --- QUALITY ASSURANCE & ENG: Quality Engineering & QC Process ---
  {
    employeeId: 'EMP-100210',
    nip: '100210',
    namaLengkap: 'Haryanto SE',
    namaPanggilan: 'Haryanto',
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisi: 'Quality Management',
    departemen: 'Quality Engineering',
    jabatan: 'Dept Head Quality Assurance',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-101004',
    nip: '101004',
    namaLengkap: 'Bambang Wibowo',
    namaPanggilan: 'Bambang W',
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisi: 'Quality Management',
    departemen: 'Quality Engineering',
    jabatan: 'QA Specialist Section Head',
    levelJabatan: 'Seksi'
  },
  {
    employeeId: 'EMP-101150',
    nip: '101150',
    namaLengkap: 'Sigit Purnomo',
    namaPanggilan: 'Sigit',
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisi: 'Engineering & Process Design',
    departemen: 'Manufacturing Engineering',
    jabatan: 'Senior Manufacturing Engineer',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-106342',
    nip: '106342',
    namaLengkap: 'Siti Rahmawati',
    namaPanggilan: 'Siti',
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisi: 'Quality Management',
    departemen: 'Quality Control (Process)',
    jabatan: 'QC Process Inspector Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-110899',
    nip: '110899',
    namaLengkap: 'Nurul Hidayah',
    namaPanggilan: 'Nurul',
    divisi: 'QUALITY ASSURANCE & ENG',
    subDivisi: 'Quality Management',
    departemen: 'Quality Control (Incoming)',
    jabatan: 'Material Inspector',
    levelJabatan: 'Operator'
  },

  // --- SUPPLY CHAIN & LOGISTICS ---
  {
    employeeId: 'EMP-100230',
    nip: '100230',
    namaLengkap: 'Drs. Hendro Wibowo',
    namaPanggilan: 'Hendro',
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisi: 'Materials & Planning',
    departemen: 'Warehouse Raw Materials',
    jabatan: 'Dept Head Logistics & Warehouse',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-108922',
    nip: '108922',
    namaLengkap: 'Hendra Setiawan',
    namaPanggilan: 'Hendra S',
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisi: 'Materials & Planning',
    departemen: 'Warehouse Raw Materials',
    jabatan: 'Logistics Supervisor',
    levelJabatan: 'Seksi'
  },
  {
    employeeId: 'EMP-109455',
    nip: '109455',
    namaLengkap: 'Agus Wijaya',
    namaPanggilan: 'Agus W',
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisi: 'Materials & Planning',
    departemen: 'Warehouse Raw Materials',
    jabatan: 'Inventory Analyst Leader',
    levelJabatan: 'Sub Seksi'
  },
  {
    employeeId: 'EMP-109012',
    nip: '109012',
    namaLengkap: 'Maya Safitri',
    namaPanggilan: 'Maya',
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisi: 'Materials & Planning',
    departemen: 'Production Planning & Inventory (PPIC)',
    jabatan: 'Production Planner',
    levelJabatan: 'Sub Seksi'
  },

  // --- SUPPORT & SERVICES ---
  {
    employeeId: 'EMP-100981',
    nip: '100981',
    namaLengkap: 'Dr. Rian Pratama',
    namaPanggilan: 'Rian P',
    divisi: 'SUPPORT & SERVICES',
    subDivisi: 'Human Capital & GA',
    departemen: 'Training & Continuous Improvement',
    jabatan: 'Lean / CI Lead Manager',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-100255',
    nip: '100255',
    namaLengkap: 'Farhan Kurnia SE',
    namaPanggilan: 'Farhan',
    divisi: 'SUPPORT & SERVICES',
    subDivisi: 'Finance & Controlling',
    departemen: 'Cost Accounting',
    jabatan: 'Dept Head Finance & Cost',
    levelJabatan: 'Departemen'
  },
  {
    employeeId: 'EMP-111450',
    nip: '111450',
    namaLengkap: 'Dian Permata',
    namaPanggilan: 'Dian',
    divisi: 'SUPPORT & SERVICES',
    subDivisi: 'Finance & Controlling',
    departemen: 'Cost Accounting',
    jabatan: 'Cost Analyst Leader',
    levelJabatan: 'Sub Seksi'
  }
];

// --- ACTIVE QCC PERIOD CONFIGURATION (Read-only, Configured by System) ---
export const ACTIVE_QCC_PERIOD: QccPeriodConfig = {
  periodId: 'QCC-2026-P1',
  periodName: 'QCC 2026 · Periode 1',
  seasonYear: 2026,
  status: 'OPEN',
  startDate: '2026-01-15',
  endDate: '2026-06-30'
};

// --- RESERVED CIRCLE NAMES FOR 2026 SEASON (Both Periods, Active, Archived & Cancelled) ---
export const RESERVED_CIRCLE_NAMES_2026: {
  name: string;
  status: 'ACTIVE' | 'ARCHIVED' | 'CANCELLED';
  period: string;
  circleId: string;
}[] = [
  { name: 'QCC HPK', status: 'ACTIVE', period: 'Periode 1', circleId: 'C001' },
  { name: 'QCC Alpha Flow', status: 'ACTIVE', period: 'Periode 1', circleId: 'C002' },
  { name: 'QCC Delta Kaizen', status: 'ACTIVE', period: 'Periode 1', circleId: 'C003' },
  { name: 'QCC WeldMaster', status: 'ACTIVE', period: 'Periode 1', circleId: 'C002' },
  { name: 'QCC PaintPro', status: 'ACTIVE', period: 'Periode 1', circleId: 'C003' },
  { name: 'QCC Assembly One', status: 'ACTIVE', period: 'Periode 1', circleId: 'C004' },
  { name: 'QCC EcoPack', status: 'ACTIVE', period: 'Periode 1', circleId: 'C005' },
  { name: 'QCC Turbo Line', status: 'ARCHIVED', period: 'Periode 1', circleId: 'C006' },
  { name: 'QCC Kaizen Pro', status: 'CANCELLED', period: 'Periode 2', circleId: 'C007' }
];

export function checkCircleNameAvailability(
  name: string,
  seasonYear: number = 2026
): {
  isAvailable: boolean;
  conflict?: { name: string; status: string; period: string; circleId: string };
  reason?: string;
} {
  const trimmed = name.trim();
  if (!trimmed) {
    return { isAvailable: false, reason: 'Nama Circle tidak boleh kosong.' };
  }
  const normalized = trimmed.toLowerCase();
  const match = RESERVED_CIRCLE_NAMES_2026.find(
    r => r.name.trim().toLowerCase() === normalized
  );
  if (match) {
    return {
      isAvailable: false,
      conflict: match,
      reason: `Nama Circle "${match.name}" sudah terdaftar pada musim ${seasonYear} (${match.period}, status: ${match.status}). Nama Circle harus unik di sepanjang musim kompetisi (termasuk status aktif, arsip, dan dibatalkan).`
    };
  }
  return { isAvailable: true };
}

// --- ROLE ELIGIBILITY EVALUATION (Isolated in Service & Strictly Advisory in Prototype) ---
// Prototype Note: Official HR job-level codes and comprehensive grade tables are not yet integrated into
// the master database schema. Therefore, role eligibility checks are provided as advisory guidance
// rather than blocking hard errors, preventing false rejections while maintaining alignment with PRD intent.
export type CircleRoleTarget = 'leader' | 'facilitator' | 'deptHead' | 'member';

export interface RoleEligibilityAssessment {
  role: CircleRoleTarget;
  roleLabel: string;
  recommendedLevel: string;
  currentLevel: string;
  isCompliant: boolean;
  message: string;
  isAdvisory: true;
}

export function evaluateRoleEligibility(
  employee: Employee,
  role: CircleRoleTarget
): RoleEligibilityAssessment {
  const currentLevel = employee.levelJabatan || 'Tidak Diketahui';

  switch (role) {
    case 'leader': {
      const isSubSeksi = currentLevel.toLowerCase() === 'sub seksi';
      return {
        role: 'leader',
        roleLabel: 'Circle Leader',
        recommendedLevel: 'Sub Seksi',
        currentLevel,
        isCompliant: isSubSeksi,
        message: isSubSeksi
          ? 'Sesuai dengan panduan peran: Level Sub Seksi.'
          : `Panduan peran menyarankan level Sub Seksi (Level karyawan saat ini: ${currentLevel}). Evaluasi bersifat advisory pada prototipe ini.`,
        isAdvisory: true
      };
    }
    case 'facilitator': {
      const isSeksiOrAbove =
        currentLevel.toLowerCase() === 'seksi' || currentLevel.toLowerCase() === 'departemen';
      return {
        role: 'facilitator',
        roleLabel: 'Facilitator',
        recommendedLevel: 'Minimal Seksi',
        currentLevel,
        isCompliant: isSeksiOrAbove,
        message: isSeksiOrAbove
          ? 'Sesuai dengan panduan peran: Minimal level Seksi.'
          : `Panduan peran menyarankan minimal level Seksi (Level karyawan saat ini: ${currentLevel}). Evaluasi bersifat advisory pada prototipe ini.`,
        isAdvisory: true
      };
    }
    case 'deptHead': {
      const isDept = currentLevel.toLowerCase() === 'departemen';
      return {
        role: 'deptHead',
        roleLabel: 'Department Head',
        recommendedLevel: 'Departemen',
        currentLevel,
        isCompliant: isDept,
        message: isDept
          ? 'Sesuai: Tingkat pimpinan departemen.'
          : `Panduan peran menyarankan level Departemen (Level karyawan saat ini: ${currentLevel}). Evaluasi bersifat advisory pada prototipe ini.`,
        isAdvisory: true
      };
    }
    case 'member': {
      const isOperatorOrSubSeksi =
        currentLevel.toLowerCase() === 'operator' || currentLevel.toLowerCase() === 'sub seksi';
      return {
        role: 'member',
        roleLabel: 'Anggota Circle',
        recommendedLevel: 'Operator s/d Sub Seksi',
        currentLevel,
        isCompliant: isOperatorOrSubSeksi,
        message: isOperatorOrSubSeksi
          ? 'Sesuai dengan panduan peran: Tingkat pelaksana (Operator s/d Sub Seksi).'
          : `Panduan peran menyarankan tingkat Operator hingga Sub Seksi (Level karyawan saat ini: ${currentLevel}). Evaluasi bersifat advisory pada prototipe ini.`,
        isAdvisory: true
      };
    }
  }
}


// 3. Active Convention
export const ACTIVE_CONVENTION: ConventionMaster = {
  conventionId: 'AICON2026',
  conventionName: 'ADR Innovation Convention 2026',
  year: 2026,
  status: 'ACTIVE',
  createdAt: '2026-01-10 08:00:00'
};

// 4. Initial Seed Data
const INITIAL_CIRCLES: CircleMaster[] = [
  {
    circleId: 'C001',
    circleName: 'QCC HPK',
    createdAt: '2026-02-15 09:30:00',
    createdBy: 'USR-C001'
  },
  {
    circleId: 'C002',
    circleName: 'QCC Alpha Flow',
    createdAt: '2026-02-20 14:15:00',
    createdBy: 'USR-C002'
  },
  {
    circleId: 'C003',
    circleName: 'QCC Delta Kaizen',
    createdAt: '2026-03-01 11:00:00',
    createdBy: 'USR-C003'
  }
];

const INITIAL_PARTICIPATIONS: CircleParticipation[] = [
  {
    participationId: 'CP00001',
    conventionId: 'AICON2026',
    circleId: 'C001',
    circleNameSnapshot: 'QCC HPK',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 1 Operations',
    departemen: 'Welding & Assembly',
    leaderEmployeeId: 'EMP-104821', // Andri Suseno
    facilitatorEmployeeId: 'EMP-101004', // Bambang Wibowo
    projectId: 'PRJ-2026-001',
    classification: 'Technical',
    status: 'ACTIVE',
    registrationSequence: 1,
    createdAt: '2026-02-15 09:35:00',
    createdBy: 'USR-C001',
    updatedAt: '2026-03-10 16:00:00',
    updatedBy: 'COMMITTEE'
  },
  {
    participationId: 'CP00002',
    conventionId: 'AICON2026',
    circleId: 'C002',
    circleNameSnapshot: 'QCC Alpha Flow',
    divisi: 'SUPPLY CHAIN & LOGISTICS',
    subDivisi: 'Materials & Planning',
    departemen: 'Warehouse Raw Materials',
    leaderEmployeeId: 'EMP-108922', // Hendra Setiawan
    facilitatorEmployeeId: 'EMP-100981', // Dr. Rian Pratama
    projectId: 'PRJ-2026-002',
    classification: 'Non-Technical',
    status: 'ACTIVE',
    registrationSequence: 2,
    createdAt: '2026-02-20 14:20:00',
    createdBy: 'USR-C002',
    updatedAt: '2026-03-12 10:30:00',
    updatedBy: 'COMMITTEE'
  },
  {
    participationId: 'CP00003',
    conventionId: 'AICON2026',
    circleId: 'C003',
    circleNameSnapshot: 'QCC Delta Kaizen',
    divisi: 'OPERATION & MANUFACTURING',
    subDivisi: 'Plant 2 Operations',
    departemen: 'Machining Center',
    leaderEmployeeId: 'EMP-110234', // Ahmad Fauzi
    facilitatorEmployeeId: 'EMP-101150', // Sigit Purnomo
    projectId: null, // Project not created yet
    classification: null, // Pending committee classification
    status: 'ACTIVE',
    registrationSequence: 3,
    createdAt: '2026-03-01 11:05:00',
    createdBy: 'USR-C003',
    updatedAt: '2026-03-01 11:05:00',
    updatedBy: 'USR-C003'
  }
];

const INITIAL_MEMBERS: CircleMember[] = [
  // C001 / CP00001 (5 members - Valid: 3-12)
  { participationId: 'CP00001', employeeId: 'EMP-104821', memberRole: 'LEADER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
  { participationId: 'CP00001', employeeId: 'EMP-105211', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
  { participationId: 'CP00001', employeeId: 'EMP-106342', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' }, // Cross-functional QA
  { participationId: 'CP00001', employeeId: 'EMP-107890', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },
  { participationId: 'CP00001', employeeId: 'EMP-108112', memberRole: 'MEMBER', addedAt: '2026-02-15 09:35:00', addedBy: 'USR-C001' },

  // C002 / CP00002 (4 members - Valid: 3-12)
  { participationId: 'CP00002', employeeId: 'EMP-108922', memberRole: 'LEADER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
  { participationId: 'CP00002', employeeId: 'EMP-109012', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
  { participationId: 'CP00002', employeeId: 'EMP-109455', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' },
  { participationId: 'CP00002', employeeId: 'EMP-109887', memberRole: 'MEMBER', addedAt: '2026-02-20 14:20:00', addedBy: 'USR-C002' }, // Cross-functional Tooling

  // C003 / CP00003 (3 members - Valid minimum)
  { participationId: 'CP00003', employeeId: 'EMP-110234', memberRole: 'LEADER', addedAt: '2026-03-01 11:05:00', addedBy: 'USR-C003' },
  { participationId: 'CP00003', employeeId: 'EMP-110567', memberRole: 'MEMBER', addedAt: '2026-03-01 11:05:00', addedBy: 'USR-C003' },
  { participationId: 'CP00003', employeeId: 'EMP-110899', memberRole: 'MEMBER', addedAt: '2026-03-01 11:05:00', addedBy: 'USR-C003' }
];

const INITIAL_PROJECTS: ProjectData[] = [
  {
    projectId: 'PRJ-2026-001',
    title: 'Elimination of Micro-Spatter Defect on Frame Sub-Assembly Welds using Synchronized Gas-Flow Nozzle',
    currentStep: 6,
    stepName: 'Step 6: Evaluation of Countermeasure Results',
    status: 'IN_PROGRESS',
    summary: 'By designing a synchronized micro-diffuser nozzle, welding spatter rework decreased by 87.4% resulting in 320 direct working hours saved per quarter.',
    theme: 'Quality Defect & Scrap Reduction',
    targetSaving: 'Rp 148,500,000 / year',
    updatedAt: '2026-03-15'
  },
  {
    projectId: 'PRJ-2026-002',
    title: 'Digital Kan-Ban Picking Route Optimization to Reduce Warehouse Lead Time by 42%',
    currentStep: 4,
    stepName: 'Step 4: Root Cause Determination & Verification',
    status: 'DRAFT',
    summary: 'Redesigning raw material storage zones based on fast-moving item velocity and implementing digital barcode routing for warehouse operators.',
    theme: 'Logistics Lead-Time & Workflow Streamlining',
    targetSaving: 'Rp 92,000,000 / year',
    updatedAt: '2026-03-12'
  }
];

const INITIAL_JUDGING: JudgingAssignment[] = [
  {
    participationId: 'CP00001',
    hari: 'Day 1',
    tanggal: '19 August 2026',
    stream: 'Technical Stream 1',
    urutan: 1,
    aktif: true,
    room: 'Auditorium Alpha (Hall A)',
    sessionTime: '09:00 - 09:40 WIB'
  }
  // CP00002 and CP00003 do not have assigned judging yet (Schedule Not Assigned)
];

// Predefined Dummy Accounts for Circle Access
export interface DummyCircleAccount {
  label: string;
  badge: string;
  username: string;
  password: string;
  circleId: string;
  participationId: string;
  circleName: string;
  leaderName: string;
  statusBadge: string;
  trackBadge: string;
}

export const DUMMY_CIRCLE_ACCOUNTS: DummyCircleAccount[] = [
  {
    label: 'QCC HPK (Complete Showcase)',
    badge: 'Track 01: Technical',
    username: 'qcc_hpk',
    password: 'circle123',
    circleId: 'C001',
    participationId: 'CP00001',
    circleName: 'QCC HPK',
    leaderName: 'Andri Suseno',
    statusBadge: 'Active · 5 Members',
    trackBadge: 'Technical Track · Judging Day 1'
  },
  {
    label: 'QCC Alpha Flow',
    badge: 'Track 02: Non-Technical',
    username: 'qcc_alpha',
    password: 'circle123',
    circleId: 'C002',
    participationId: 'CP00002',
    circleName: 'QCC Alpha Flow',
    leaderName: 'Hendra Setiawan',
    statusBadge: 'Active · 4 Members',
    trackBadge: 'Non-Technical Track'
  },
  {
    label: 'QCC Delta Kaizen (Fresh Registered)',
    badge: 'Pending Review',
    username: 'qcc_delta',
    password: 'circle123',
    circleId: 'C003',
    participationId: 'CP00003',
    circleName: 'QCC Delta Kaizen',
    leaderName: 'Ahmad Fauzi',
    statusBadge: 'Active · 3 Members (Min)',
    trackBadge: 'Classification Pending'
  }
];

// LocalStorage Helper functions
function getStored<T>(key: string, defaultVal: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : defaultVal;
  } catch (e) {
    console.error('Storage parse error for', key, e);
    return defaultVal;
  }
}

function setStored<T>(key: string, val: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    console.error('Storage write error for', key, e);
  }
}

// Service Engine
class CircleServiceEngine {
  private circles: CircleMaster[];
  private participations: CircleParticipation[];
  private members: CircleMember[];
  private projects: ProjectData[];
  private judging: JudgingAssignment[];

  constructor() {
    this.circles = getStored<CircleMaster[]>(KEYS.CIRCLES, INITIAL_CIRCLES);
    this.participations = getStored<CircleParticipation[]>(KEYS.PARTICIPATIONS, INITIAL_PARTICIPATIONS);
    this.members = getStored<CircleMember[]>(KEYS.MEMBERS, INITIAL_MEMBERS);
    this.projects = getStored<ProjectData[]>(KEYS.PROJECTS, INITIAL_PROJECTS);
    this.judging = getStored<JudgingAssignment[]>(KEYS.JUDGING, INITIAL_JUDGING);
  }

  private save(): void {
    setStored(KEYS.CIRCLES, this.circles);
    setStored(KEYS.PARTICIPATIONS, this.participations);
    setStored(KEYS.MEMBERS, this.members);
    setStored(KEYS.PROJECTS, this.projects);
    setStored(KEYS.JUDGING, this.judging);
  }

  // --- Employee Master Lookups ---
  public searchEmployees(query: string, department?: string): Employee[] {
    let list = EMPLOYEE_MASTER;
    if (department && department.trim()) {
      const d = department.trim().toLowerCase();
      list = list.filter(emp => emp.departemen.trim().toLowerCase() === d);
    }
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(emp =>
      emp.namaLengkap.toLowerCase().includes(q) ||
      emp.nip.toLowerCase().includes(q) ||
      emp.divisi.toLowerCase().includes(q) ||
      emp.departemen.toLowerCase().includes(q) ||
      emp.namaPanggilan.toLowerCase().includes(q) ||
      (emp.jabatan && emp.jabatan.toLowerCase().includes(q))
    );
  }

  public getEmployeeById(employeeId: string): Employee | undefined {
    return EMPLOYEE_MASTER.find(e => e.employeeId === employeeId);
  }

  // --- Authentication & Session Resolver ---
  public authenticateCircle(username: string, password: string): { success: boolean; user?: CircleUser; participation?: CircleParticipation; error?: string } {
    const u = username.trim().toLowerCase();
    const customPasswords = getStored<Record<string, string>>(KEYS.PASSWORDS, {});
    const expectedPassword = customPasswords[u] || 'circle123';

    if (password !== expectedPassword) {
      return {
        success: false,
        error: 'Password tidak sesuai. Silakan gunakan password yang benar atau gunakan fitur Reset/Lupa Password.'
      };
    }
    
    // Check known dummy credentials
    if (u === 'qcc_hpk') {
      const part = this.participations.find(p => p.participationId === 'CP00001');
      if (!part) return { success: false, error: 'Participation record not found.' };
      return {
        success: true,
        user: {
          userId: 'USR-C001',
          username: 'qcc_hpk',
          role: 'CIRCLE',
          circleId: part.circleId,
          participationId: part.participationId,
          leaderEmployeeId: part.leaderEmployeeId,
          email: 'andri.suseno@adr-group.com',
          circleName: part.circleNameSnapshot
        },
        participation: part
      };
    }

    if (u === 'qcc_alpha') {
      const part = this.participations.find(p => p.participationId === 'CP00002');
      if (!part) return { success: false, error: 'Participation record not found.' };
      return {
        success: true,
        user: {
          userId: 'USR-C002',
          username: 'qcc_alpha',
          role: 'CIRCLE',
          circleId: part.circleId,
          participationId: part.participationId,
          leaderEmployeeId: part.leaderEmployeeId,
          email: 'hendra.setiawan@adr-group.com',
          circleName: part.circleNameSnapshot
        },
        participation: part
      };
    }

    if (u === 'qcc_delta') {
      const part = this.participations.find(p => p.participationId === 'CP00003');
      if (!part) return { success: false, error: 'Participation record not found.' };
      return {
        success: true,
        user: {
          userId: 'USR-C003',
          username: 'qcc_delta',
          role: 'CIRCLE',
          circleId: part.circleId,
          participationId: part.participationId,
          leaderEmployeeId: part.leaderEmployeeId,
          email: 'ahmad.fauzi@adr-group.com',
          circleName: part.circleNameSnapshot
        },
        participation: part
      };
    }

    // Generic match for newly registered circles in current session
    const registeredUsers = getStored<CircleUser[]>(KEYS.USERS, []);
    const match = registeredUsers.find(ru => ru.username.toLowerCase() === u);
    if (match) {
      const part = this.participations.find(p => p.participationId === match.participationId);
      if (part) {
        return { success: true, user: match, participation: part };
      }
    }

    return {
      success: false,
      error: 'Username tidak terdaftar pada sistem AICON 2026.'
    };
  }

  // --- Password Management & Recovery ---
  public updatePassword(username: string, currentPassword: string, newPassword: string): { success: boolean; message: string } {
    const u = username.trim().toLowerCase();
    const customPasswords = getStored<Record<string, string>>(KEYS.PASSWORDS, {});
    const existingPassword = customPasswords[u] || 'circle123';

    if (currentPassword !== existingPassword) {
      return {
        success: false,
        message: 'Password saat ini tidak cocok. Silakan periksa kembali.'
      };
    }

    if (!newPassword || newPassword.length < 6) {
      return {
        success: false,
        message: 'Password baru minimal harus terdiri dari 6 karakter.'
      };
    }

    customPasswords[u] = newPassword;
    setStored(KEYS.PASSWORDS, customPasswords);

    return {
      success: true,
      message: 'Password akun Circle berhasil diperbarui.'
    };
  }

  public resetPasswordToDefault(username: string): { success: boolean; message: string } {
    const u = username.trim().toLowerCase();
    const customPasswords = getStored<Record<string, string>>(KEYS.PASSWORDS, {});
    delete customPasswords[u];
    setStored(KEYS.PASSWORDS, customPasswords);
    return {
      success: true,
      message: 'Password berhasil di-reset ke default konvensi ("circle123").'
    };
  }

  public requestPasswordResetLink(usernameOrEmail: string): { success: boolean; message: string; recoveryEmail?: string } {
    const q = usernameOrEmail.trim().toLowerCase();
    let email = '';
    
    if (q === 'qcc_hpk' || q.includes('andri')) email = 'andri.suseno@adr-group.com';
    else if (q === 'qcc_alpha' || q.includes('hendra')) email = 'hendra.setiawan@adr-group.com';
    else if (q === 'qcc_delta' || q.includes('ahmad')) email = 'ahmad.fauzi@adr-group.com';
    else if (q.includes('@')) email = q;
    else email = `${q}@adr-group.com`;

    return {
      success: true,
      message: `Tautan instruksi pemulihan password telah dikirim ke ${email}. Silakan periksa inbox / spam email Anda.`,
      recoveryEmail: email
    };
  }

  // --- Circle Participation Queries ---
  public getParticipation(participationId: string): CircleParticipation | undefined {
    return this.participations.find(p => p.participationId === participationId);
  }

  public getCircleMaster(circleId: string): CircleMaster | undefined {
    return this.circles.find(c => c.circleId === circleId);
  }

  public getMembers(participationId: string): { member: CircleMember; employee: Employee }[] {
    const list = this.members.filter(m => m.participationId === participationId);
    return list
      .map(m => {
        const emp = this.getEmployeeById(m.employeeId);
        return emp ? { member: m, employee: emp } : null;
      })
      .filter((item): item is { member: CircleMember; employee: Employee } => item !== null)
      .sort((a, b) => {
        if (a.member.memberRole === 'LEADER') return -1;
        if (b.member.memberRole === 'LEADER') return 1;
        return a.employee.namaLengkap.localeCompare(b.employee.namaLengkap);
      });
  }

  public getProject(projectId: string | null): ProjectData | null {
    if (!projectId) return null;
    return this.projects.find(p => p.projectId === projectId) || null;
  }

  public getJudgingAssignment(participationId: string): JudgingAssignment | null {
    return this.judging.find(j => j.participationId === participationId && j.aktif) || null;
  }

  // --- Member Management (PRD Section 15, 18, 62) ---
  public addMember(participationId: string, employeeId: string, addedBy: string): { success: boolean; message: string } {
    const currentMembers = this.members.filter(m => m.participationId === participationId);
    
    // PRD Scenario 02 & Rule: Maximum 12 members
    if (currentMembers.length >= 12) {
      return { success: false, message: 'A Circle can have a maximum of 12 members.' };
    }

    // Verify Employee exists in Master
    const emp = this.getEmployeeById(employeeId);
    if (!emp) {
      return { success: false, message: 'Selected employee does not exist in Employee Master.' };
    }

    // Check duplicate
    if (currentMembers.some(m => m.employeeId === employeeId)) {
      return { success: false, message: `${emp.namaLengkap} is already registered in this Circle.` };
    }

    const newMember: CircleMember = {
      participationId,
      employeeId,
      memberRole: 'MEMBER',
      addedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
      addedBy
    };

    this.members.push(newMember);
    this.save();
    return { success: true, message: `${emp.namaLengkap} successfully added to Circle members.` };
  }

  public removeMember(participationId: string, employeeId: string): { success: boolean; message: string } {
    const currentMembers = this.members.filter(m => m.participationId === participationId);
    const target = currentMembers.find(m => m.employeeId === employeeId);

    if (!target) {
      return { success: false, message: 'Member not found in this Circle.' };
    }

    // PRD Section 18: Leader cannot be removed without transferring leadership
    if (target.memberRole === 'LEADER') {
      return { success: false, message: 'The Circle Leader cannot be removed from the member list.' };
    }

    // PRD Scenario 02 & Rule: Minimum 3 members
    if (currentMembers.length <= 3) {
      return { success: false, message: 'Please maintain at least 3 Circle members. Minimum circle requirement is 3 members.' };
    }

    this.members = this.members.filter(m => !(m.participationId === participationId && m.employeeId === employeeId));
    this.save();
    return { success: true, message: 'Member successfully removed.' };
  }

  // --- Facilitator Update ---
  public setFacilitator(participationId: string, facilitatorEmployeeId: string): { success: boolean; message: string } {
    const emp = this.getEmployeeById(facilitatorEmployeeId);
    if (!emp) {
      return { success: false, message: 'Facilitator must be a valid employee in Employee Master.' };
    }

    const partIndex = this.participations.findIndex(p => p.participationId === participationId);
    if (partIndex === -1) {
      return { success: false, message: 'Participation record not found.' };
    }

    this.participations[partIndex].facilitatorEmployeeId = facilitatorEmployeeId;
    this.participations[partIndex].updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);
    this.save();
    return { success: true, message: `Facilitator updated to ${emp.namaLengkap}.` };
  }

  // --- Project / Risalah Management ---
  public createProject(participationId: string, title: string, theme: string, summary: string): { success: boolean; project?: ProjectData; message: string } {
    const partIndex = this.participations.findIndex(p => p.participationId === participationId);
    if (partIndex === -1) {
      return { success: false, message: 'Participation record not found.' };
    }

    const newProjectId = `PRJ-2026-${String(this.projects.length + 1).padStart(3, '0')}`;
    const newProject: ProjectData = {
      projectId: newProjectId,
      title: title.trim(),
      theme: theme.trim() || 'Operational Continuous Improvement',
      currentStep: 1,
      stepName: 'Step 1: Activity Topic Selection & Target Setting',
      status: 'DRAFT',
      summary: summary.trim(),
      updatedAt: new Date().toISOString().substring(0, 10)
    };

    this.projects.push(newProject);
    this.participations[partIndex].projectId = newProjectId;
    this.participations[partIndex].updatedAt = new Date().toISOString().replace('T', ' ').substring(0, 19);
    this.save();

    return { success: true, project: newProject, message: 'Project initialized successfully.' };
  }

  // --- Registration Engine (PRD Sections 26, 27, 28, 62, 64) ---
  public registerCircle(payload: {
    circleName: string;
    divisi: string;
    subDivisi: string;
    departemen: string;
    leaderEmployeeId: string;
    facilitatorEmployeeId: string;
    memberEmployeeIds: string[]; // should include leader or will auto-include
    username: string;
    email: string;
    password?: string;
  }): { success: boolean; message: string; user?: CircleUser; participation?: CircleParticipation } {
    const {
      circleName,
      divisi,
      subDivisi,
      departemen,
      leaderEmployeeId,
      facilitatorEmployeeId,
      memberEmployeeIds,
      username,
      email
    } = payload;

    // 1. Validate Circle Name
    if (!circleName || !circleName.trim()) {
      return { success: false, message: 'Please complete the required fields. Circle Name is mandatory.' };
    }

    // 2. Validate Organization
    if (!divisi || !subDivisi || !departemen) {
      return { success: false, message: 'Please select Division, Sub Division, and Department.' };
    }

    // 3. Validate Leader in Employee Master
    const leaderEmp = this.getEmployeeById(leaderEmployeeId);
    if (!leaderEmp) {
      return { success: false, message: 'Selected Leader was not found in Employee Master.' };
    }

    // 4. Validate Facilitator in Employee Master
    const facEmp = this.getEmployeeById(facilitatorEmployeeId);
    if (!facEmp) {
      return { success: false, message: 'Selected Facilitator was not found in Employee Master.' };
    }

    // 5. Ensure Leader is included in Members list & remove duplicates
    const rawMembers = Array.from(new Set([leaderEmployeeId, ...memberEmployeeIds]));

    // 6. Member Count Validation (3 - 12)
    if (rawMembers.length < 3) {
      return { success: false, message: 'Please add at least 3 Circle members.' };
    }
    if (rawMembers.length > 12) {
      return { success: false, message: 'A Circle can have a maximum of 12 members.' };
    }

    // Verify all member IDs
    for (const memId of rawMembers) {
      if (!this.getEmployeeById(memId)) {
        return { success: false, message: `Invalid EmployeeID: ${memId} not found in Employee Master.` };
      }
    }

    // 7. Check Duplicate Active Participation for Convention (PRD Section 29)
    const existingCircle = this.circles.find(c => c.circleName.toLowerCase() === circleName.trim().toLowerCase());
    if (existingCircle) {
      const activePart = this.participations.find(
        p => p.circleId === existingCircle.circleId && p.conventionId === ACTIVE_CONVENTION.conventionId && p.status === 'ACTIVE'
      );
      if (activePart) {
        return { success: false, message: `An active participation for Circle "${circleName}" already exists in ${ACTIVE_CONVENTION.conventionId}.` };
      }
    }

    // 8. Generate System IDs
    const circleCount = this.circles.length + 1;
    const newCircleId = existingCircle ? existingCircle.circleId : `C${String(circleCount).padStart(3, '0')}`;
    const participationCount = this.participations.length + 1;
    const newParticipationId = `CP${String(participationCount).padStart(5, '0')}`;
    const nowTimestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
    const actorUserId = `USR-${newCircleId}`;

    // 9. Write Circle Master (if new)
    if (!existingCircle) {
      const newCircleMaster: CircleMaster = {
        circleId: newCircleId,
        circleName: circleName.trim(),
        createdAt: nowTimestamp,
        createdBy: actorUserId
      };
      this.circles.push(newCircleMaster);
    }

    // 10. Write Circle Participation
    const newParticipation: CircleParticipation = {
      participationId: newParticipationId,
      conventionId: ACTIVE_CONVENTION.conventionId,
      circleId: newCircleId,
      circleNameSnapshot: circleName.trim(),
      divisi,
      subDivisi,
      departemen,
      leaderEmployeeId,
      facilitatorEmployeeId,
      projectId: null,
      classification: null, // Pending committee classification
      status: 'ACTIVE',
      registrationSequence: participationCount,
      createdAt: nowTimestamp,
      createdBy: actorUserId,
      updatedAt: nowTimestamp,
      updatedBy: actorUserId
    };
    this.participations.push(newParticipation);

    // 11. Write Members (Leader as LEADER, others as MEMBER)
    rawMembers.forEach(empId => {
      const role: 'LEADER' | 'MEMBER' = empId === leaderEmployeeId ? 'LEADER' : 'MEMBER';
      this.members.push({
        participationId: newParticipationId,
        employeeId: empId,
        memberRole: role,
        addedAt: nowTimestamp,
        addedBy: actorUserId
      });
    });

    // 12. Create and Store User Account
    const newUser: CircleUser = {
      userId: actorUserId,
      username: username.trim() || `circle_${newCircleId.toLowerCase()}`,
      role: 'CIRCLE',
      circleId: newCircleId,
      participationId: newParticipationId,
      leaderEmployeeId,
      email: email.trim() || `${username.trim()}@adr-group.com`,
      circleName: circleName.trim()
    };

    const registeredUsers = getStored<CircleUser[]>(KEYS.USERS, []);
    registeredUsers.push(newUser);
    setStored(KEYS.USERS, registeredUsers);

    // Save all to localStorage
    this.save();

    return {
      success: true,
      message: 'Circle registered successfully. Platform access provisioned with CIRCLE role.',
      user: newUser,
      participation: newParticipation
    };
  }

  // Reset to default seed
  public resetToDefaultSeed(): void {
    localStorage.removeItem(KEYS.CIRCLES);
    localStorage.removeItem(KEYS.PARTICIPATIONS);
    localStorage.removeItem(KEYS.MEMBERS);
    localStorage.removeItem(KEYS.PROJECTS);
    localStorage.removeItem(KEYS.JUDGING);
    localStorage.removeItem(KEYS.USERS);
    this.circles = INITIAL_CIRCLES;
    this.participations = INITIAL_PARTICIPATIONS;
    this.members = INITIAL_MEMBERS;
    this.projects = INITIAL_PROJECTS;
    this.judging = INITIAL_JUDGING;
    this.save();
  }
}

export const circleService = new CircleServiceEngine();

export interface Employee {
  employeeId: string;
  nip: string; // Source header "N I P"
  namaLengkap: string;
  namaPanggilan: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  jabatan?: string;
  levelJabatan?: 'Operator' | 'Sub Seksi' | 'Seksi' | 'Departemen' | string;
  lokasi?: string;
  picUnit?: string;
}

export interface QccPeriodConfig {
  periodId: string;
  periodName: string;
  seasonYear: number;
  status: 'OPEN' | 'CLOSED';
  startDate?: string;
  endDate?: string;
}

export interface CircleMaster {
  circleId: string;
  circleName: string;
  createdAt: string;
  createdBy: string;
}

export interface ConventionMaster {
  conventionId: string;
  conventionName: string;
  year: number;
  status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED';
  createdAt: string;
}

export type CircleStatus = 'ACTIVE' | 'INACTIVE' | 'COMPLETED';
export type ClassificationType = 'Technical' | 'Non-Technical' | null;
export type MemberRole = 'LEADER' | 'MEMBER';

export interface CircleParticipation {
  participationId: string;
  conventionId: string;
  circleId: string;
  circleNameSnapshot: string;
  periode?: 'Periode 1' | 'Periode 2' | string;
  program?: 'QCC' | 'QCP' | string;
  contactPhone?: string;
  facilitatorPhone?: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  leaderEmployeeId: string;
  facilitatorEmployeeId: string;
  projectId: string | null;
  classification: ClassificationType;
  status: CircleStatus;
  registrationSequence: number;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CircleMember {
  participationId: string;
  employeeId: string;
  memberRole: MemberRole;
  addedAt: string;
  addedBy: string;
}

export interface JudgingAssignment {
  participationId: string;
  hari: string;
  tanggal: string;
  stream: string;
  urutan: number;
  aktif: boolean;
  room?: string;
  sessionTime?: string;
}

export interface ProjectData {
  projectId: string;
  title: string;
  currentStep: number; // 1-8 PDCA
  stepName: string;
  status: 'NOT_STARTED' | 'DRAFT' | 'IN_PROGRESS' | 'SUBMITTED' | 'APPROVED';
  summary: string;
  theme: string;
  targetSaving?: string;
  updatedAt: string;
}

export type AppUserRole = 'CIRCLE' | 'FACILITATOR' | 'COMMITTEE';

export interface CircleUser {
  userId: string;
  username: string;
  role: AppUserRole;
  circleId: string;
  participationId: string;
  leaderEmployeeId: string;
  email: string;
  circleName: string;
  picUnit?: string;
  lokasi?: string;
  loginSessionId?: string;
}

export interface OrganizationStructure {
  divisi: string;
  subDivisiList: {
    subDivisi: string;
    departemenList: string[];
  }[];
}

// src/utils/facilitatorMonitoring.ts
// Pure, read-only aggregation, filtering, and sorting for the
// Business Unit Committee Dashboard -> Monitoring Facilitator section.
// Strictly reads from existing Circle & Facilitator assignments without mutating source data.

import type { GasReviewerCircleItem } from '../services/gasApi';
import type { HcQccSettings } from '../types/hcSettings';
import {
  type CircleHealthStatus,
  evaluateCircleHealth
} from '../components/committee/circleHealthUtils';
import { calculateAverageProgressPct } from './risalahDocumentVersioning';
import {
  STATUS_ATTENTION_PRIORITY,
  resolveCircleFacilitatorRef,
  sortCirclesByAttentionPriority
} from './unitMonitoringFilter';

export type FacilitatorSortBy =
  | 'status_priority'
  | 'avg_progress_desc'
  | 'avg_progress_asc';

export interface FacilitatorMonitoringSummary {
  /** Canonical relational Facilitator ID (e.g. "id:EMP-FAC-01"). */
  facilitatorKey: string;
  /** Raw Facilitator employeeId from existing relation (if available). */
  employeeId: string;
  /** Facilitator full display name. */
  facilitatorName: string;
  /** Primary display label for Departemen column (comma-joined if spanning multiple). */
  departmentLabel: string;
  /** Deduplicated list of departments linked to this Facilitator (for exact filter matching). */
  departments: string[];
  /** Total number of Circles assigned to this Facilitator in current scope/period. */
  totalCircles: number;
  /** Average Facilitator-approved 8-Step progress across all mentored Circles (0..100). */
  avgProgressPct: number;
  /** Number of mentored Circles with status SELESAI. */
  completedCount: number;
  /** Number of mentored Circles with status ON_TRACK. */
  onTrackCount: number;
  /** Number of mentored Circles with status TERLAMBAT. */
  delayedCount: number;
  /** Completion percentage: (completedCount / totalCircles) * 100 rounded to 1 decimal. */
  completionPct: number;
  /** Overall mentoring status strictly following priority: TERLAMBAT -> ON_TRACK -> SELESAI. */
  status: CircleHealthStatus;
  /** Indonesian display label for Status Pendampingan. */
  statusLabel: string;
  /** Badge classes consistent with Monitoring Circle status badges. */
  statusBadgeCls: string;
  /** Mentored Circles sorted by Terlambat -> On Track -> Selesai (progress descending). */
  circles: GasReviewerCircleItem[];
}

export interface FacilitatorFilterParams {
  searchQuery: string;
  departmentFilter: string;
  statusFilter: 'ALL' | CircleHealthStatus;
  sortBy: FacilitatorSortBy;
}

const STATUS_META: Record<
  CircleHealthStatus,
  { label: string; badgeCls: string }
> = {
  TERLAMBAT: {
    label: 'Terlambat',
    badgeCls: 'bg-[#FDECEF] text-[#DC4C5A] border-[#F8C6CE]'
  },
  ON_TRACK: {
    label: 'On Track',
    badgeCls: 'bg-[#F3E8FF] text-[#6B21A8] border-[#D8B4FE]'
  },
  SELESAI: {
    label: 'Selesai',
    badgeCls: 'bg-[#E8F8F0] text-[#16A36A] border-[#BCEAD5]'
  }
};

/**
 * Resolves a Facilitator's overall mentoring status from their mentored Circles
 * using strict priority: TERLAMBAT -> ON_TRACK -> SELESAI.
 */
export function resolveFacilitatorMentoringStatus(
  delayedCount: number,
  onTrackCount: number
): CircleHealthStatus {
  if (delayedCount > 0) return 'TERLAMBAT';
  if (onTrackCount > 0) return 'ON_TRACK';
  return 'SELESAI';
}

/**
 * Aggregates existing scoped Circles into read-only Facilitator monitoring summaries.
 * Never creates dummy Facilitators or mutates input Circles.
 */
export function buildFacilitatorMonitoringSummaries(
  scopedCircles: GasReviewerCircleItem[],
  hcSettings: HcQccSettings,
  referenceDate?: Date
): FacilitatorMonitoringSummary[] {
  const groups = new Map<
    string,
    {
      facilitatorKey: string;
      employeeId: string;
      facilitatorName: string;
      empDepartment: string;
      circles: GasReviewerCircleItem[];
    }
  >();

  for (const circle of scopedCircles) {
    const ref = resolveCircleFacilitatorRef(circle);
    if (!ref) continue;

    const rawEmpId = String(
      circle.facilitatorEmployee?.employeeId ||
        circle.participation.facilitatorEmployeeId ||
        ''
    ).trim();
    const empDept = String(circle.facilitatorEmployee?.departemen || '').trim();

    const existing = groups.get(ref.id);
    if (!existing) {
      groups.set(ref.id, {
        facilitatorKey: ref.id,
        employeeId: rawEmpId,
        facilitatorName: ref.name,
        empDepartment: empDept,
        circles: [circle]
      });
    } else {
      existing.circles.push(circle);
      if (
        circle.facilitatorEmployee?.namaLengkap &&
        existing.facilitatorName !== circle.facilitatorEmployee.namaLengkap.trim()
      ) {
        existing.facilitatorName = circle.facilitatorEmployee.namaLengkap.trim();
      }
      if (!existing.empDepartment && empDept) {
        existing.empDepartment = empDept;
      }
      if (!existing.employeeId && rawEmpId) {
        existing.employeeId = rawEmpId;
      }
    }
  }

  const summaries: FacilitatorMonitoringSummary[] = [];

  for (const group of groups.values()) {
    const sortedCircles = sortCirclesByAttentionPriority(
      group.circles,
      hcSettings,
      referenceDate
    );

    let completedCount = 0;
    let onTrackCount = 0;
    let delayedCount = 0;
    const progressValues: number[] = [];
    const deptSet = new Set<string>();

    if (group.empDepartment) {
      deptSet.add(group.empDepartment);
    }

    for (const c of sortedCircles) {
      const h = evaluateCircleHealth(c, hcSettings, referenceDate);
      progressValues.push(h.progressPct);
      if (h.status === 'SELESAI') completedCount += 1;
      else if (h.status === 'ON_TRACK') onTrackCount += 1;
      else delayedCount += 1;

      const circleDept = String(c.participation.departemen || '').trim();
      if (circleDept) deptSet.add(circleDept);
    }

    const totalCircles = sortedCircles.length;
    const avgProgressPct = calculateAverageProgressPct(progressValues);
    const completionPct =
      totalCircles > 0
        ? Math.round((completedCount / totalCircles) * 1000) / 10
        : 0;
    const status = resolveFacilitatorMentoringStatus(delayedCount, onTrackCount);
    const departments = Array.from(deptSet).sort((a, b) => a.localeCompare(b, 'id-ID'));

    // Display Facilitator's own department if available; otherwise mentored Circles' unique departments
    const departmentLabel = group.empDepartment
      ? group.empDepartment
      : departments.length > 0
      ? departments.join(', ')
      : '-';

    summaries.push({
      facilitatorKey: group.facilitatorKey,
      employeeId: group.employeeId,
      facilitatorName: group.facilitatorName,
      departmentLabel,
      departments,
      totalCircles,
      avgProgressPct,
      completedCount,
      onTrackCount,
      delayedCount,
      completionPct,
      status,
      statusLabel: STATUS_META[status].label,
      statusBadgeCls: STATUS_META[status].badgeCls,
      circles: sortedCircles
    });
  }

  return sortFacilitatorSummariesByStatusPriority(summaries);
}

/**
 * Sorts Facilitator summaries strictly by mentoring status priority:
 * 1. TERLAMBAT
 * 2. ON_TRACK
 * 3. SELESAI
 * Preserves the exact relative order from existing data when two Facilitators share the same status
 * (never introduces arbitrary tie-breaking by name or ID).
 */
export function sortFacilitatorSummariesByStatusPriority(
  summaries: FacilitatorMonitoringSummary[]
): FacilitatorMonitoringSummary[] {
  return summaries
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const statusDiff =
        STATUS_ATTENTION_PRIORITY[a.item.status] - STATUS_ATTENTION_PRIORITY[b.item.status];
      if (statusDiff !== 0) return statusDiff;
      return a.originalIndex - b.originalIndex;
    })
    .map(entry => entry.item);
}

/**
 * Extracts unique Department names available across Facilitator summaries for the dropdown filter.
 */
export function extractFacilitatorDepartments(
  summaries: FacilitatorMonitoringSummary[]
): string[] {
  const set = new Set<string>();
  for (const s of summaries) {
    for (const d of s.departments) {
      if (d) set.add(d);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID'));
}

/**
 * Sorts Facilitator summaries without mutating the source array.
 */
export function sortFacilitatorSummaries(
  summaries: FacilitatorMonitoringSummary[],
  sortBy: FacilitatorSortBy
): FacilitatorMonitoringSummary[] {
  if (sortBy === 'status_priority') {
    return sortFacilitatorSummariesByStatusPriority(summaries);
  }

  return [...summaries].sort((a, b) => {
    if (sortBy === 'avg_progress_desc') {
      const progDiff = b.avgProgressPct - a.avgProgressPct;
      if (progDiff !== 0) return progDiff;
      return STATUS_ATTENTION_PRIORITY[a.status] - STATUS_ATTENTION_PRIORITY[b.status];
    }

    // avg_progress_asc
    const progDiff = a.avgProgressPct - b.avgProgressPct;
    if (progDiff !== 0) return progDiff;
    return STATUS_ATTENTION_PRIORITY[a.status] - STATUS_ATTENTION_PRIORITY[b.status];
  });
}

/**
 * Applies AND filtering (Search by Facilitator Name + Departemen + Status Pendampingan)
 * and sorting across Facilitator monitoring summaries.
 */
export function filterAndSortFacilitatorSummaries(
  summaries: FacilitatorMonitoringSummary[],
  params: FacilitatorFilterParams
): FacilitatorMonitoringSummary[] {
  const { searchQuery, departmentFilter, statusFilter, sortBy } = params;
  const q = searchQuery.trim().toLowerCase();

  const filtered = summaries.filter(item => {
    if (departmentFilter !== 'ALL' && !item.departments.includes(departmentFilter)) {
      return false;
    }
    if (statusFilter !== 'ALL' && item.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    return (
      item.facilitatorName.toLowerCase().includes(q) ||
      item.employeeId.toLowerCase().includes(q)
    );
  });

  return sortFacilitatorSummaries(filtered, sortBy);
}

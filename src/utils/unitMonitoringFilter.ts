// src/utils/unitMonitoringFilter.ts
// Relational Facilitator resolution and integrated AND filtering
// strictly for Business Unit Committee -> Monitoring Circle.

import type { GasReviewerCircleItem } from '../services/gasApi';
import type { HcQccSettings } from '../types/hcSettings';
import {
  type CircleHealthStatus,
  evaluateCircleHealth
} from '../components/committee/circleHealthUtils';

export interface FacilitatorFilterOption {
  /** Canonical relational identifier (e.g. "id:EMP-FAC-01"), never plain display-name matching when ID exists. */
  id: string;
  /** Assigned Facilitator display name shown on card & dropdown. */
  name: string;
}

export type UnitMonitoringSortBy =
  | 'status_priority'
  | 'progress_desc'
  | 'progress_asc'
  | 'name_asc'
  | 'id_asc';

/**
 * Display-layer attention priority for Business Unit Committee Monitoring Progres:
 * 1. TERLAMBAT (top)
 * 2. ON_TRACK (middle)
 * 3. SELESAI (bottom)
 */
export const STATUS_ATTENTION_PRIORITY: Record<CircleHealthStatus, number> = {
  TERLAMBAT: 0,
  ON_TRACK: 1,
  SELESAI: 2
};

/**
 * Display-layer comparator:
 * - Primary: Status priority (TERLAMBAT -> ON_TRACK -> SELESAI)
 * - Secondary (within same status): 8-Step approved progress highest to lowest
 * - Tertiary (deterministic tie-breaker): Circle Name A-Z
 */
export function compareCirclesByAttentionPriority(
  a: GasReviewerCircleItem,
  b: GasReviewerCircleItem,
  hcSettings: HcQccSettings,
  referenceDate?: Date
): number {
  const healthA = evaluateCircleHealth(a, hcSettings, referenceDate);
  const healthB = evaluateCircleHealth(b, hcSettings, referenceDate);

  const priorityDiff =
    STATUS_ATTENTION_PRIORITY[healthA.status] - STATUS_ATTENTION_PRIORITY[healthB.status];
  if (priorityDiff !== 0) {
    return priorityDiff;
  }

  const progressDiff = healthB.progressPct - healthA.progressPct;
  if (progressDiff !== 0) {
    return progressDiff;
  }

  return String(a.participation.circleNameSnapshot || '').localeCompare(
    String(b.participation.circleNameSnapshot || ''),
    'id-ID'
  );
}

/**
 * Returns a new array sorted by attention priority (Terlambat -> On Track -> Selesai,
 * highest to lowest 8-Step progress within each status) without mutating the source array.
 */
export function sortCirclesByAttentionPriority(
  circles: GasReviewerCircleItem[],
  hcSettings: HcQccSettings,
  referenceDate?: Date
): GasReviewerCircleItem[] {
  return [...circles].sort((a, b) =>
    compareCirclesByAttentionPriority(a, b, hcSettings, referenceDate)
  );
}

export interface UnitMonitoringFilterParams {
  searchQuery: string;
  departmentFilter: string;
  facilitatorFilter: string;
  statusFilter: 'ALL' | CircleHealthStatus;
  sortBy: UnitMonitoringSortBy;
  hcSettings: HcQccSettings;
  referenceDate?: Date;
}

/**
 * Resolves the assigned Facilitator's canonical relational ID and display name
 * directly from the Circle's existing Facilitator relation without mutating source data.
 */
export function resolveCircleFacilitatorRef(
  circle: GasReviewerCircleItem
): FacilitatorFilterOption | null {
  const rawEmployeeId = String(
    circle.facilitatorEmployee?.employeeId ||
      circle.participation.facilitatorEmployeeId ||
      ''
  ).trim();

  const rawDisplayName = String(
    circle.facilitatorEmployee?.namaLengkap ||
      circle.facilitatorEmployee?.namaPanggilan ||
      circle.participation.facilitatorEmployeeId ||
      ''
  ).trim();

  if (!rawEmployeeId && !rawDisplayName) {
    return null;
  }

  const canonicalId = rawEmployeeId
    ? `id:${rawEmployeeId.toUpperCase()}`
    : `name:${rawDisplayName.toLowerCase()}`;

  return {
    id: canonicalId,
    name: rawDisplayName || rawEmployeeId
  };
}

/**
 * Extracts a deduplicated, alphabetically sorted list of unique Facilitators
 * assigned across the provided Circle dataset.
 */
export function extractUniqueFacilitatorOptions(
  circles: GasReviewerCircleItem[]
): FacilitatorFilterOption[] {
  const byId = new Map<string, FacilitatorFilterOption>();

  for (const circle of circles) {
    const ref = resolveCircleFacilitatorRef(circle);
    if (!ref) continue;

    const existing = byId.get(ref.id);
    if (!existing) {
      byId.set(ref.id, ref);
    } else if (
      circle.facilitatorEmployee?.namaLengkap &&
      existing.name !== circle.facilitatorEmployee.namaLengkap
    ) {
      // Prefer full name when an employee record is populated on any Circle for this Facilitator
      byId.set(ref.id, { id: ref.id, name: circle.facilitatorEmployee.namaLengkap.trim() });
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'id-ID'));
}

/**
 * Applies integrated AND filtering (Search + Departemen + Fasilitator + Status)
 * and sorting against the full Circle dataset (prior to pagination).
 */
export function filterAndSortUnitMonitoringCircles(
  circles: GasReviewerCircleItem[],
  params: UnitMonitoringFilterParams
): GasReviewerCircleItem[] {
  const {
    searchQuery,
    departmentFilter,
    facilitatorFilter,
    statusFilter,
    sortBy,
    hcSettings,
    referenceDate
  } = params;
  const q = searchQuery.trim().toLowerCase();

  const filtered = circles.filter(item => {
    const p = item.participation;

    // 1. Departemen filter (AND)
    if (departmentFilter !== 'ALL' && String(p.departemen || '').trim() !== departmentFilter) {
      return false;
    }

    // 2. Fasilitator filter by canonical relational identifier (AND)
    if (facilitatorFilter !== 'ALL') {
      const facRef = resolveCircleFacilitatorRef(item);
      if (!facRef || facRef.id !== facilitatorFilter) {
        return false;
      }
    }

    // 3. Status filter (AND)
    if (
      statusFilter !== 'ALL' &&
      evaluateCircleHealth(item, hcSettings, referenceDate).status !== statusFilter
    ) {
      return false;
    }

    // 4. Search query — preserves Circle Name, Circle ID, Departemen, Leader matching (AND)
    if (!q) return true;
    return (
      String(p.circleNameSnapshot || '').toLowerCase().includes(q) ||
      String(p.circleId || '').toLowerCase().includes(q) ||
      String(p.departemen || '').toLowerCase().includes(q) ||
      String(item.leaderEmployee?.namaLengkap || '').toLowerCase().includes(q)
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'status_priority') {
      return compareCirclesByAttentionPriority(a, b, hcSettings, referenceDate);
    }
    if (sortBy === 'progress_desc') {
      return (
        evaluateCircleHealth(b, hcSettings, referenceDate).progressPct -
        evaluateCircleHealth(a, hcSettings, referenceDate).progressPct
      );
    }
    if (sortBy === 'progress_asc') {
      return (
        evaluateCircleHealth(a, hcSettings, referenceDate).progressPct -
        evaluateCircleHealth(b, hcSettings, referenceDate).progressPct
      );
    }
    if (sortBy === 'name_asc') {
      return String(a.participation.circleNameSnapshot || '').localeCompare(
        String(b.participation.circleNameSnapshot || '')
      );
    }
    return String(a.participation.circleId || '').localeCompare(
      String(b.participation.circleId || '')
    );
  });
}

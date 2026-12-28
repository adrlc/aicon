// src/types/guidedTour.ts
// Shared TypeScript contracts for AICON 2027 First-Time Guided Tour (Client + Server)
// including isolated Developer-Only Development Replay Mode contracts.

export type GuidedTourWorkspaceId =
  | 'circle'
  | 'facilitator'
  | 'business_unit_committee'
  | 'central_committee_hc';

export type GuidedTourStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Skipped'
  | 'Completed';

export type GuidedTourPersistableStatus = 'In Progress' | 'Skipped' | 'Completed';

export type GuidedTourPlacement = 'right' | 'left' | 'bottom' | 'top' | 'auto';

export type GuidedTourMode = 'first_time' | 'manual_replay';

export interface GuidedTourStepConfig {
  step_id: string;
  order: number;
  target: string;
  title: string;
  description: string;
  placement: GuidedTourPlacement;
  active: boolean;
}

export interface GuidedTourWorkspaceConfig {
  workspace_id: GuidedTourWorkspaceId;
  tour_version: string;
  active: boolean;
  steps: GuidedTourStepConfig[];
}

export interface GuidedTourOnboardingRecord {
  id: string;
  user_id: string;
  workspace_id: GuidedTourWorkspaceId;
  tour_version: string;
  status: GuidedTourStatus;
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  updated_at: string;
}

export const GUIDED_TOUR_RESET_COMMAND = 'RESET GUIDED TOUR — ALL WORKSPACES' as const;

export interface GuidedTourDevReplayWorkspaceStatus {
  workspace_id: GuidedTourWorkspaceId;
  tour_version: string;
  status: GuidedTourStatus;
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  updated_at: string;
}

export interface GuidedTourDevReplayOverview {
  active: boolean;
  developer_id: string;
  replay_cycle_id: string | null;
  activated_at: string | null;
  reset_count: number;
  tour_version: string;
  workspaces: Record<GuidedTourWorkspaceId, GuidedTourDevReplayWorkspaceStatus>;
}

export const VALID_GUIDED_TOUR_WORKSPACES: readonly GuidedTourWorkspaceId[] = [
  'circle',
  'facilitator',
  'business_unit_committee',
  'central_committee_hc'
] as const;

export const VALID_GUIDED_TOUR_PERSISTABLE_STATUSES: readonly GuidedTourPersistableStatus[] = [
  'In Progress',
  'Skipped',
  'Completed'
] as const;

export function isValidGuidedTourWorkspaceId(value: unknown): value is GuidedTourWorkspaceId {
  return (
    typeof value === 'string' &&
    (VALID_GUIDED_TOUR_WORKSPACES as readonly string[]).includes(value)
  );
}

export function isValidGuidedTourPersistableStatus(
  value: unknown
): value is GuidedTourPersistableStatus {
  return (
    typeof value === 'string' &&
    (VALID_GUIDED_TOUR_PERSISTABLE_STATUSES as readonly string[]).includes(value)
  );
}

export function isValidTourVersion(value: unknown): value is string {
  return typeof value === 'string' && /^v\d+\.\d+(?:\.\d+)?$/.test(value.trim());
}

/**
 * Validates the explicit Developer Reset instruction required to activate Development Replay Mode.
 * Accepts canonical em-dash or standard hyphenated form after normalizing whitespace.
 */
export function isValidGuidedTourResetCommand(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const normalized = value.replace(/\s+/g, ' ').trim();
  return (
    normalized === GUIDED_TOUR_RESET_COMMAND ||
    normalized === 'RESET GUIDED TOUR - ALL WORKSPACES' ||
    normalized === 'RESET GUIDED TOUR -- ALL WORKSPACES'
  );
}

// src/types/faq.ts
// Shared types and runtime validators for AICON 2027 Role-Based FAQ System (Panduan Pengguna).

import type { GuidedTourWorkspaceId } from './guidedTour';

export type FaqWorkspaceId = GuidedTourWorkspaceId;

export type FaqQuestionType = 'How-to' | 'Troubleshooting' | 'Information';

export type FaqStatus = 'Draft' | 'Review' | 'Published' | 'Archived';

export type FaqGovernanceRole = 'faq_admin' | 'content_reviewer' | 'publisher';

export interface FaqMediaReference {
  id: string;
  media_type: 'image' | 'video';
  url: string;
  alt: string;
  caption?: string;
}

export interface FaqCategory {
  id: string;
  workspace_id: FaqWorkspaceId;
  name: string;
  description: string;
  display_order: number;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
}

export interface FaqWorkspaceMapping {
  id: string;
  faq_id: string;
  workspace_id: FaqWorkspaceId;
  category_id: string;
  category_name?: string;
  display_order: number;
  active: boolean;
}

export interface FaqVersionRecord {
  id: string;
  faq_id: string;
  version_number: string;
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  search_keywords: string[];
  synonyms: string[];
  tags: string[];
  media: FaqMediaReference[];
  status: FaqStatus;
  editor: string;
  reviewer: string | null;
  publisher: string | null;
  change_summary: string;
  change_type?: string;
  affected_workspaces?: FaqWorkspaceId[];
  created_at: string;
  reviewed_at: string | null;
  published_at: string | null;
}

/** Public-to-workspace Published FAQ item returned to authenticated workspace users */
export interface WorkspaceFaqItem {
  id: string;
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  tags: string[];
  media: FaqMediaReference[];
  workspace_id: FaqWorkspaceId;
  category_id: string;
  category_name: string;
  display_order: number;
  content_version: string;
  last_reviewed_at: string | null;
  source_reference: string;
  relevance_score?: number;
}

/** Full FAQ record returned strictly to authorized Developer FAQ Management sessions */
export interface ManagedFaqRecord {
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
  created_at: string;
  updated_at: string;
  mappings: FaqWorkspaceMapping[];
}

export interface WorkspaceFaqQueryResponse {
  workspace_id: FaqWorkspaceId;
  query: string;
  selected_category_id: string | null;
  is_search_mode: boolean;
  total_results: number;
  categories: FaqCategory[];
  items: WorkspaceFaqItem[];
  can_manage_faq: boolean;
  governance_roles: FaqGovernanceRole[];
}

export interface FaqDeveloperAuthStatus {
  configured: boolean;
  mode: 'env' | 'database' | 'unconfigured';
  authenticated: boolean;
  developerId?: string;
  developerName?: string;
}

export interface FaqDeveloperSession {
  token: string;
  developerId: string;
  developerName: string;
  expiresAt: number;
}

export const VALID_FAQ_QUESTION_TYPES: readonly FaqQuestionType[] = [
  'How-to',
  'Troubleshooting',
  'Information'
] as const;

export const VALID_FAQ_STATUSES: readonly FaqStatus[] = [
  'Draft',
  'Review',
  'Published',
  'Archived'
] as const;

export const FAQ_WORKSPACE_LABELS: Record<FaqWorkspaceId, string> = {
  circle: 'Circle Workspace',
  facilitator: 'Facilitator Workspace',
  business_unit_committee: 'Business Unit Committee',
  central_committee_hc: 'Central Committee - HC'
};

export function isValidFaqQuestionType(val: unknown): val is FaqQuestionType {
  return (
    typeof val === 'string' &&
    (VALID_FAQ_QUESTION_TYPES as readonly string[]).includes(val)
  );
}

export function isValidFaqStatus(val: unknown): val is FaqStatus {
  return typeof val === 'string' && (VALID_FAQ_STATUSES as readonly string[]).includes(val);
}

/**
 * Global Answer Standard Rule:
 * Blocks forbidden "Hasil yang diharapkan" / "Expected Result" / "Output yang diharapkan"
 * headings or labels from appearing in any FAQ answer.
 */
const FORBIDDEN_EXPECTED_RESULT_PATTERNS: RegExp[] = [
  /(?:^|\n)\s*(?:#{1,6}\s*|\*\*\s*)?hasil\s+yang\s+diharapkan\b/i,
  /(?:^|\n)\s*(?:#{1,6}\s*|\*\*\s*)?expected\s+results?\b/i,
  /(?:^|\n)\s*(?:#{1,6}\s*|\*\*\s*)?output\s+yang\s+diharapkan\b/i,
  /(?:^|\n)\s*(?:#{1,6}\s*|\*\*\s*)?hasil\s+yang\s+diinginkan\b/i
];

export function containsForbiddenExpectedResultSection(answer: string): boolean {
  const normalized = String(answer || '').replace(/\r\n/g, '\n');
  return FORBIDDEN_EXPECTED_RESULT_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * Validates that a hyperlink or media URL uses an explicitly safe protocol.
 * Blocks javascript:, data:, vbscript:, file:, and malformed URLs.
 */
export function isSafeHttpOrRelativeUrl(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return !/[\u0000-\u001F\s]/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

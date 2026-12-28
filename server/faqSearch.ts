// server/faqSearch.ts
// Weighted relevance search engine for AICON 2027 Role-Based FAQ System.
// Supports case-insensitive search, partial word matching, multi-word & phrase matching,
// manageable Search Keywords, Synonyms, Tags, Answer body indexing, slight typo tolerance,
// and minimum relevance threshold so irrelevant items never pollute search results.

import type { FaqMediaReference, FaqQuestionType, FaqWorkspaceId, WorkspaceFaqItem } from '../src/types/faq.ts';

export interface SearchableFaqCandidate {
  id: string;
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  search_keywords: string[];
  synonyms: string[];
  tags: string[];
  media: FaqMediaReference[];
  workspace_id: FaqWorkspaceId;
  category_id: string;
  category_name: string;
  display_order: number;
  content_version: string;
  last_reviewed_at: string | null;
  source_reference: string;
}

// Conceptual starting weights aligned with Section 6.5 (normalized 0..1 scale)
const WEIGHT_QUESTION = 0.5;
const WEIGHT_KEYWORDS_SYNONYMS = 0.25;
const WEIGHT_TAGS = 0.15;
const WEIGHT_ANSWER = 0.1;

// Minimum relevance threshold (Section 6.5) — tuned so weak/unrelated hits return Empty State
export const MIN_FAQ_RELEVANCE_THRESHOLD = 0.14;

// Common Indonesian conversational stop words that should not dominate short-question matching
const INDONESIAN_STOP_WORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'untuk',
  'pada',
  'dengan',
  'ini',
  'itu',
  'atau',
  'adalah',
  'apa',
  'apakah',
  'bagaimana',
  'kenapa',
  'mengapa',
  'cara',
  'saya',
  'kami',
  'anda',
  'tidak',
  'bisa',
  'dapat',
  'sudah',
  'belum',
  'ada',
  'jika',
  'bila',
  'saat',
  'ketika',
  'dalam',
  'oleh',
  'agar',
  'akan',
  'masih',
  'harus',
  'ingin',
  'mau',
  'nya',
  'di',
  'ke'
]);

export function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeQuery(rawQuery: string): {
  normalizedPhrase: string;
  allTokens: string[];
  meaningfulTokens: string[];
} {
  const normalizedPhrase = normalizeSearchText(rawQuery);
  const allTokens = normalizedPhrase
    .split(' ')
    .map(t => t.trim())
    .filter(t => t.length >= 2);
  const meaningful = allTokens.filter(t => !INDONESIAN_STOP_WORDS.has(t));
  return {
    normalizedPhrase,
    allTokens,
    meaningfulTokens: meaningful.length > 0 ? meaningful : allTokens
  };
}

/** Bounded Damerau-Levenshtein distance <= 1 (1 insertion, deletion, substitution, or adjacent transposition) */
function isWithinEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length < 5 || b.length < 5) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      edits++;
      if (edits > 1) return false;
      if (
        a.length === b.length &&
        i + 1 < a.length &&
        a[i] === b[j + 1] &&
        a[i + 1] === b[j]
      ) {
        // Adjacent transposition counts as 1 edit (e.g. "abstark" <-> "abstrak")
        i += 2;
        j += 2;
      } else if (a.length > b.length) {
        i++;
      } else if (b.length > a.length) {
        j++;
      } else {
        i++;
        j++;
      }
    }
  }
  if (i < a.length || j < b.length) edits++;
  return edits <= 1;
}

/**
 * Scores how well a query matches a single normalized text field (returns 0..1).
 * Supports exact phrase match, full token match, partial prefix/substring match,
 * and 1-character typo tolerance for longer terms.
 */
function scoreFieldMatch(
  fieldNormalized: string,
  fieldTokens: string[],
  queryPhrase: string,
  queryTokens: string[]
): number {
  if (!fieldNormalized || queryTokens.length === 0) return 0;

  // Exact full phrase match gets top score
  if (queryPhrase.length >= 3 && fieldNormalized === queryPhrase) {
    return 1.0;
  }

  let phraseBonus = 0;
  if (queryPhrase.length >= 4 && fieldNormalized.includes(queryPhrase)) {
    phraseBonus = 0.32;
  }

  let matchedWeight = 0;
  for (const qToken of queryTokens) {
    let bestTokenScore = 0;
    for (const fToken of fieldTokens) {
      if (fToken === qToken) {
        bestTokenScore = 1.0;
        break;
      }
      if (qToken.length >= 3 && (fToken.startsWith(qToken) || qToken.startsWith(fToken))) {
        bestTokenScore = Math.max(bestTokenScore, 0.85);
      } else if (qToken.length >= 4 && (fToken.includes(qToken) || qToken.includes(fToken))) {
        bestTokenScore = Math.max(bestTokenScore, 0.72);
      } else if (isWithinEditDistanceOne(qToken, fToken)) {
        bestTokenScore = Math.max(bestTokenScore, 0.7);
      }
    }
    matchedWeight += bestTokenScore;
  }

  const tokenCoverage = matchedWeight / queryTokens.length;
  return Math.min(1.0, tokenCoverage * 0.85 + phraseBonus);
}

function scoreStringList(
  entries: string[],
  queryPhrase: string,
  queryTokens: string[]
): number {
  if (!entries || entries.length === 0 || queryTokens.length === 0) return 0;

  let bestSingleEntry = 0;
  const combinedNorm = normalizeSearchText(entries.join(' '));
  const combinedTokens = combinedNorm.split(' ').filter(t => t.length >= 2);

  for (const entry of entries) {
    const norm = normalizeSearchText(entry);
    if (!norm) continue;
    const tokens = norm.split(' ').filter(t => t.length >= 2);
    const s = scoreFieldMatch(norm, tokens, queryPhrase, queryTokens);
    if (s > bestSingleEntry) bestSingleEntry = s;
  }

  const combinedScore = scoreFieldMatch(combinedNorm, combinedTokens, queryPhrase, queryTokens);
  return Math.max(bestSingleEntry, combinedScore);
}

export function computeFaqRelevanceScore(
  candidate: SearchableFaqCandidate,
  rawQuery: string
): number {
  const { normalizedPhrase, meaningfulTokens, allTokens } = tokenizeQuery(rawQuery);
  if (!normalizedPhrase || meaningfulTokens.length === 0) return 0;

  const qNorm = normalizeSearchText(candidate.question);
  const qTokens = qNorm.split(' ').filter(t => t.length >= 2);
  const questionScore = scoreFieldMatch(qNorm, qTokens, normalizedPhrase, meaningfulTokens);

  // Also check full conversational phrase against synonyms (e.g. "Kenapa Risalah saya tidak bisa dikirim?")
  const keywordSynonymEntries = [...candidate.search_keywords, ...candidate.synonyms];
  const kwSynScore = Math.max(
    scoreStringList(keywordSynonymEntries, normalizedPhrase, meaningfulTokens),
    scoreStringList(candidate.synonyms, normalizedPhrase, allTokens)
  );

  const tagScore = scoreStringList(candidate.tags, normalizedPhrase, meaningfulTokens);

  const ansNorm = normalizeSearchText(candidate.answer);
  const ansTokens = ansNorm.split(' ').filter(t => t.length >= 2);
  const answerScore = scoreFieldMatch(ansNorm, ansTokens, normalizedPhrase, meaningfulTokens);

  const weighted =
    questionScore * WEIGHT_QUESTION +
    kwSynScore * WEIGHT_KEYWORDS_SYNONYMS +
    tagScore * WEIGHT_TAGS +
    answerScore * WEIGHT_ANSWER;

  // Boost when a single high-signal field (question, keyword, or synonym) has a very strong direct match
  // so exact synonym/keyword queries (e.g. "submit step", "kirim risalah") rank high even if the exact word isn't in the title
  const directSignalBoost =
    kwSynScore >= 0.78
      ? 0.24
      : questionScore >= 0.85
      ? 0.18
      : tagScore >= 0.85
      ? 0.1
      : 0;

  return Math.min(1, Number((weighted + directSignalBoost).toFixed(4)));
}

export function searchWorkspaceFaqs(
  candidates: SearchableFaqCandidate[],
  rawQuery: string,
  threshold = MIN_FAQ_RELEVANCE_THRESHOLD
): WorkspaceFaqItem[] {
  const scored: WorkspaceFaqItem[] = [];

  for (const c of candidates) {
    const score = computeFaqRelevanceScore(c, rawQuery);
    if (score >= threshold) {
      scored.push({
        id: c.id,
        question: c.question,
        answer: c.answer,
        question_type: c.question_type,
        tags: c.tags,
        media: c.media,
        workspace_id: c.workspace_id,
        category_id: c.category_id,
        category_name: c.category_name,
        display_order: c.display_order,
        content_version: c.content_version,
        last_reviewed_at: c.last_reviewed_at,
        source_reference: c.source_reference,
        relevance_score: score
      });
    }
  }

  scored.sort((a, b) => {
    const diff = (b.relevance_score ?? 0) - (a.relevance_score ?? 0);
    if (Math.abs(diff) > 0.0001) return diff;
    return a.display_order - b.display_order;
  });

  return scored;
}

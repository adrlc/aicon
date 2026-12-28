// src/components/common/WorkspaceFaqManager.tsx
// Developer-Only FAQ Management Console for AICON 2027.
// Accessible strictly via authenticated Developer session at /dev/faq-manager.
// Supports: Create, Edit (with formatting toolbar + Live Preview), Archive, Permanent Delete,
// Workspace Scope + per-workspace Display Order, Lifecycle (Draft/Review/Published/Archived),
// Search/Filter Management, and immutable Version History inspection.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Bold,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Heading3,
  History,
  Link2,
  List,
  ListOrdered,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X
} from 'lucide-react';
import {
  containsForbiddenExpectedResultSection,
  FAQ_WORKSPACE_LABELS,
  VALID_FAQ_QUESTION_TYPES,
  VALID_FAQ_STATUSES,
  type FaqMediaReference,
  type FaqQuestionType,
  type FaqStatus,
  type FaqVersionRecord,
  type FaqWorkspaceId,
  type ManagedFaqRecord
} from '../../types/faq';
import {
  createManagedFaq,
  deleteManagedFaq,
  fetchAdminFaqOverview,
  fetchFaqVersions,
  transitionManagedFaqStatus,
  updateManagedFaq,
  type FaqMappingPayload
} from '../../services/faqService';
import { FaqRichAnswer } from './FaqRichAnswer';

interface WorkspaceFaqManagerProps {
  developerName: string;
  onSessionExpired?: () => void;
}

const ALL_WORKSPACES: FaqWorkspaceId[] = [
  'circle',
  'facilitator',
  'business_unit_committee',
  'central_committee_hc'
];

const STATUS_BADGE_CLASSES: Record<FaqStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 border-slate-200',
  Review: 'bg-amber-50 text-amber-800 border-amber-200',
  Published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Archived: 'bg-rose-50 text-rose-700 border-rose-200'
};

interface WorkspaceScopeFormState {
  enabled: boolean;
  display_order: number;
}

function parseCommaList(raw: string): string[] {
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const WorkspaceFaqManager: React.FC<WorkspaceFaqManagerProps> = ({
  developerName,
  onSessionExpired
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [faqs, setFaqs] = useState<ManagedFaqRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<FaqStatus | ''>('');
  const [workspaceFilter, setWorkspaceFilter] = useState<FaqWorkspaceId | ''>('');
  const [searchText, setSearchText] = useState('');

  // Create / Edit Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write');
  const [editingFaq, setEditingFaq] = useState<ManagedFaqRecord | null>(null);
  const [savingFaq, setSavingFaq] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const answerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [formQuestion, setFormQuestion] = useState('');
  const [formAnswer, setFormAnswer] = useState('');
  const [formType, setFormType] = useState<FaqQuestionType>('How-to');
  const [formKeywords, setFormKeywords] = useState('');
  const [formSynonyms, setFormSynonyms] = useState('');
  const [formTags, setFormTags] = useState('');
  const [formOwner, setFormOwner] = useState(developerName);
  const [formSourceRef, setFormSourceRef] = useState('');
  const [formNextReview, setFormNextReview] = useState('2027-06-27');
  const [formChangeSummary, setFormChangeSummary] = useState('');
  const [formMinorEdit, setFormMinorEdit] = useState(false);
  const [formMedia, setFormMedia] = useState<FaqMediaReference[]>([]);
  const [formScopes, setFormScopes] = useState<Record<FaqWorkspaceId, WorkspaceScopeFormState>>({
    circle: { enabled: false, display_order: 1 },
    facilitator: { enabled: false, display_order: 1 },
    business_unit_committee: { enabled: false, display_order: 1 },
    central_committee_hc: { enabled: false, display_order: 1 }
  });

  // Quick Preview Modal
  const [previewFaq, setPreviewFaq] = useState<ManagedFaqRecord | null>(null);

  // Transition Modal
  const [transitionModal, setTransitionModal] = useState<{
    faq: ManagedFaqRecord;
    targetStatus: FaqStatus;
  } | null>(null);
  const [transitionReviewer, setTransitionReviewer] = useState('');
  const [transitionOwner, setTransitionOwner] = useState('');
  const [transitionSourceRef, setTransitionSourceRef] = useState('');
  const [transitionNextReview, setTransitionNextReview] = useState('');
  const [transitionNotes, setTransitionNotes] = useState('');
  const [transitionSaving, setTransitionSaving] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);

  // Permanent Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<ManagedFaqRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Version History Modal
  const [historyFaq, setHistoryFaq] = useState<ManagedFaqRecord | null>(null);
  const [historyItems, setHistoryItems] = useState<FaqVersionRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchAdminFaqOverview({
      status: statusFilter,
      workspaceId: workspaceFilter
    });
    if (!res.ok || !res.data) {
      if (res.unauthorized && onSessionExpired) {
        onSessionExpired();
        return;
      }
      setError(res.error || 'Gagal memuat daftar FAQ.');
      setLoading(false);
      return;
    }
    setFaqs(res.data.faqs);
    setLoading(false);
  }, [statusFilter, workspaceFilter, onSessionExpired]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredFaqs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((item) => {
      const hay = [
        item.id,
        item.question,
        item.answer,
        ...item.search_keywords,
        ...item.synonyms,
        ...item.tags,
        item.content_owner,
        item.source_reference
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [faqs, searchText]);

  const statusCounts = useMemo(() => {
    const counts: Record<FaqStatus, number> = {
      Published: 0,
      Review: 0,
      Draft: 0,
      Archived: 0
    };
    for (const f of faqs) {
      counts[f.status] = (counts[f.status] || 0) + 1;
    }
    return counts;
  }, [faqs]);

  const hasForbiddenSectionWarning = useMemo(
    () => containsForbiddenExpectedResultSection(formAnswer),
    [formAnswer]
  );

  const openCreateModal = () => {
    setEditingFaq(null);
    setEditorTab('write');
    setEditorError(null);
    setFormQuestion('');
    setFormAnswer('');
    setFormType('How-to');
    setFormKeywords('');
    setFormSynonyms('');
    setFormTags('');
    setFormOwner(developerName || 'Developer AICON 2027');
    setFormSourceRef('');
    setFormNextReview('2027-06-27');
    setFormChangeSummary('');
    setFormMinorEdit(false);
    setFormMedia([]);
    setFormScopes({
      circle: { enabled: true, display_order: 15 },
      facilitator: { enabled: false, display_order: 15 },
      business_unit_committee: { enabled: false, display_order: 15 },
      central_committee_hc: { enabled: false, display_order: 15 }
    });
    setEditorOpen(true);
  };

  const openEditModal = (faq: ManagedFaqRecord) => {
    setEditingFaq(faq);
    setEditorTab('write');
    setEditorError(null);
    setFormQuestion(faq.question);
    setFormAnswer(faq.answer);
    setFormType(faq.question_type);
    setFormKeywords(faq.search_keywords.join(', '));
    setFormSynonyms(faq.synonyms.join(', '));
    setFormTags(faq.tags.join(', '));
    setFormOwner(faq.content_owner || developerName);
    setFormSourceRef(faq.source_reference);
    setFormNextReview(faq.next_review_date || '2027-06-27');
    setFormChangeSummary('');
    setFormMinorEdit(false);
    setFormMedia(faq.media || []);

    const nextScopes: Record<FaqWorkspaceId, WorkspaceScopeFormState> = {
      circle: { enabled: false, display_order: 15 },
      facilitator: { enabled: false, display_order: 15 },
      business_unit_committee: { enabled: false, display_order: 15 },
      central_committee_hc: { enabled: false, display_order: 15 }
    };
    for (const m of faq.mappings) {
      if (m.active) {
        nextScopes[m.workspace_id] = {
          enabled: true,
          display_order: m.display_order || 1
        };
      }
    }
    setFormScopes(nextScopes);
    setEditorOpen(true);
  };

  const insertFormatSnippet = (snippet: string) => {
    const el = answerTextareaRef.current;
    if (!el) {
      setFormAnswer((prev) => `${prev}${prev ? '\n' : ''}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? formAnswer.length;
    const end = el.selectionEnd ?? formAnswer.length;
    const next = formAnswer.slice(0, start) + snippet + formAnswer.slice(end);
    setFormAnswer(next);
    window.setTimeout(() => {
      el.focus();
      const cursor = start + snippet.length;
      el.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);

    if (containsForbiddenExpectedResultSection(formAnswer)) {
      setEditorError(
        'Jawaban tidak boleh mencantumkan bagian "Hasil yang diharapkan", "Expected Result", atau "Output yang diharapkan".'
      );
      return;
    }

    const mappings: FaqMappingPayload[] = [];
    for (const ws of ALL_WORKSPACES) {
      const cfg = formScopes[ws];
      if (!cfg.enabled) continue;
      mappings.push({
        workspace_id: ws,
        display_order: Math.max(1, Number(cfg.display_order) || 1),
        active: true
      });
    }

    if (mappings.length === 0) {
      setEditorError('Pilih minimal satu workspace tujuan untuk FAQ ini.');
      return;
    }

    setSavingFaq(true);
    const payload = {
      question: formQuestion.trim(),
      answer: formAnswer.trim(),
      question_type: formType,
      search_keywords: parseCommaList(formKeywords),
      synonyms: parseCommaList(formSynonyms),
      tags: parseCommaList(formTags),
      media: formMedia,
      content_owner: formOwner.trim() || developerName,
      source_reference: formSourceRef.trim(),
      next_review_date: formNextReview.trim() || null,
      mappings,
      change_summary: formChangeSummary.trim() || undefined,
      minor_edit: editingFaq?.status === 'Published' ? formMinorEdit : false
    };

    const res = editingFaq
      ? await updateManagedFaq(editingFaq.id, payload)
      : await createManagedFaq(payload);

    setSavingFaq(false);

    if (!res.ok) {
      if (res.unauthorized && onSessionExpired) {
        onSessionExpired();
        return;
      }
      setEditorError(res.error || 'Gagal menyimpan FAQ.');
      return;
    }

    setEditorOpen(false);
    setNotice(
      editingFaq
        ? `FAQ berhasil diperbarui (versi ${res.data?.content_version}, status ${res.data?.status}).`
        : `Draf FAQ baru berhasil dibuat (versi ${res.data?.content_version}).`
    );
    await loadOverview();
  };

  const openTransitionModal = (faq: ManagedFaqRecord, targetStatus: FaqStatus) => {
    setTransitionModal({ faq, targetStatus });
    setTransitionReviewer(faq.reviewer || developerName);
    setTransitionOwner(faq.content_owner || developerName);
    setTransitionSourceRef(faq.source_reference || '');
    setTransitionNextReview(faq.next_review_date || '2027-06-27');
    setTransitionNotes('');
    setTransitionError(null);
  };

  const handleConfirmTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionModal) return;
    setTransitionSaving(true);
    setTransitionError(null);

    const res = await transitionManagedFaqStatus(transitionModal.faq.id, {
      target_status: transitionModal.targetStatus,
      reviewer: transitionReviewer.trim() || null,
      content_owner: transitionOwner.trim(),
      source_reference: transitionSourceRef.trim(),
      next_review_date: transitionNextReview.trim() || null,
      review_notes: transitionNotes.trim() || null
    });

    setTransitionSaving(false);
    if (!res.ok) {
      if (res.unauthorized && onSessionExpired) {
        onSessionExpired();
        return;
      }
      setTransitionError(res.error || 'Transisi status gagal.');
      return;
    }

    setTransitionModal(null);
    setNotice(
      `Status FAQ berhasil diubah menjadi ${res.data?.status} (versi ${res.data?.content_version}).`
    );
    await loadOverview();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteManagedFaq(deleteTarget.id);
    setDeleting(false);

    if (!res.ok) {
      if (res.unauthorized && onSessionExpired) {
        onSessionExpired();
        return;
      }
      setError(res.error || 'Gagal menghapus FAQ.');
      setDeleteTarget(null);
      return;
    }

    setDeleteTarget(null);
    setNotice(`FAQ "${res.data?.question || ''}" berhasil dihapus secara permanen.`);
    await loadOverview();
  };

  const openVersionHistory = async (faq: ManagedFaqRecord) => {
    setHistoryFaq(faq);
    setHistoryItems([]);
    setHistoryLoading(true);
    const res = await fetchFaqVersions(faq.id);
    setHistoryLoading(false);
    if (res.ok && res.data) {
      setHistoryItems(res.data);
    } else if (res.unauthorized && onSessionExpired) {
      onSessionExpired();
    }
  };

  const addMediaRow = () => {
    setFormMedia((prev) => [
      ...prev,
      {
        id: `med-${Date.now()}-${prev.length}`,
        media_type: 'image',
        url: '',
        alt: '',
        caption: ''
      }
    ]);
  };

  return (
    <div className="space-y-5">
      {/* Compact Summary Bar + Primary CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span>
            Total: <strong className="text-slate-900">{faqs.length}</strong>
          </span>
          <span>
            Published: <strong className="text-emerald-700">{statusCounts.Published}</strong>
          </span>
          <span>
            Review: <strong className="text-amber-700">{statusCounts.Review}</strong>
          </span>
          <span>
            Draft: <strong className="text-slate-700">{statusCounts.Draft}</strong>
          </span>
          <span>
            Archived: <strong className="text-rose-700">{statusCounts.Archived}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4B1C75] text-white text-xs font-semibold hover:bg-[#3A145D] transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Buat FAQ Baru</span>
          </button>
        </div>
      </div>

      {/* Notices / Errors */}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-800 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:text-emerald-900"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm text-rose-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Cari pertanyaan, jawaban, kata kunci, atau ID FAQ..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#4B1C75]"
          />
        </div>
        <select
          value={workspaceFilter}
          onChange={(e) => setWorkspaceFilter(e.target.value as FaqWorkspaceId | '')}
          aria-label="Filter Workspace"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#4B1C75]"
        >
          <option value="">Semua Workspace</option>
          {ALL_WORKSPACES.map((ws) => (
            <option key={ws} value={ws}>
              {FAQ_WORKSPACE_LABELS[ws]}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as FaqStatus | '')}
          aria-label="Filter Status"
          className="rounded-lg border border-slate-200 px-3 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:border-[#4B1C75]"
        >
          <option value="">Semua Status</option>
          {VALID_FAQ_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      {/* Managed FAQ List */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="p-4 space-y-2 animate-pulse">
              <div className="h-4 w-2/3 rounded bg-slate-200" />
              <div className="h-3 w-1/3 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : filteredFaqs.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          Tidak ada FAQ yang sesuai dengan filter atau kata kunci pencarian saat ini.
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-200 overflow-hidden">
          {filteredFaqs.map((faq) => {
            const activeMappings = faq.mappings.filter((m) => m.active);
            return (
              <div
                key={faq.id}
                className="p-4 sm:p-5 hover:bg-slate-50/60 transition-colors space-y-3"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded font-semibold border ${STATUS_BADGE_CLASSES[faq.status]}`}
                      >
                        {faq.status}
                      </span>
                      <span className="font-mono text-slate-500">v{faq.content_version}</span>
                      <span className="text-slate-400">•</span>
                      <span className="font-medium text-slate-600">{faq.question_type}</span>
                      <span className="text-slate-400">•</span>
                      <span className="font-mono text-slate-400">{faq.id}</span>
                    </div>

                    <h3 className="text-sm sm:text-[15px] font-semibold text-slate-900 leading-snug">
                      {faq.question}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {activeMappings.length > 0 ? (
                        activeMappings.map((m) => (
                          <span key={m.id} className="text-slate-700 font-medium">
                            {FAQ_WORKSPACE_LABELS[m.workspace_id]}{' '}
                            <span className="text-slate-400 font-mono">#{m.display_order}</span>
                          </span>
                        ))
                      ) : (
                        <span className="text-amber-700 font-medium">
                          Belum dipetakan ke workspace
                        </span>
                      )}
                    </div>

                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                      <span>Owner: {faq.content_owner || '-'}</span>
                      <span>Reviewer: {faq.reviewer || '-'}</span>
                      <span>Sumber: {faq.source_reference || '-'}</span>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewFaq(faq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(faq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void openVersionHistory(faq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Riwayat</span>
                    </button>

                    {faq.status === 'Draft' && (
                      <button
                        type="button"
                        onClick={() => openTransitionModal(faq, 'Review')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Ajukan Review</span>
                      </button>
                    )}

                    {faq.status === 'Review' && (
                      <>
                        <button
                          type="button"
                          onClick={() => openTransitionModal(faq, 'Published')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Publikasikan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openTransitionModal(faq, 'Draft')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Ke Draft</span>
                        </button>
                      </>
                    )}

                    {faq.status !== 'Archived' ? (
                      <button
                        type="button"
                        onClick={() => openTransitionModal(faq, 'Archived')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 text-xs font-medium text-amber-800 hover:bg-amber-50"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>Arsipkan</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openTransitionModal(faq, 'Draft')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Buka Kembali</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(faq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit FAQ Modal with Formatting Toolbar & Live Preview */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingFaq ? 'Edit FAQ' : 'Buat FAQ Baru'}
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingFaq ? `Edit FAQ (${editingFaq.id})` : 'Buat FAQ Baru (Draft)'}
                </h2>
                <p className="text-xs text-slate-500">
                  Gunakan bahasa sederhana, langkah terstruktur, dan tanpa bagian &ldquo;Hasil yang
                  diharapkan&rdquo;.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Tutup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveFaq} className="overflow-y-auto p-5 space-y-4 text-xs sm:text-sm">
              {editorError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editorError}</span>
                </div>
              )}

              {hasForbiddenSectionWarning && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Terdeteksi judul/bagian <strong>&ldquo;Hasil yang diharapkan&rdquo;</strong>.
                    Hapus bagian tersebut sebelum menyimpan karena tidak diperbolehkan pada standar
                    jawaban FAQ AICON 2027.
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">Pertanyaan *</label>
                <input
                  type="text"
                  required
                  value={formQuestion}
                  onChange={(e) => setFormQuestion(e.target.value)}
                  placeholder="Contoh: Bagaimana cara mengganti dokumen Step yang salah unggah?"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>

              {/* Answer Editor + Live Preview Tabs */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-slate-800">Jawaban *</label>
                  <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                    <button
                      type="button"
                      onClick={() => setEditorTab('write')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        editorTab === 'write'
                          ? 'bg-white text-[#4B1C75] shadow-2xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Tulis
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorTab('preview')}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                        editorTab === 'preview'
                          ? 'bg-white text-[#4B1C75] shadow-2xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Preview
                    </button>
                  </div>
                </div>

                {editorTab === 'write' ? (
                  <div className="rounded-lg border border-slate-300 overflow-hidden focus-within:border-[#4B1C75]">
                    <div className="flex flex-wrap items-center gap-1 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200">
                      <button
                        type="button"
                        onClick={() => insertFormatSnippet('**teks penting**')}
                        title="Tebal"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-200/70"
                      >
                        <Bold className="w-3.5 h-3.5" />
                        <span>Tebal</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormatSnippet('\n### Langkah-Langkah\n')}
                        title="Subjudul"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-200/70"
                      >
                        <Heading3 className="w-3.5 h-3.5" />
                        <span>Subjudul</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormatSnippet('\n1. Langkah pertama\n2. Langkah kedua\n')}
                        title="Daftar bernomor"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-200/70"
                      >
                        <ListOrdered className="w-3.5 h-3.5" />
                        <span>Bernomor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormatSnippet('\n- Poin pertama\n- Poin kedua\n')}
                        title="Daftar poin"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-200/70"
                      >
                        <List className="w-3.5 h-3.5" />
                        <span>Poin</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertFormatSnippet('[Nama Tautan](https://contoh.com)')}
                        title="Tautan"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-700 hover:bg-slate-200/70"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Tautan</span>
                      </button>
                    </div>
                    <textarea
                      ref={answerTextareaRef}
                      required
                      rows={8}
                      value={formAnswer}
                      onChange={(e) => setFormAnswer(e.target.value)}
                      placeholder="Tuliskan penjelasan singkat, langkah-langkah, atau penanganan kendala dengan bahasa sederhana..."
                      className="w-full px-3 py-2.5 text-sm font-sans focus:outline-none resize-y"
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E6DFEE] bg-[#FCFAFF] p-4 space-y-3">
                    <div className="text-sm font-semibold text-[#4B1C75]">
                      {formQuestion.trim() || '(Belum ada pertanyaan)'}
                    </div>
                    <div className="border-t border-[#EFEAF5] pt-3">
                      {formAnswer.trim() ? (
                        <FaqRichAnswer answer={formAnswer} media={formMedia} />
                      ) : (
                        <p className="text-xs text-slate-400">Belum ada isi jawaban untuk dipratinjau.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">Tipe Pertanyaan *</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as FaqQuestionType)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-sm"
                  >
                    {VALID_FAQ_QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">Content Owner *</label>
                  <input
                    type="text"
                    required
                    value={formOwner}
                    onChange={(e) => setFormOwner(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">
                    Sumber Referensi Sistem / SOP *
                  </label>
                  <input
                    type="text"
                    value={formSourceRef}
                    onChange={(e) => setFormSourceRef(e.target.value)}
                    placeholder="Contoh: RisalahUploadTab.tsx"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">
                    Jadwal Review Berikutnya
                  </label>
                  <input
                    type="date"
                    value={formNextReview}
                    onChange={(e) => setFormNextReview(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Workspace Scope & Per-Workspace Display Order */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 bg-slate-50/70">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    Cakupan Workspace & Urutan Tampil *
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Bisa lintas workspace dengan urutan berbeda
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_WORKSPACES.map((ws) => {
                    const cfg = formScopes[ws];
                    return (
                      <div
                        key={ws}
                        className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 ${
                          cfg.enabled
                            ? 'border-[#4B1C75]/35 bg-white'
                            : 'border-slate-200 bg-slate-50/60'
                        }`}
                      >
                        <label className="flex items-center gap-2 font-medium text-slate-800 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={cfg.enabled}
                            onChange={(e) =>
                              setFormScopes((prev) => ({
                                ...prev,
                                [ws]: { ...prev[ws], enabled: e.target.checked }
                              }))
                            }
                            className="rounded border-slate-300 text-[#4B1C75] focus:ring-[#4B1C75]"
                          />
                          <span className="truncate">{FAQ_WORKSPACE_LABELS[ws]}</span>
                        </label>
                        {cfg.enabled && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-slate-500">Urutan</span>
                            <input
                              type="number"
                              min={1}
                              max={999}
                              value={cfg.display_order}
                              onChange={(e) =>
                                setFormScopes((prev) => ({
                                  ...prev,
                                  [ws]: {
                                    ...prev[ws],
                                    display_order: Number(e.target.value) || 1
                                  }
                                }))
                              }
                              aria-label={`Urutan tampil ${FAQ_WORKSPACE_LABELS[ws]}`}
                              className="w-16 rounded border border-slate-300 px-2 py-1 text-xs text-center tabular-nums"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Search Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">
                    Kata Kunci Pencarian
                  </label>
                  <input
                    type="text"
                    value={formKeywords}
                    onChange={(e) => setFormKeywords(e.target.value)}
                    placeholder="Pisahkan dengan koma"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">Sinonim Bahasa Alami</label>
                  <input
                    type="text"
                    value={formSynonyms}
                    onChange={(e) => setFormSynonyms(e.target.value)}
                    placeholder="Contoh: cara submit, kirim step"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-semibold text-slate-800 block">Tag Internal</label>
                  <input
                    type="text"
                    value={formTags}
                    onChange={(e) => setFormTags(e.target.value)}
                    placeholder="risalah, revisi, abstrak"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {/* Optional Media References */}
              <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    Media Pendukung (Gambar / Video Opsional)
                  </span>
                  <button
                    type="button"
                    onClick={addMediaRow}
                    className="text-xs font-semibold text-[#4B1C75] hover:underline"
                  >
                    + Tambah Media
                  </button>
                </div>
                {formMedia.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Belum ada gambar atau video terlampir.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {formMedia.map((m, idx) => (
                      <div
                        key={m.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-lg border border-slate-200"
                      >
                        <select
                          value={m.media_type}
                          onChange={(e) =>
                            setFormMedia((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, media_type: e.target.value as 'image' | 'video' }
                                  : row
                              )
                            )
                          }
                          className="sm:col-span-2 rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                        >
                          <option value="image">Image</option>
                          <option value="video">Video</option>
                        </select>
                        <input
                          type="text"
                          value={m.url}
                          onChange={(e) =>
                            setFormMedia((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, url: e.target.value } : row))
                            )
                          }
                          placeholder="URL aman (https:// atau /assets/...)"
                          className="sm:col-span-5 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={m.alt}
                          onChange={(e) =>
                            setFormMedia((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, alt: e.target.value } : row))
                            )
                          }
                          placeholder="Teks alternatif (wajib)"
                          className="sm:col-span-4 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFormMedia((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="sm:col-span-1 text-rose-600 hover:text-rose-800 flex justify-center"
                          aria-label="Hapus media"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {editingFaq && (
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 block">
                      Ringkasan Perubahan (Version History)
                    </label>
                    <input
                      type="text"
                      value={formChangeSummary}
                      onChange={(e) => setFormChangeSummary(e.target.value)}
                      placeholder="Contoh: Memperjelas langkah unggah revisi dan tombol Refresh"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  {editingFaq.status === 'Published' && (
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formMinorEdit}
                        onChange={(e) => setFormMinorEdit(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#4B1C75] focus:ring-[#4B1C75]"
                      />
                      <span>
                        <strong>Perbaikan minor (typo/redaksi):</strong> pertahankan status{' '}
                        <code>Published</code>. Jika tidak dicentang, perubahan substansial akan
                        mengembalikan FAQ ke tahap <code>Review</code> untuk verifikasi ulang.
                      </span>
                    </label>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingFaq || hasForbiddenSectionWarning}
                  className="px-4 py-2 rounded-lg bg-[#4B1C75] text-white text-xs font-semibold hover:bg-[#3A145D] disabled:opacity-50"
                >
                  {savingFaq ? 'Menyimpan...' : editingFaq ? 'Simpan Perubahan' : 'Simpan Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick End-User Accordion Preview Modal */}
      {previewFaq && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Preview Tampilan Pengguna"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Preview Tampilan Pengguna</h2>
                <p className="text-xs text-slate-500">
                  Simulasi tampilan tepat seperti yang dilihat pengguna pada Panduan Pengguna.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFaq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Tutup preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <div className="rounded-xl border border-[#E6DFEE] bg-[#FCFAFF] px-5 py-4 space-y-3">
                <h3 className="text-sm sm:text-[15px] font-semibold text-[#4B1C75] leading-snug">
                  {previewFaq.question}
                </h3>
                <div className="border-t border-[#EFEAF5] pt-3">
                  <FaqRichAnswer answer={previewFaq.answer} media={previewFaq.media} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lifecycle Transition Modal */}
      {transitionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Ubah Status Publikasi FAQ"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">
                Ubah Status: {transitionModal.faq.status} → {transitionModal.targetStatus}
              </h2>
              <button
                type="button"
                onClick={() => setTransitionModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Tutup modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmTransition} className="p-5 space-y-3.5 text-xs sm:text-sm">
              <p className="text-xs text-slate-600 font-medium">{transitionModal.faq.question}</p>

              {transitionError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  {transitionError}
                </div>
              )}

              {transitionModal.targetStatus === 'Published' && (
                <>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 block">Content Owner *</label>
                    <input
                      type="text"
                      required
                      value={transitionOwner}
                      onChange={(e) => setTransitionOwner(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 block">
                      Reviewer / Verifikator Konten *
                    </label>
                    <input
                      type="text"
                      required
                      value={transitionReviewer}
                      onChange={(e) => setTransitionReviewer(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 block">
                      Sumber Referensi Resmi *
                    </label>
                    <input
                      type="text"
                      required
                      value={transitionSourceRef}
                      onChange={(e) => setTransitionSourceRef(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-slate-800 block">
                      Jadwal Review Berikutnya{' '}
                      {transitionModal.faq.question_type === 'How-to' ? '*' : '(Opsional)'}
                    </label>
                    <input
                      type="date"
                      required={transitionModal.faq.question_type === 'How-to'}
                      value={transitionNextReview}
                      onChange={(e) => setTransitionNextReview(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </>
              )}

              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">Catatan Review / Audit</label>
                <textarea
                  rows={2}
                  value={transitionNotes}
                  onChange={(e) => setTransitionNotes(e.target.value)}
                  placeholder="Catatan verifikasi atau alasan perubahan status..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTransitionModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={transitionSaving}
                  className="px-4 py-2 rounded-lg bg-[#4B1C75] text-white text-xs font-semibold hover:bg-[#3A145D] disabled:opacity-50"
                >
                  {transitionSaving
                    ? 'Memproses...'
                    : `Konfirmasi (${transitionModal.targetStatus})`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus FAQ"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-5 space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-slate-900">Hapus FAQ Secara Permanen?</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Tindakan ini akan menghapus pertanyaan, pemetaan workspace, dan seluruh riwayat
                versinya. Jika Anda hanya ingin menyembunyikan FAQ dari pengguna sambil menyimpan
                riwayatnya, gunakan <strong>Arsipkan</strong>.
              </p>
              <p className="text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                {deleteTarget.question}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Immutable Version History Modal */}
      {historyFaq && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Riwayat Versi FAQ"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">Riwayat Versi FAQ</h2>
                <p className="text-xs text-slate-500 line-clamp-1">{historyFaq.question}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryFaq(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                aria-label="Tutup riwayat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-5 space-y-3">
              {historyLoading ? (
                <p className="text-xs text-slate-500">Memuat riwayat versi...</p>
              ) : historyItems.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada catatan versi.</p>
              ) : (
                historyItems.map((ver) => (
                  <div
                    key={ver.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-1.5 bg-slate-50/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#4B1C75]">
                          v{ver.version_number}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${STATUS_BADGE_CLASSES[ver.status]}`}
                        >
                          {ver.status}
                        </span>
                        {ver.change_type && (
                          <span className="font-mono text-[11px] text-slate-500">
                            {ver.change_type}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(ver.created_at).toLocaleString('id-ID')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-800 font-medium">{ver.change_summary}</p>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Developer/Editor: {ver.editor}</span>
                      {ver.reviewer && <span>Reviewer: {ver.reviewer}</span>}
                      {ver.publisher && <span>Publisher: {ver.publisher}</span>}
                    </div>
                    {ver.affected_workspaces && ver.affected_workspaces.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Workspace terdampak:{' '}
                        <span className="text-slate-700 font-medium">
                          {ver.affected_workspaces
                            .map((ws) => FAQ_WORKSPACE_LABELS[ws])
                            .join(', ')}
                        </span>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

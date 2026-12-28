// src/components/common/WorkspaceFaqPage.tsx
// Compact Search-Centric Help Center ("Panduan Pengguna") shared across all 4 AICON 2027 workspaces:
// Circle, Facilitator, Business Unit Committee, and Central Committee - Human Capital.
// Visual & interaction specification:
// - Compact neutral-first Help Center with AICON primary (#4B1C75) reserved strictly for interactive accents
// - Prominent Search Bar (48px desktop height, crisp white surface, neutral border, left search icon, clear action)
// - Zero question count / FAQ statistics labels
// - Every question renders as a standalone rounded white accordion bar with 8-10px vertical spacing (non-tabular)
// - Strict single-open accordion (only one answer open at a time; auto-closes if filtered out by search)
// - Answer renders directly inside the active accordion card with compact neutral styling
// - Strictly Read-Only for all 4 business roles (FAQ Management remains Developer-Only at /dev/faq-manager)

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, ChevronDown, RefreshCw, Search, X } from 'lucide-react';
import type { CircleUser } from '../../types/circle';
import type { FaqWorkspaceId, WorkspaceFaqItem } from '../../types/faq';
import { fetchWorkspaceFaqs } from '../../services/faqService';
import { FaqRichAnswer } from './FaqRichAnswer';

interface WorkspaceFaqPageProps {
  workspaceId: FaqWorkspaceId;
  user: CircleUser | null;
  /** Retained for backward-compatible caller props; header is intentionally omitted in Help Center */
  hideHeader?: boolean;
}

export const WorkspaceFaqPage: React.FC<WorkspaceFaqPageProps> = ({ workspaceId, user }) => {
  const baseId = useId();

  // Search state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Server data state
  const [items, setItems] = useState<WorkspaceFaqItem[]>([]);
  const [isSearchMode, setIsSearchMode] = useState(false);

  // Explicit UI states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Strict Single-Open Accordion state: at most ONE active FAQ ID open at any moment
  const [activeFaqId, setActiveFaqId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const requestSeqRef = useRef(0);
  const userIdentityKey = useMemo(
    () =>
      user
        ? `${user.userId || user.username}|${user.role}|${user.picUnit || ''}|${user.lokasi || ''}`
        : 'anon',
    [user]
  );

  // Strict Workspace / Role Switch Isolation: reset all state immediately on context change
  useEffect(() => {
    setSearchInput('');
    setDebouncedQuery('');
    setItems([]);
    setIsSearchMode(false);
    setActiveFaqId(null);
    setError(null);
    setLoading(true);
  }, [workspaceId, userIdentityKey]);

  // Smooth debounced live search (200ms)
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedQuery]);

  // Fetch workspace-scoped Published FAQs from server
  useEffect(() => {
    if (!user) {
      setLoading(false);
      setError('Sesi pengguna tidak ditemukan. Silakan masuk kembali.');
      return;
    }

    const controller = new AbortController();
    const seq = ++requestSeqRef.current;
    setLoading(true);
    setError(null);

    void (async () => {
      const res = await fetchWorkspaceFaqs({
        user,
        workspaceId,
        query: debouncedQuery,
        signal: controller.signal
      });

      if (controller.signal.aborted || seq !== requestSeqRef.current) {
        return;
      }

      if (!res.ok || !res.data) {
        if (res.error === 'ABORTED') return;
        setItems([]);
        setActiveFaqId(null);
        setError(res.error || 'Gagal memuat Panduan Pengguna. Silakan coba lagi.');
        setLoading(false);
        return;
      }

      const nextItems = res.data.items;
      setItems(nextItems);
      setIsSearchMode(res.data.is_search_mode);
      // Close active accordion cleanly if the open question is no longer present in the new result set
      setActiveFaqId((prev) => (prev && nextItems.some((item) => item.id === prev) ? prev : null));
      setError(null);
      setLoading(false);
    })();

    return () => {
      controller.abort();
    };
  }, [user, userIdentityKey, workspaceId, debouncedQuery, reloadTick]);

  // Single-open toggle handler: clicking an open item closes it; clicking another closes the previous one
  const toggleAccordion = useCallback((faqId: string) => {
    setActiveFaqId((prev) => (prev === faqId ? null : faqId));
  }, []);

  const handleClearSearch = () => {
    setSearchInput('');
    setDebouncedQuery('');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedQuery(searchInput.trim());
  };

  const handleRetry = () => {
    setReloadTick((t) => t + 1);
  };

  return (
    <section
      data-faq-workspace={workspaceId}
      aria-label="Pusat Bantuan dan Panduan Pengguna"
      className="w-full max-w-[1040px] mx-auto pt-1 pb-10 space-y-4"
    >
      {/* Search-Centric Primary Navigation Bar */}
      <form
        onSubmit={handleSearchSubmit}
        role="search"
        aria-label="Pencarian Panduan Pengguna"
        className="w-full"
      >
        <div
          data-faq-search-shell="true"
          className="group relative flex items-center h-[48px] rounded-[12px] bg-white border border-[#E2DCE9] hover:border-[#D0C8DA] focus-within:border-[#4B1C75] focus-within:ring-2 focus-within:ring-[#4B1C75]/15 transition-colors duration-150"
        >
          <Search
            className="w-[17px] h-[17px] text-[#7A7385] group-focus-within:text-[#4B1C75] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none transition-colors duration-150"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari pertanyaan atau kendala Anda..."
            aria-label="Cari pertanyaan atau kendala Anda"
            className="w-full h-full bg-transparent pl-11 pr-11 text-[14.5px] sm:text-[15px] text-[#241B2B] placeholder:text-[#867F91] focus:outline-none rounded-[12px]"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Hapus kata kunci pencarian"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[#7A7385] hover:text-[#241B2B] hover:bg-[#F3F1F6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4B1C75] transition-colors duration-150 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      {/* Explicit Loading State (geometry-matched standalone rounded bars) */}
      {loading ? (
        <div
          role="status"
          aria-live="polite"
          aria-label="Memuat Panduan Pengguna"
          className="space-y-2.5"
        >
          {[1, 2, 3, 4, 5, 6].map((skeleton) => (
            <div
              key={skeleton}
              className="min-h-[54px] rounded-[11px] bg-white border border-[#E5E1EC] px-[18px] sm:px-5 py-3.5 flex items-center justify-between gap-4 animate-pulse"
            >
              <div
                className={`h-4 rounded bg-[#ECE9F1] ${
                  skeleton % 2 === 0 ? 'w-3/5' : 'w-3/4'
                }`}
              />
              <div className="w-4 h-4 rounded bg-[#F1EFF5] shrink-0" />
            </div>
          ))}
        </div>
      ) : error ? (
        /* Explicit Error State with Retry */
        <div
          role="alert"
          className="rounded-[11px] border border-rose-200 bg-rose-50/80 px-5 py-7 text-center space-y-3"
        >
          <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-[15px] font-semibold text-rose-900">
              Panduan Pengguna belum dapat dimuat
            </h2>
            <p className="text-sm text-rose-700 max-w-md mx-auto">{error}</p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4B1C75] text-white text-sm font-medium hover:bg-[#3D155F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4B1C75] focus-visible:ring-offset-2 transition-colors duration-150 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        /* Contextual Empty State */
        <div
          data-faq-empty-state="true"
          className="rounded-[11px] border border-[#E5E1EC] bg-white px-6 py-10 text-center space-y-3"
        >
          <Search className="w-6 h-6 text-[#A39CAD] mx-auto" aria-hidden="true" />
          {isSearchMode ? (
            <>
              <p className="text-[14.5px] font-medium text-[#2D2636] max-w-md mx-auto leading-relaxed">
                Tidak ditemukan pertanyaan yang sesuai. Coba gunakan kata kunci lain.
              </p>
              <button
                type="button"
                onClick={handleClearSearch}
                className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#4B1C75] text-white text-sm font-medium hover:bg-[#3D155F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4B1C75] focus-visible:ring-offset-2 transition-colors duration-150 cursor-pointer"
              >
                Tampilkan Semua Pertanyaan
              </button>
            </>
          ) : (
            <p className="text-sm text-[#6E6778] max-w-md mx-auto">
              Belum ada pertanyaan yang dipublikasikan untuk workspace ini.
            </p>
          )}
        </div>
      ) : (
        /* Standalone Question Bars with Clear Vertical Separation & Single-Open Accordion */
        <div
          data-faq-results-mode={isSearchMode ? 'search' : 'flat'}
          data-faq-accordion-mode="single"
          className="space-y-2.5"
        >
          {items.map((item) => {
            const isOpen = activeFaqId === item.id;
            const buttonId = `${baseId}-btn-${item.id}`;
            const panelId = `${baseId}-panel-${item.id}`;

            return (
              <article
                key={item.id}
                data-faq-item-id={item.id}
                data-faq-expanded={isOpen ? 'true' : 'false'}
                className={`rounded-[11px] bg-white border transition-colors duration-150 overflow-hidden ${
                  isOpen
                    ? 'border-[#4B1C75]/75'
                    : 'border-[#E5E1EC] hover:border-[#D5CEE0]'
                }`}
              >
                <h3 className="m-0">
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleAccordion(item.id)}
                    className={`group w-full min-h-[54px] px-[18px] sm:px-5 py-3.5 flex items-center justify-between gap-3.5 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4B1C75] focus-visible:ring-inset cursor-pointer ${
                      isOpen ? 'bg-white' : 'bg-white hover:bg-[#FAF8FC]'
                    }`}
                  >
                    <span className="min-w-0 flex-1 flex items-center gap-2.5">
                      {isOpen && (
                        <span
                          aria-hidden="true"
                          data-faq-active-indicator="true"
                          className="w-[3px] self-stretch min-h-[18px] rounded-full bg-[#4B1C75] shrink-0"
                        />
                      )}
                      <span
                        className={`min-w-0 flex-1 text-[15px] sm:text-[15.5px] leading-[1.45] break-words ${
                          isOpen
                            ? 'font-semibold text-[#1F1A26]'
                            : 'font-medium text-[#26202E]'
                        }`}
                      >
                        {item.question}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-[17px] h-[17px] shrink-0 transition-transform duration-150 ${
                        isOpen
                          ? 'rotate-180 text-[#4B1C75]'
                          : 'text-[#7A7385] group-hover:text-[#4B1C75]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>

                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    data-faq-answer-panel="true"
                    className="border-t border-[#ECE9F2] bg-[#FDFCFD] px-[18px] sm:px-5 py-3.5 sm:py-4"
                  >
                    <FaqRichAnswer answer={item.answer} media={item.media} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

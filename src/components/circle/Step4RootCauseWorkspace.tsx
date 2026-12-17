import React, { useState, useMemo, useEffect } from 'react';
import {
  GitBranch, CheckCircle2, AlertTriangle, Layers, Plus, Trash2, Edit3, ArrowRight,
  Info, ExternalLink, HelpCircle, Check, RefreshCw, ChevronDown, ChevronRight,
  Sparkles, ShieldCheck, ArrowDown, ListFilter, CornerDownRight
} from 'lucide-react';
import { ProjectData } from '../../types/circle';
import { FishboneCauseItem, WhyPathItem, WhyLevelItem, RootCauseItem } from './Step4SlidePreview';
import { generateStableId } from '../../lib/stableId';

export interface Step4RootCauseWorkspaceProps {
  structuredTables: Record<number, Record<string, any[]>>;
  draftValues: Record<number, Record<string, string>>;
  onUpdateStructuredTable: (step: number, fieldId: string, rows: any[]) => void;
  onUpdateDraftValue: (step: number, fieldId: string, value: string) => void;
  onShowNotice: (msg: string) => void;
  project: ProjectData | null;
  activeTab: 'fishbone' | 'why' | 'akar';
  onTabChange: (tab: 'fishbone' | 'why' | 'akar') => void;
  onNavigateToStep?: (stepNumber: number) => void;
}

const createId = () => generateStableId('s4');

const CATEGORIES = ['Man', 'Machine', 'Method', 'Material', 'Environment'] as const;

const factorColors: Record<string, { bg: string; text: string; border: string }> = {
  Man: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  Machine: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200' },
  Method: { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200' },
  Material: { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  Environment: { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200' }
};

export const Step4RootCauseWorkspace: React.FC<Step4RootCauseWorkspaceProps> = ({
  structuredTables,
  draftValues,
  onUpdateStructuredTable,
  onUpdateDraftValue,
  onShowNotice,
  project,
  activeTab,
  onTabChange,
  onNavigateToStep
}) => {
  // Step 1 & 3 Context
  const themeContext = (draftValues[1]?.theme ?? project?.theme ?? '').trim();
  const paretoRows = structuredTables[1]?.pareto ?? [];
  const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
  const sortedPareto = [...lvl1Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
  const topParetoName = sortedPareto[0]?.category;

  const lvl2Rows = paretoRows.filter(r => (Number(r.level) || 1) === 2 && (r.category ?? '').trim());
  const sortedLvl2 = [...lvl2Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
  const topBreakdownName = sortedLvl2[0]?.category;

  const targetMetric = draftValues[3]?.targetMetric ?? '';
  const targetGoal = draftValues[3]?.targetGoal ?? '';
  const targetUnit = draftValues[3]?.targetUnit ?? '';
  const targetDirection = draftValues[3]?.targetDirection ?? '';

  // Collapsible QCC context detail state (collapsed by default)
  const [showContextDetail, setShowContextDetail] = useState(false);

  // Step 2 Observations
  const observations = (structuredTables[2]?.observations ?? []) as any[];
  const influentialObservations = useMemo(() => {
    return observations.filter(row => (row.influential ?? '').trim() === 'Ya' && (Boolean(row.actual?.trim()) || Boolean(row.object?.trim())));
  }, [observations]);

  // Step 4 State Data from structuredTables[4]
  const rawFishbone = structuredTables[4]?.fishboneCauses;
  const rawWhyPaths = structuredTables[4]?.whyAnalysisPaths;
  const rawRootCauses = structuredTables[4]?.rootCauses;
  const legacyWhyWhy = structuredTables[4]?.whyWhy;

  // Initialize Fishbone causes
  const fishboneCauses: FishboneCauseItem[] = useMemo(() => {
    if (Array.isArray(rawFishbone) && rawFishbone.length > 0) {
      return rawFishbone.map(item => ({
        id: item.id || createId(),
        category: item.category || 'Method',
        cause: item.cause || item.possibleCause || '',
        evidence: item.evidence || '',
        sourceObservationId: item.sourceObservationId || '',
        sourceObservationText: item.sourceObservationText || '',
        needsWhyAnalysis: Boolean(item.needsWhyAnalysis === true || item.needsWhyAnalysis === 'Ya')
      }));
    }
    return [];
  }, [rawFishbone]);

  // Initialize Why Analysis paths (with automatic compatibility conversion from legacy whyWhy if available)
  const whyPaths: WhyPathItem[] = useMemo(() => {
    if (Array.isArray(rawWhyPaths) && rawWhyPaths.length > 0) {
      return rawWhyPaths.map(item => ({
        id: item.id || createId(),
        pathTitle: item.pathTitle || '',
        sourceActualId: item.sourceActualId || '',
        sourceActualText: item.sourceActualText || item.actual || '',
        sourceFactor: item.sourceFactor || '',
        sourceFishboneId: item.sourceFishboneId || '',
        sourceFishboneCause: item.sourceFishboneCause || '',
        levels: Array.isArray(item.levels) ? item.levels : [
          { level: 1, question: 'Mengapa terjadi?', answer: item.why1 || '', evidence: item.evidence || '', isReviewed: true },
          { level: 2, question: 'Mengapa demikian?', answer: item.why2 || '', evidence: '', isReviewed: true },
          { level: 3, question: 'Mengapa demikian?', answer: item.why3 || '', evidence: '', isReviewed: true }
        ],
        rootCauseCandidate: item.rootCauseCandidate || item.root || '',
        isConcluded: Boolean(item.isConcluded === true || item.isConcluded === 'Ya'),
        needsFurtherAnalysis: Boolean(item.needsFurtherAnalysis === true || item.needsFurtherAnalysis === 'Ya'),
        conclusionNotes: item.conclusionNotes || '',
        needsReview: Boolean(item.needsReview),
        reviewReason: item.reviewReason || ''
      }));
    }

    // Fallback: convert legacy whyWhy table if exists
    if (Array.isArray(legacyWhyWhy) && legacyWhyWhy.length > 0) {
      return legacyWhyWhy.filter(r => (r.actual ?? '').trim() || (r.why1 ?? '').trim()).map((r, i) => {
        const levels: WhyLevelItem[] = [];
        if (r.why1) levels.push({ level: 1, question: 'Mengapa terjadi?', answer: r.why1, evidence: r.evidence || '', isReviewed: true });
        if (r.why2) levels.push({ level: 2, question: 'Mengapa penyebab itu terjadi?', answer: r.why2, evidence: '', isReviewed: true });
        if (r.why3) levels.push({ level: 3, question: 'Mengapa demikian?', answer: r.why3, evidence: '', isReviewed: true });
        if (levels.length === 0) levels.push({ level: 1, question: 'Mengapa terjadi?', answer: '', evidence: '', isReviewed: false });

        return {
          id: r.id || `legacy-why-${i}`,
          pathTitle: `Jalur Analisis: ${r.actual ? r.actual.slice(0, 35) : `Analisis #${i + 1}`}`,
          sourceActualId: '',
          sourceActualText: r.actual || '',
          sourceFactor: '',
          sourceFishboneId: '',
          sourceFishboneCause: '',
          levels,
          rootCauseCandidate: r.root || '',
          isConcluded: Boolean(r.root?.trim()),
          needsFurtherAnalysis: false,
          conclusionNotes: '',
          needsReview: false,
          reviewReason: ''
        };
      });
    }

    return [];
  }, [rawWhyPaths, legacyWhyWhy]);

  // Initialize Root Causes
  const rootCauses: RootCauseItem[] = useMemo(() => {
    if (Array.isArray(rawRootCauses) && rawRootCauses.length > 0) {
      return rawRootCauses.map(item => ({
        id: item.id || createId(),
        rootCause: item.rootCause || '',
        sourceActual: item.sourceActual || '',
        sourceActualIds: Array.isArray(item.sourceActualIds) ? item.sourceActualIds : (item.sourceActualId ? [item.sourceActualId] : []),
        sourceWhyPathId: item.sourceWhyPathId || '',
        whyChain: item.whyChain || '',
        verificationMethod: item.verificationMethod || item.method || '',
        verificationEvidence: item.verificationEvidence || item.evidence || '',
        verification: item.verification || '',
        status: item.status || 'Belum diverifikasi',
        needsReview: Boolean(item.needsReview),
        reviewReason: item.reviewReason || ''
      }));
    }
    return [];
  }, [rawRootCauses]);

  // Local helper to sync fishbone
  const saveFishboneCauses = (updated: FishboneCauseItem[]) => {
    onUpdateStructuredTable(4, 'fishboneCauses', updated);
  };

  // Local helper to sync whyPaths and also generate backward-compatible whyWhy table
  const saveWhyPaths = (updated: WhyPathItem[]) => {
    onUpdateStructuredTable(4, 'whyAnalysisPaths', updated);

    // Sync backward-compatible whyWhy table
    const compatibleWhyWhy = updated.map(p => ({
      id: p.id,
      actual: p.sourceActualText,
      why1: p.levels[0]?.answer || '',
      why2: p.levels[1]?.answer || '',
      why3: p.levels[2]?.answer || '',
      root: p.rootCauseCandidate,
      evidence: p.levels[0]?.evidence || ''
    }));
    onUpdateStructuredTable(4, 'whyWhy', compatibleWhyWhy);
  };

  // Local helper to sync rootCauses
  const saveRootCauses = (updated: RootCauseItem[]) => {
    onUpdateStructuredTable(4, 'rootCauses', updated);
  };

  // --- TAB 1: FISHBONE HELPERS ---
  const [fishboneModalOpen, setFishboneModalOpen] = useState(false);
  const [editingFishboneId, setEditingFishboneId] = useState<string | null>(null);
  const [fbFormCategory, setFbFormCategory] = useState<'Man' | 'Machine' | 'Method' | 'Material' | 'Environment'>('Method');
  const [fbFormCause, setFbFormCause] = useState('');
  const [fbFormEvidence, setFbFormEvidence] = useState('');
  const [fbFormSourceObsId, setFbFormSourceObsId] = useState('');
  const [fbFormNeedsWhy, setFbFormNeedsWhy] = useState(true);

  const openNewFishboneModal = (defaultCategory?: 'Man' | 'Machine' | 'Method' | 'Material' | 'Environment') => {
    setEditingFishboneId(null);
    setFbFormCategory(defaultCategory || 'Method');
    setFbFormCause('');
    setFbFormEvidence('');
    setFbFormSourceObsId('');
    setFbFormNeedsWhy(true);
    setFishboneModalOpen(true);
  };

  const openEditFishboneModal = (item: FishboneCauseItem) => {
    setEditingFishboneId(item.id);
    setFbFormCategory((item.category as any) || 'Method');
    setFbFormCause(item.cause);
    setFbFormEvidence(item.evidence || '');
    setFbFormSourceObsId(item.sourceObservationId || '');
    setFbFormNeedsWhy(Boolean(item.needsWhyAnalysis));
    setFishboneModalOpen(true);
  };

  const handleSaveFishbone = () => {
    if (!fbFormCause.trim()) {
      onShowNotice('Uraian dugaan penyebab wajib diisi.');
      return;
    }

    const matchedObs = observations.find(o => o.id === fbFormSourceObsId);
    const sourceText = matchedObs
      ? `[${matchedObs.factor || 'Faktor'}] ${matchedObs.object || 'Objek'}: ${matchedObs.actual || ''}`
      : '';

    let updated: FishboneCauseItem[];
    if (editingFishboneId) {
      updated = fishboneCauses.map(item => {
        if (item.id === editingFishboneId) {
          return {
            ...item,
            category: fbFormCategory,
            cause: fbFormCause.trim(),
            evidence: fbFormEvidence.trim(),
            sourceObservationId: fbFormSourceObsId,
            sourceObservationText: sourceText,
            needsWhyAnalysis: fbFormNeedsWhy
          };
        }
        return item;
      });
      onShowNotice('Dugaan penyebab berhasil diperbarui.');
    } else {
      const newItem: FishboneCauseItem = {
        id: createId(),
        category: fbFormCategory,
        cause: fbFormCause.trim(),
        evidence: fbFormEvidence.trim(),
        sourceObservationId: fbFormSourceObsId,
        sourceObservationText: sourceText,
        needsWhyAnalysis: fbFormNeedsWhy
      };
      updated = [...fishboneCauses, newItem];
      onShowNotice('Dugaan penyebab berhasil ditambahkan ke Fishbone.');
    }

    saveFishboneCauses(updated);
    setFishboneModalOpen(false);
  };

  const handleDeleteFishbone = (id: string) => {
    const updated = fishboneCauses.filter(c => c.id !== id);
    saveFishboneCauses(updated);
    onShowNotice('Dugaan penyebab berhasil dihapus dari Fishbone.');
  };

  const handleToggleFishboneWhy = (id: string) => {
    const updated = fishboneCauses.map(c => {
      if (c.id === id) {
        return { ...c, needsWhyAnalysis: !c.needsWhyAnalysis };
      }
      return c;
    });
    saveFishboneCauses(updated);
  };

  const handleImportInfluentialFromStep2 = () => {
    if (influentialObservations.length === 0) {
      onShowNotice('Belum ada kondisi aktual berstatus Berpengaruh di Step 2.');
      return;
    }

    let addedCount = 0;
    const newItems: FishboneCauseItem[] = [...fishboneCauses];

    influentialObservations.forEach(obs => {
      const existing = newItems.find(item => item.sourceObservationId === obs.id || item.cause === obs.actual);
      if (!existing && (obs.actual || obs.object)) {
        const rawFactor = (obs.factor || 'Method').trim();
        const validCat = CATEGORIES.includes(rawFactor as any) ? (rawFactor as any) : 'Method';
        const causeDesc = obs.actual ? `${obs.object ? `${obs.object}: ` : ''}${obs.actual}` : (obs.object || 'Kondisi aktual');

        newItems.push({
          id: createId(),
          category: validCat,
          cause: causeDesc,
          evidence: obs.evidence ? `Referensi bukti Step 2 (${obs.placeDate || 'Foto/Dokumen'})` : '',
          sourceObservationId: obs.id || '',
          sourceObservationText: `[${validCat}] ${obs.object || 'Objek'}: ${obs.actual || ''}`,
          needsWhyAnalysis: true
        });
        addedCount++;
      }
    });

    if (addedCount > 0) {
      saveFishboneCauses(newItems);
      onShowNotice(`${addedCount} kondisi aktual berpengaruh dari Step 2 berhasil diimpor ke diagram Fishbone.`);
    } else {
      onShowNotice('Semua kondisi aktual berpengaruh dari Step 2 sudah ada dalam daftar Fishbone.');
    }
  };

  // --- TAB 2: WHY ANALYSIS HELPERS & TRACEABILITY ---
  // Precise observation tracing check: ID-first with text fallback
  const isObservationTraced = (obs: any) => {
    const obsId = (obs.id || '').trim().toLowerCase();
    const actualText = (obs.actual || '').trim().toLowerCase();
    const objectText = (obs.object || '').trim().toLowerCase();
    const combined = `${objectText}: ${actualText}`.trim().toLowerCase();

    return whyPaths.some(p => {
      const pId = (p.sourceActualId || '').trim().toLowerCase();
      if (obsId && pId && obsId === pId) return true;
      const pText = (p.sourceActualText || '').trim().toLowerCase();
      if (actualText && pText && (pText === actualText || pText.includes(actualText) || actualText.includes(pText))) return true;
      if (combined && pText && (pText === combined || pText.includes(combined))) return true;
      return false;
    });
  };

  const getObservationPaths = (obs: any) => {
    const obsId = (obs.id || '').trim().toLowerCase();
    const actualText = (obs.actual || '').trim().toLowerCase();
    const objectText = (obs.object || '').trim().toLowerCase();
    const combined = `${objectText}: ${actualText}`.trim().toLowerCase();

    return whyPaths.filter(p => {
      const pId = (p.sourceActualId || '').trim().toLowerCase();
      if (obsId && pId && obsId === pId) return true;
      const pText = (p.sourceActualText || '').trim().toLowerCase();
      if (actualText && pText && (pText === actualText || pText.includes(actualText) || actualText.includes(pText))) return true;
      if (combined && pText && (pText === combined || pText.includes(combined))) return true;
      return false;
    });
  };

  const tracedObservationsCount = useMemo(() => {
    return influentialObservations.filter(obs => isObservationTraced(obs)).length;
  }, [influentialObservations, whyPaths]);

  const untracedObservations = useMemo(() => {
    return influentialObservations.filter(obs => !isObservationTraced(obs));
  }, [influentialObservations, whyPaths]);

  const isAllInfluentialTraced = influentialObservations.length > 0 && tracedObservationsCount === influentialObservations.length;

  const handleStartWhyPathForObservation = (obs: any) => {
    const factor = obs.factor || 'Kondisi';
    const obj = obs.object ? `${obs.object}: ` : '';
    const actualText = `${obj}${obs.actual || ''}`;
    const pathTitle = `Jalur: ${actualText.slice(0, 40)}`;

    const newPath: WhyPathItem = {
      id: createId(),
      pathTitle,
      sourceActualId: obs.id || '',
      sourceActualText: actualText,
      sourceFactor: factor,
      sourceFishboneId: '',
      sourceFishboneCause: '',
      levels: [
        {
          level: 1,
          question: `Mengapa ${actualText} terjadi?`,
          answer: '',
          evidence: obs.evidence ? `Bukti awal dari Step 2` : '',
          isReviewed: false
        },
        {
          level: 2,
          question: 'Mengapa hal tersebut terjadi?',
          answer: '',
          evidence: '',
          isReviewed: false
        }
      ],
      rootCauseCandidate: '',
      isConcluded: false,
      needsFurtherAnalysis: false,
      conclusionNotes: '',
      needsReview: false,
      reviewReason: ''
    };

    const updated = [...whyPaths, newPath];
    saveWhyPaths(updated);
    onTabChange('why');
    onShowNotice(`Jalur Why Analysis untuk "${actualText.slice(0, 30)}..." berhasil dibuat.`);
  };

  const handleStartWhyPathFromFishbone = (item: FishboneCauseItem) => {
    const linkedObs = observations.find(o => o.id === item.sourceObservationId);
    const sourceText = linkedObs
      ? `[${linkedObs.factor || item.category}] ${linkedObs.object || 'Objek'}: ${linkedObs.actual || ''}`
      : item.sourceObservationText || item.cause;

    const newPath: WhyPathItem = {
      id: createId(),
      pathTitle: `Jalur: ${item.cause.slice(0, 35)}`,
      sourceActualId: item.sourceObservationId || '',
      sourceActualText: sourceText,
      sourceFactor: item.category,
      sourceFishboneId: item.id,
      sourceFishboneCause: item.cause,
      levels: [
        {
          level: 1,
          question: `Mengapa dugaan "${item.cause}" terjadi?`,
          answer: '',
          evidence: item.evidence ? `Dasar Fishbone: ${item.evidence}` : '',
          isReviewed: false
        },
        {
          level: 2,
          question: 'Mengapa demikian?',
          answer: '',
          evidence: '',
          isReviewed: false
        }
      ],
      rootCauseCandidate: '',
      isConcluded: false,
      needsFurtherAnalysis: false,
      conclusionNotes: '',
      needsReview: false,
      reviewReason: ''
    };

    const updated = [...whyPaths, newPath];
    saveWhyPaths(updated);
    onTabChange('why');
    onShowNotice(`Jalur Why Analysis untuk dugaan "${item.cause.slice(0, 30)}..." berhasil dibuat.`);
  };

  const handleAddWhyLevel = (pathId: string) => {
    const updated = whyPaths.map(p => {
      if (p.id === pathId) {
        const nextLevel = p.levels.length + 1;
        const prevAnswer = p.levels[p.levels.length - 1]?.answer;
        const prompt = prevAnswer?.trim()
          ? `Mengapa ${prevAnswer.slice(0, 30)}... terjadi?`
          : 'Mengapa penyebab tersebut terjadi?';

        const newLvl: WhyLevelItem = {
          level: nextLevel,
          question: prompt,
          answer: '',
          evidence: '',
          isReviewed: false
        };
        return {
          ...p,
          levels: [...p.levels, newLvl]
        };
      }
      return p;
    });
    saveWhyPaths(updated);
  };

  const handleRemoveWhyLevel = (pathId: string, levelIndex: number) => {
    const updated = whyPaths.map(p => {
      if (p.id === pathId) {
        if (p.levels.length <= 1) {
          onShowNotice('Minimal harus ada 1 level Why dalam setiap jalur.');
          return p;
        }
        const filtered = p.levels.filter((_, idx) => idx !== levelIndex);
        const renumbered = filtered.map((lvl, idx) => ({ ...lvl, level: idx + 1 }));
        return { ...p, levels: renumbered };
      }
      return p;
    });
    saveWhyPaths(updated);
  };

  const handleUpdateWhyLevel = (pathId: string, levelIndex: number, field: keyof WhyLevelItem, value: any) => {
    const updated = whyPaths.map(p => {
      if (p.id === pathId) {
        const newLevels = [...p.levels];
        if (newLevels[levelIndex]) {
          newLevels[levelIndex] = { ...newLevels[levelIndex], [field]: value };
        }
        return { ...p, levels: newLevels };
      }
      return p;
    });
    saveWhyPaths(updated);
  };

  const handleUpdateWhyPath = (pathId: string, updates: Partial<WhyPathItem>) => {
    const updated = whyPaths.map(p => {
      if (p.id === pathId) {
        return { ...p, ...updates };
      }
      return p;
    });
    saveWhyPaths(updated);
  };

  const handleDeleteWhyPath = (pathId: string) => {
    const target = whyPaths.find(p => p.id === pathId);
    if (!target) return;

    // Check if any rootCause is linked to this Why path
    const linkedRoots = rootCauses.filter(r => r.sourceWhyPathId === pathId);
    if (linkedRoots.length > 0) {
      // Flag linked root causes for review without deleting them
      const updatedRoots = rootCauses.map(r => {
        if (r.sourceWhyPathId === pathId) {
          return {
            ...r,
            needsReview: true,
            reviewReason: `Jalur Why Analysis rujukan ("${target.pathTitle || target.sourceActualText || 'Jalur'}") telah dihapus.`
          };
        }
        return r;
      });
      saveRootCauses(updatedRoots);
      onShowNotice(`Jalur Why Analysis dihapus. ${linkedRoots.length} akar masalah terkait tetap disimpan dan ditandai perlu peninjauan.`);
    } else {
      onShowNotice('Jalur Why Analysis berhasil dihapus.');
    }

    const updated = whyPaths.filter(p => p.id !== pathId);
    saveWhyPaths(updated);
  };

  const handlePromoteToRootCause = (path: WhyPathItem) => {
    const candidate = path.rootCauseCandidate?.trim();
    if (!candidate) {
      onShowNotice('Isi uraian temuan akar masalah pada kesimpulan jalur sebelum mengirim ke Tab Akar Penyebab.');
      return;
    }

    // Build why chain summary
    const chainItems = [path.sourceActualText, ...path.levels.map(l => l.answer.trim()).filter(Boolean), candidate].filter(Boolean);
    const whyChainStr = chainItems.join(' → ');

    // Match strictly by sourceWhyPathId as the primary stable relation key
    const existingIndex = rootCauses.findIndex(r => r.sourceWhyPathId === path.id);

    let updatedRoots: RootCauseItem[];
    if (existingIndex >= 0) {
      const existing = rootCauses[existingIndex];
      updatedRoots = [...rootCauses];
      updatedRoots[existingIndex] = {
        ...existing,
        rootCause: candidate,
        sourceActual: path.sourceActualText || existing.sourceActual,
        sourceWhyPathId: path.id,
        whyChain: whyChainStr || existing.whyChain,
        // PRESERVE user verification work: verification method, evidence, and status!
        verificationMethod: existing.verificationMethod || existing.verification || 'Uji coba kondisi & verifikasi data lapangan',
        verificationEvidence: existing.verificationEvidence || (path.levels[path.levels.length - 1]?.evidence || ''),
        status: existing.status || 'Belum diverifikasi',
        needsReview: false,
        reviewReason: undefined
      };
      onShowNotice('Akar masalah berhasil diselaraskan di Tab Akar Penyebab (status verifikasi dipertahankan).');
    } else {
      const newRoot: RootCauseItem = {
        id: createId(),
        rootCause: candidate,
        sourceActual: path.sourceActualText,
        sourceActualIds: path.sourceActualId ? [path.sourceActualId] : [],
        sourceWhyPathId: path.id,
        whyChain: whyChainStr,
        verificationMethod: 'Uji coba kondisi & verifikasi data lapangan',
        verificationEvidence: path.levels[path.levels.length - 1]?.evidence || '',
        verification: `Metode: Uji coba | Bukti: ${path.levels[path.levels.length - 1]?.evidence || 'Dokumen QC'}`,
        status: 'Belum diverifikasi', // STRICT: Default status must be 'Belum diverifikasi'
        needsReview: false,
        reviewReason: undefined
      };
      updatedRoots = [...rootCauses, newRoot];
      onShowNotice('Akar masalah berhasil didaftarkan ke Tab Akar Penyebab dengan status awal "Belum diverifikasi".');
    }

    // Also mark path as concluded
    handleUpdateWhyPath(path.id, { isConcluded: true });
    saveRootCauses(updatedRoots);
  };

  // --- TAB 3: AKAR PENYEBAB HELPERS ---
  const [rootCauseModalOpen, setRootCauseModalOpen] = useState(false);
  const [editingRootId, setEditingRootId] = useState<string | null>(null);
  const [rcFormText, setRcFormText] = useState('');
  const [rcFormSourceActual, setRcFormSourceActual] = useState('');
  const [rcFormWhyChain, setRcFormWhyChain] = useState('');
  const [rcFormMethod, setRcFormMethod] = useState('');
  const [rcFormEvidence, setRcFormEvidence] = useState('');
  const [rcFormStatus, setRcFormStatus] = useState<RootCauseItem['status']>('Belum diverifikasi');

  const openNewRootCauseModal = () => {
    setEditingRootId(null);
    setRcFormText('');
    setRcFormSourceActual(influentialObservations[0]?.actual || '');
    setRcFormWhyChain('');
    setRcFormMethod('Uji coba verifikasi lapangan');
    setRcFormEvidence('');
    setRcFormStatus('Belum diverifikasi');
    setRootCauseModalOpen(true);
  };

  const openEditRootCauseModal = (item: RootCauseItem) => {
    setEditingRootId(item.id);
    setRcFormText(item.rootCause);
    setRcFormSourceActual(item.sourceActual || '');
    setRcFormWhyChain(item.whyChain || '');
    setRcFormMethod(item.verificationMethod || item.verification || '');
    setRcFormEvidence(item.verificationEvidence || '');
    setRcFormStatus(item.status || 'Belum diverifikasi');
    setRootCauseModalOpen(true);
  };

  const handleSaveRootCause = () => {
    if (!rcFormText.trim()) {
      onShowNotice('Uraian akar penyebab wajib diisi.');
      return;
    }

    let updated: RootCauseItem[];
    if (editingRootId) {
      updated = rootCauses.map(r => {
        if (r.id === editingRootId) {
          return {
            ...r,
            rootCause: rcFormText.trim(),
            sourceActual: rcFormSourceActual.trim(),
            whyChain: rcFormWhyChain.trim(),
            verificationMethod: rcFormMethod.trim(),
            verificationEvidence: rcFormEvidence.trim(),
            verification: `Metode: ${rcFormMethod.trim()} | Bukti: ${rcFormEvidence.trim()}`,
            status: rcFormStatus,
            needsReview: false,
            reviewReason: undefined
          };
        }
        return r;
      });
      onShowNotice('Akar penyebab berhasil diperbarui.');
    } else {
      const newRoot: RootCauseItem = {
        id: createId(),
        rootCause: rcFormText.trim(),
        sourceActual: rcFormSourceActual.trim(),
        sourceActualIds: [],
        sourceWhyPathId: '',
        whyChain: rcFormWhyChain.trim(),
        verificationMethod: rcFormMethod.trim(),
        verificationEvidence: rcFormEvidence.trim(),
        verification: `Metode: ${rcFormMethod.trim()} | Bukti: ${rcFormEvidence.trim()}`,
        status: rcFormStatus,
        needsReview: false
      };
      updated = [...rootCauses, newRoot];
      onShowNotice('Akar penyebab baru berhasil ditambahkan.');
    }

    saveRootCauses(updated);
    setRootCauseModalOpen(false);
  };

  const handleDeleteRootCause = (id: string) => {
    // Check if referenced in Step 5
    const step5Alternatives = structuredTables[5]?.solutionAlternatives ?? [];
    const step5ActionPlan = structuredTables[5]?.actionPlan ?? [];
    const target = rootCauses.find(r => r.id === id);
    const targetName = (target?.rootCause ?? '').trim().toLowerCase();

    const matchedAlt = targetName ? step5Alternatives.filter(a => (a.rootCause ?? '').trim().toLowerCase() === targetName) : [];
    const matchedPlan = targetName ? step5ActionPlan.filter(p => (p.rootCause ?? '').trim().toLowerCase() === targetName) : [];
    const refCount = matchedAlt.length + matchedPlan.length;

    if (refCount > 0) {
      if (!window.confirm(`Perhatian: Akar masalah "${target?.rootCause}" sedang dirujuk pada Step 5 (${matchedAlt.length} alternatif solusi, ${matchedPlan.length} rencana aksi 5W2H).\n\nApakah Anda yakin ingin tetap menghapusnya? Rujukan di Step 5 akan memerlukan peninjauan ulang.`)) {
        return;
      }
    }

    const updated = rootCauses.filter(r => r.id !== id);
    saveRootCauses(updated);
    onShowNotice('Akar masalah berhasil dihapus.');
  };

  const handleSyncAllFromWhy = () => {
    const concludedPaths = whyPaths.filter(p => p.rootCauseCandidate?.trim());
    if (concludedPaths.length === 0) {
      onShowNotice('Belum ada temuan akar masalah pada kesimpulan jalur Why Analysis.');
      return;
    }

    let addedCount = 0;
    let updatedCount = 0;
    const updated = [...rootCauses];

    concludedPaths.forEach(p => {
      const candidate = p.rootCauseCandidate.trim();
      // Primary relation: match strictly by sourceWhyPathId
      const existingIndex = updated.findIndex(r => r.sourceWhyPathId === p.id);

      const chainItems = [p.sourceActualText, ...p.levels.map(l => l.answer.trim()).filter(Boolean), candidate].filter(Boolean);
      const whyChainStr = chainItems.join(' → ');

      if (existingIndex >= 0) {
        // Update candidate text & chain without overriding user's verification work!
        const existing = updated[existingIndex];
        updated[existingIndex] = {
          ...existing,
          rootCause: candidate,
          sourceActual: p.sourceActualText || existing.sourceActual,
          sourceWhyPathId: p.id,
          whyChain: whyChainStr || existing.whyChain,
          needsReview: false,
          reviewReason: undefined
        };
        updatedCount++;
      } else {
        // Add new root cause with strictly default 'Belum diverifikasi'
        updated.push({
          id: createId(),
          rootCause: candidate,
          sourceActual: p.sourceActualText,
          sourceActualIds: p.sourceActualId ? [p.sourceActualId] : [],
          sourceWhyPathId: p.id,
          whyChain: whyChainStr,
          verificationMethod: 'Uji coba kondisi & verifikasi data lapangan',
          verificationEvidence: p.levels[p.levels.length - 1]?.evidence || '',
          verification: `Metode: Uji coba | Bukti: ${p.levels[p.levels.length - 1]?.evidence || 'Dokumen QC'}`,
          status: 'Belum diverifikasi',
          needsReview: false
        });
        addedCount++;
      }
    });

    saveRootCauses(updated);
    if (addedCount > 0 && updatedCount > 0) {
      onShowNotice(`${addedCount} akar masalah baru ditambahkan, ${updatedCount} diselaraskan tanpa mengubah data verifikasi.`);
    } else if (addedCount > 0) {
      onShowNotice(`${addedCount} akar masalah baru dari Why Analysis berhasil disinkronkan ke daftar akar penyebab.`);
    } else {
      onShowNotice(`Semua (${updatedCount}) akar masalah diselaraskan dengan kesimpulan Why Analysis tanpa menghapus verifikasi.`);
    }
  };

  const verifiedRootsCount = rootCauses.filter(r => r.status === 'Didukung bukti').length;

  const tabDefs = [
    {
      id: 'fishbone' as const,
      label: 'Fishbone',
      count: fishboneCauses.length,
      badgeText: `${fishboneCauses.length} Dugaan`
    },
    {
      id: 'why' as const,
      label: 'Why Analysis',
      count: whyPaths.length,
      badgeText: `${tracedObservationsCount}/${influentialObservations.length || 0} Ditelusuri`
    },
    {
      id: 'akar' as const,
      label: 'Akar Penyebab',
      count: rootCauses.length,
      badgeText: `${verifiedRootsCount} Terverifikasi`
    }
  ];

  return (
    <div className="space-y-6">
      {/* 1. Compact QCC Context Summary */}
      <div className="rounded-xl border border-[#E8E1EF] bg-white p-3 sm:px-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#756B7D] min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-[#F1EAF8] px-2 py-0.5 text-[10px] font-bold text-[#4B1C75] shrink-0">
              <Info className="h-3 w-3 text-[#4B1C75]" />
              <span>Konteks QCC</span>
            </span>
            <span className="text-[#E8E1EF] hidden sm:inline">·</span>
            <span className="truncate max-w-[260px] sm:max-w-[420px]">
              <strong className="text-[#241B2B]">Tema:</strong> {themeContext || 'Belum dirumuskan di Step 1'}
            </span>
            <span className="text-[#E8E1EF] hidden sm:inline">·</span>
            <span className="font-semibold text-[#4B1C75] shrink-0">
              {influentialObservations.length} kondisi berpengaruh
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowContextDetail(prev => !prev)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B1C75] hover:text-[#4B1C75] transition hover:underline shrink-0"
          >
            <span>{showContextDetail ? 'Tutup konteks' : 'Lihat konteks'}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${showContextDetail ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {/* Expandable Context Detail */}
        {showContextDetail && (
          <div className="mt-3 pt-3 border-t border-[#F8F5FD] text-xs">
            <div className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-4 space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Tema QCC */}
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4B1C75] mb-0.5">
                    Tema QCC
                  </span>
                  <p className="font-semibold text-[#241B2B] leading-relaxed">
                    {themeContext || 'Tema belum dirumuskan di Step 1.'}
                  </p>
                </div>

                {/* 2. Fokus Pareto */}
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4B1C75] mb-0.5">
                    Fokus Pareto
                  </span>
                  <p className="text-[#241B2B] leading-relaxed">
                    {topParetoName ? (
                      <>
                        <span className="font-semibold">{topParetoName}</span>
                        {topBreakdownName && (
                          <span className="text-[#756B7D]"> · Breakdown: <strong className="text-[#241B2B]">{topBreakdownName}</strong></span>
                        )}
                      </>
                    ) : (
                      <span className="text-[#756B7D] italic">Belum ada kategori Pareto di Step 1.</span>
                    )}
                  </p>
                </div>

                {/* 3. Target */}
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4B1C75] mb-0.5">
                    Target
                  </span>
                  {targetMetric ? (
                    <div className="space-y-0.5">
                      <p className="font-semibold text-[#241B2B]">
                        {targetMetric} → {targetGoal} {targetUnit}
                      </p>
                      <p className="text-[11px] text-[#756B7D]">
                        Arah indikator: <span className="font-medium text-[#241B2B]">{targetDirection || 'Semakin rendah semakin baik'}</span>
                      </p>
                    </div>
                  ) : (
                    <p className="text-[#756B7D] italic">Target belum ditetapkan di Step 3.</p>
                  )}
                </div>

                {/* 4. Kondisi Berpengaruh */}
                <div>
                  <div className="flex items-center justify-between mb-0.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4B1C75]">
                      Kondisi Berpengaruh ({influentialObservations.length} dari Step 2)
                    </span>
                    {onNavigateToStep && (
                      <button
                        type="button"
                        onClick={() => onNavigateToStep(2)}
                        className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#4B1C75] hover:underline"
                      >
                        <span>Lihat Step 2</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                  {influentialObservations.length === 0 ? (
                    <p className="text-[#756B7D] italic">Belum ada kondisi berpengaruh yang ditandai di Step 2.</p>
                  ) : (
                    <ul className="mt-1 space-y-1 text-[11px] text-[#241B2B] max-h-28 overflow-y-auto pr-1">
                      {influentialObservations.map((obs, i) => (
                        <li key={obs.id || i} className="flex items-start gap-1.5 leading-snug">
                          <span className="text-[#4B1C75] font-bold mt-0.5 shrink-0">•</span>
                          <span className="break-words">
                            <strong className="text-[#241B2B]">[{obs.factor || '4M'}]</strong> {obs.object ? `${obs.object}: ` : ''}{obs.actual || ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Step 4 Tab Navigation (Consistent with Step 1 and Step 2) */}
      <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[#241B2B]">Bagian Analisis Step 4</h4>
            <p className="mt-1 text-xs text-[#756B7D]">
              Pilih tab untuk pemetaan dugaan (Fishbone), penelusuran sebab akibat (Why Analysis), atau verifikasi akar penyebab.
            </p>
          </div>
        </div>

        <nav aria-label="Tab Step 4" className="mt-3 flex flex-wrap gap-2">
          {tabDefs.map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                  active
                    ? 'border-[#4B1C75] bg-[#F1EAF8] text-[#4B1C75] font-bold shadow-2xs ring-1 ring-[#DDC9EB]/30'
                    : 'border-[#E8E1EF] bg-white text-[#756B7D] font-medium hover:bg-[#F8F5FC]'
                }`}
              >
                <span>{tab.label}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  active ? 'bg-[#8B3FC7] text-white' : 'bg-[#F8F5FD] text-[#756B7D]'
                }`}>
                  {tab.badgeText}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* 3. TAB 1: FISHBONE (Diagram Tulang Ikan 4M+1E) */}
      {activeTab === 'fishbone' && (
        <section className="space-y-5">
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#F8F5FD] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F1EAF8] text-xs font-bold text-[#4B1C75]">
                    1
                  </span>
                  <h4 className="text-sm font-bold text-[#241B2B]">
                    Pemetaan Dugaan Penyebab (Fishbone 4M+1E)
                  </h4>
                </div>
                <p className="mt-1 text-xs text-[#756B7D]">
                  Petakan dugaan penyebab berdasarkan faktor Man, Machine, Method, Material, dan Environment sebelum menentukan mana yang membutuhkan penelusuran lebih dalam di Why Analysis.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleImportInfluentialFromStep2}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDC9EB] bg-[#F1EAF8] px-3 py-2 text-xs font-bold text-[#4B1C75] hover:bg-[#F1EAF8] transition"
                  title="Salin kondisi berpengaruh Step 2 menjadi dugaan penyebab awal"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Impor Kondisi dari Step 2</span>
                </button>

                <button
                  type="button"
                  onClick={() => openNewFishboneModal()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7] transition shadow-xs"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Dugaan Penyebab</span>
                </button>
              </div>
            </div>

            {/* Fishbone Matrix by Category */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {CATEGORIES.map(category => {
                const causes = fishboneCauses.filter(c => c.category === category);
                const color = factorColors[category];

                return (
                  <div
                    key={category}
                    className="flex flex-col rounded-xl border border-[#E8E1EF] bg-white overflow-hidden shadow-2xs"
                  >
                    {/* Category Header */}
                    <div className={`flex items-center justify-between px-3.5 py-2.5 border-b ${color.bg} ${color.border}`}>
                      <div className="flex items-center gap-2">
                        <span className={`text-xs font-extrabold ${color.text}`}>
                          {category}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.2 text-[10px] font-bold text-[#756B7D] border border-slate-200">
                          {causes.length}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openNewFishboneModal(category)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/90 px-2 py-1 text-[11px] font-bold text-[#4B1C75] hover:bg-white shadow-2xs"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Tambah</span>
                      </button>
                    </div>

                    {/* Causes List */}
                    <div className="flex-1 p-3 space-y-2.5">
                      {causes.length === 0 ? (
                        <div className="py-6 text-center text-xs text-[#756B7D] italic">
                          Belum ada dugaan penyebab pada faktor {category}.
                        </div>
                      ) : (
                        causes.map(item => (
                          <div
                            key={item.id}
                            className={`rounded-lg border p-3 space-y-2 transition ${
                              item.needsWhyAnalysis ? 'border-amber-200 bg-amber-50/40' : 'border-[#E8E1EF] bg-[#F8F5FD]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-[#241B2B] leading-relaxed">
                                {item.cause}
                              </p>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openEditFishboneModal(item)}
                                  className="rounded p-1 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteFishbone(item.id)}
                                  className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                                  title="Hapus"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {item.evidence && (
                              <p className="text-[11px] text-[#756B7D] bg-white rounded-lg p-2 border border-[#E8E1EF]">
                                <strong className="text-[#241B2B]">Dasar / Bukti:</strong> {item.evidence}
                              </p>
                            )}

                            {item.sourceObservationText && (
                              <div
                                className="rounded-lg bg-blue-50/90 border border-blue-200/80 px-2.5 py-1.5 text-[11px] leading-snug text-blue-900"
                                title={item.sourceObservationText}
                              >
                                <span className="font-bold text-blue-700 mr-1.5">Rujukan Step 2:</span>
                                <span className="break-words font-medium text-blue-950">{item.sourceObservationText}</span>
                              </div>
                            )}

                            {/* Mark for Why Analysis Action */}
                            <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-[#F8F5FD]">
                              <button
                                type="button"
                                onClick={() => handleToggleFishboneWhy(item.id)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                                  item.needsWhyAnalysis
                                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                    : 'bg-white text-[#756B7D] border border-[#E8E1EF] hover:bg-[#F8F5FC]'
                                }`}
                              >
                                {item.needsWhyAnalysis ? (
                                  <>
                                    <Check className="h-3 w-3 text-amber-700" />
                                    <span>Lanjut ke Why Analysis</span>
                                  </>
                                ) : (
                                  <span>+ Tandai untuk Why Analysis</span>
                                )}
                              </button>

                              {item.needsWhyAnalysis && (
                                <button
                                  type="button"
                                  onClick={() => handleStartWhyPathFromFishbone(item)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#8B3FC7] px-2.5 py-1 text-[10px] font-bold text-white hover:bg-[#8B3FC7] transition shadow-2xs"
                                  title="Buat jalur Why Analysis untuk dugaan penyebab ini"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>Buat Jalur Why</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Fishbone Rule Reminder */}
            <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 flex items-start gap-2.5 text-xs text-[#756B7D]">
              <Info className="h-4 w-4 text-[#4B1C75] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Catatan Metodologi:</strong> Diagram Fishbone memetakan seluruh dugaan atau potensi penyebab masalah. Dugaan penyebab di tab ini <em>belum</em> dinyatakan sebagai akar masalah terverifikasi sampai dibuktikan melalui analisis Why-Why dan didukung bukti nyata pada tab berikutnya.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 4. TAB 2: WHY ANALYSIS (Penelusuran Sebab Akibat Why-Why) */}
      {activeTab === 'why' && (
        <section className="space-y-6">
          {/* Step 2 Influential Actuals Traceability Card */}
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-xs space-y-4">
            <div className="border-b border-[#F8F5FD] pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F1EAF8] text-xs font-bold text-[#4B1C75]">
                    2
                  </span>
                  <h4 className="text-sm font-bold text-[#241B2B]">
                    Keterlacakan Kondisi Aktual Berpengaruh (Step 2 → Step 4)
                  </h4>
                </div>

                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isAllInfluentialTraced
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}>
                  {tracedObservationsCount} dari {influentialObservations.length} Kondisi Ditelusuri
                </span>
              </div>
              <p className="mt-1 text-xs text-[#756B7D]">
                Sesuai aturan QCC, <strong>seluruh kondisi aktual yang berstatus Berpengaruh pada Step 2 wajib memiliki jalur penelusuran Why Analysis</strong> dan tidak boleh diabaikan.
              </p>
            </div>

            {influentialObservations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-5 text-center text-xs text-amber-800">
                <AlertTriangle className="h-5 w-5 text-amber-600 mx-auto mb-1.5" />
                <p className="font-bold">Belum ada observasi berstatus "Berpengaruh" di Step 2.</p>
                <p className="mt-1 text-[11px] text-amber-700">
                  Kembali ke Step 2 (Observasi 4M+1E) dan tandai kondisi aktual yang berpengaruh terhadap masalah tema.
                </p>
                {onNavigateToStep && (
                  <button
                    type="button"
                    onClick={() => onNavigateToStep(2)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#8B3FC7]"
                  >
                    Buka Step 2 Sekarang →
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {!isAllInfluentialTraced && untracedObservations.length > 0 && (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block font-bold">Perhatian: {untracedObservations.length} kondisi aktual berpengaruh belum memiliki jalur Why Analysis.</strong>
                      <p className="mt-0.5 text-[11px] text-amber-800">
                        Untuk memenuhi metodologi QCC, setiap kondisi berpengaruh wajib dianalisis hingga ke akar masalah sebelum melanjutkan ke Step 5.
                      </p>
                    </div>
                  </div>
                )}

                {influentialObservations.map((obs, idx) => {
                  const factor = obs.factor || 'Faktor';
                  const actual = obs.actual || 'Temuan aktual';
                  const object = obs.object || 'Objek';
                  const isTraced = isObservationTraced(obs);
                  const relatedPaths = getObservationPaths(obs);

                  return (
                    <div
                      key={obs.id || idx}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                        isTraced ? 'border-emerald-200 bg-emerald-50/30' : 'border-amber-300 bg-amber-50/60'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#8B3FC7] px-2 py-0.2 text-[10px] font-bold text-white">
                            #{idx + 1} {factor}
                          </span>
                          <span className="text-xs font-bold text-[#241B2B]">
                            {object}
                          </span>
                          <span className="text-xs text-[#756B7D]">
                            → {actual}
                          </span>
                        </div>
                        {obs.standard && (
                          <p className="text-[11px] text-[#756B7D]">
                            Standar: {obs.standard} · Tanggal: {obs.placeDate || '—'}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isTraced ? (
                          <>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{relatedPaths.length} Jalur Analisis</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => handleStartWhyPathForObservation(obs)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#4B1C75] bg-white px-2.5 py-1 text-xs font-bold text-[#4B1C75] hover:bg-[#F8F5FC]"
                              title="Tambah jalur analisis lain untuk kondisi ini (multi root-cause)"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>+ Jalur Lain</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleStartWhyPathForObservation(obs)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 shadow-2xs"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Mulai Why Analysis</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* List of Why Analysis Paths */}
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-[#241B2B]">
                  Daftar Jalur Why Analysis ({whyPaths.length} Jalur)
                </h4>
                <p className="text-xs text-[#756B7D]">
                  Setiap jalur menelusuri rantai sebab-akibat secara mendalam tanpa batasan kaku 5 level.
                </p>
              </div>

              {influentialObservations.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleStartWhyPathForObservation(influentialObservations[0])}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7] transition shadow-xs"
                >
                  <Plus className="h-4 w-4" />
                  <span>+ Buat Jalur Analisis Baru</span>
                </button>
              )}
            </div>

            {whyPaths.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E8E1EF] bg-[#F8F5FD] p-8 text-center text-xs text-[#756B7D]">
                <GitBranch className="h-8 w-8 text-[#4B1C75] mx-auto mb-2 opacity-60" />
                <h5 className="text-sm font-bold text-[#241B2B]">Belum ada jalur Why Analysis</h5>
                <p className="mt-1 text-[#756B7D]">
                  Klik tombol "Mulai Why Analysis" pada daftar kondisi aktual di atas untuk mulai menelusuri sebab akibat.
                </p>
              </div>
            ) : (
              whyPaths.map((path, pathIdx) => (
                <div
                  key={path.id || pathIdx}
                  className="rounded-xl border border-[#E8E1EF] bg-white shadow-xs overflow-hidden"
                >
                  {/* Path Card Header */}
                  <div className="border-b border-[#F8F5FD] bg-[#F8F5FD] px-4 py-3.5 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#8B3FC7] text-[10px] font-bold text-white">
                          #{pathIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={path.pathTitle || ''}
                          onChange={e => handleUpdateWhyPath(path.id, { pathTitle: e.target.value })}
                          placeholder="Judul Jalur Analisis"
                          className="font-bold text-xs sm:text-sm text-[#241B2B] bg-transparent border-b border-dashed border-transparent hover:border-[#E8E1EF] focus:border-[#8B3FC7] outline-none px-1"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#756B7D]">
                        <span>Kondisi Awal (Step 2):</span>
                        <strong className="text-[#4B1C75]">{path.sourceActualText || 'Belum dipilih'}</strong>

                        {/* Source Step 2 Observation Integrity Indicators */}
                        {(() => {
                          if (!path.sourceActualId) return null;
                          const matchedObs = observations.find(o => o.id === path.sourceActualId);
                          if (!matchedObs) {
                            return (
                              <span className="inline-flex items-center gap-1 rounded bg-rose-50 border border-rose-200 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                <AlertTriangle className="h-3 w-3 text-rose-600" />
                                <span>Sumber Step 2 dihapus</span>
                              </span>
                            );
                          }
                          if ((matchedObs.influential ?? '').trim() !== 'Ya') {
                            return (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                                <AlertTriangle className="h-3 w-3 text-amber-600" />
                                <span>Diubah ke Bukan Berpengaruh</span>
                              </span>
                            );
                          }
                          const latestText = `${matchedObs.object ? `${matchedObs.object}: ` : ''}${matchedObs.actual || ''}`.trim();
                          if (latestText && latestText !== (path.sourceActualText || '').trim()) {
                            return (
                              <button
                                type="button"
                                onClick={() => {
                                  handleUpdateWhyPath(path.id, { sourceActualText: latestText });
                                  onShowNotice('Rujukan kondisi Step 2 berhasil diperbarui.');
                                }}
                                className="inline-flex items-center gap-1 rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                                title="Klik untuk menyelaraskan teks dari Step 2"
                              >
                                <RefreshCw className="h-2.5 w-2.5" />
                                <span>Perbarui Teks Step 2</span>
                              </button>
                            );
                          }
                          return null;
                        })()}

                        {path.sourceFishboneCause && (
                          <span className="inline-flex items-center gap-1 rounded bg-purple-50 border border-purple-200 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
                            <span>Fishbone:</span>
                            <span className="truncate max-w-[150px]">{path.sourceFishboneCause}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        path.isConcluded
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                          : 'bg-amber-50 text-amber-800 border border-amber-300'
                      }`}>
                        {path.isConcluded ? '✓ Analisis Selesai' : 'Dalam Proses'}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleDeleteWhyPath(path.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                        title="Hapus jalur ini"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Why Chain Steps */}
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="space-y-3">
                      {path.levels.map((lvl, lvlIdx) => (
                        <div
                          key={lvlIdx}
                          className="relative pl-6 sm:pl-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-6 before:bottom-0 before:w-0.5 before:bg-[#E8E1EF] last:before:hidden"
                        >
                          {/* Step Number Dot */}
                          <span className="absolute left-0 top-1 flex h-5 w-5 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-[#8B3FC7] text-[10px] sm:text-xs font-bold text-white shadow-xs">
                            W{lvl.level}
                          </span>

                          <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 sm:p-4 space-y-3">
                            {/* Question & Delete */}
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={lvl.question}
                                onChange={e => handleUpdateWhyLevel(path.id, lvlIdx, 'question', e.target.value)}
                                placeholder={`Pertanyaan Why ${lvl.level}`}
                                className="w-full text-xs font-bold text-[#4B1C75] bg-transparent outline-none border-b border-transparent hover:border-[#E8E1EF] focus:border-[#8B3FC7]"
                              />

                              {path.levels.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveWhyLevel(path.id, lvlIdx)}
                                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-800 shrink-0"
                                >
                                  Hapus Why
                                </button>
                              )}
                            </div>

                            {/* Answer Statement */}
                            <div>
                              <label className="block text-[11px] font-semibold text-[#756B7D] mb-1">
                                Uraian Penyebab (Jawaban Why {lvl.level}) <span className="text-rose-600">*</span>
                              </label>
                              <textarea
                                rows={2}
                                value={lvl.answer}
                                onChange={e => handleUpdateWhyLevel(path.id, lvlIdx, 'answer', e.target.value)}
                                placeholder={`Uraikan mengapa hal tersebut terjadi pada level ${lvl.level}...`}
                                className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs text-[#241B2B] outline-none focus:border-[#8B3FC7] focus:ring-1 focus:ring-[#8B3FC7]"
                              />
                            </div>

                            {/* Evidence & Verification status for this step */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                              <div>
                                <label className="block text-[10px] font-bold text-[#756B7D] mb-0.5">
                                  Bukti Pengamatan / Uji Coba / Data Lapangan
                                </label>
                                <input
                                  type="text"
                                  value={lvl.evidence || ''}
                                  onChange={e => handleUpdateWhyLevel(path.id, lvlIdx, 'evidence', e.target.value)}
                                  placeholder="Contoh: Logsheet mesin, foto temuan, hasil pengukuran"
                                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1.5 text-xs text-[#241B2B] outline-none focus:border-[#8B3FC7]"
                                />
                              </div>

                              <div className="flex items-center gap-2 self-end pb-1.5">
                                <label className="flex items-center gap-2 text-xs text-[#241B2B] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(lvl.isReviewed)}
                                    onChange={e => handleUpdateWhyLevel(path.id, lvlIdx, 'isReviewed', e.target.checked)}
                                    className="h-4 w-4 rounded accent-[#8B3FC7]"
                                  />
                                  <span className="text-[11px] font-semibold">Telah ditinjau & didukung fakta</span>
                                </label>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Add Why Level Action */}
                    <div className="pl-6 sm:pl-8">
                      <button
                        type="button"
                        onClick={() => handleAddWhyLevel(path.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#4B1C75] bg-[#F1EAF8] px-3.5 py-2 text-xs font-bold text-[#4B1C75] hover:bg-[#F1EAF8] transition"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Tambah Level Why (Why {path.levels.length + 1})</span>
                      </button>
                    </div>

                    {/* Path Conclusion & Root Cause Candidate */}
                    <div className="mt-4 rounded-xl border-2 border-[#DDC9EB] bg-[#F1EAF8] p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-[#4B1C75]">
                          <ShieldCheck className="h-4 w-4 text-[#4B1C75]" />
                          <span>Kesimpulan Akar Masalah Jalur Ini</span>
                        </div>

                        <label className="flex items-center gap-2 text-xs font-bold text-[#241B2B] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={path.isConcluded}
                            onChange={e => handleUpdateWhyPath(path.id, { isConcluded: e.target.checked })}
                            className="h-4 w-4 rounded accent-[#8B3FC7]"
                          />
                          <span>Jalur Selesai (Akar Masalah Ditemukan)</span>
                        </label>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#241B2B] mb-1">
                          Rumusan Temuan Akar Masalah <span className="text-rose-600">*</span>
                        </label>
                        <textarea
                          rows={2}
                          value={path.rootCauseCandidate || ''}
                          onChange={e => handleUpdateWhyPath(path.id, { rootCauseCandidate: e.target.value })}
                          placeholder="Tuliskan akar masalah mendasar yang ditemukan setelah rantai Why selesai..."
                          className="w-full rounded-lg border border-[#4B1C75] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#241B2B] outline-none focus:ring-2 focus:ring-[#8B3FC7]/20"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <label className="flex items-center gap-2 text-[11px] text-[#756B7D] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(path.needsFurtherAnalysis)}
                            onChange={e => handleUpdateWhyPath(path.id, { needsFurtherAnalysis: e.target.checked })}
                            className="h-3.5 w-3.5 rounded accent-amber-600"
                          />
                          <span>Masih memerlukan analisis atau eksperimen lanjutan</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => handlePromoteToRootCause(path)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7] transition shadow-xs"
                        >
                          <CornerDownRight className="h-4 w-4" />
                          <span>Kirim / Sinkronkan ke Tab Akar Penyebab</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* 5. TAB 3: AKAR PENYEBAB (Daftar & Verifikasi Akar Masalah untuk Step 5) */}
      {activeTab === 'akar' && (
        <section className="space-y-6">
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#F8F5FD] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F1EAF8] text-xs font-bold text-[#4B1C75]">
                    3
                  </span>
                  <h4 className="text-sm font-bold text-[#241B2B]">
                    Daftar Akar Masalah & Hasil Verifikasi (Step 4 → Step 5)
                  </h4>
                </div>
                <p className="mt-1 text-xs text-[#756B7D]">
                  Seluruh akar masalah yang teridentifikasi ditampilkan secara lengkap. <strong>Tidak ada pemilihan tunggal</strong>; semua akar masalah yang valid diteruskan ke Step 5 (Rencana Penanggulangan).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncAllFromWhy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3 py-2 text-xs font-bold text-[#4B1C75] hover:bg-[#F1EAF8] transition"
                  title="Ambil seluruh temuan akar masalah dari kesimpulan Why Analysis"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sinkronkan dari Why Analysis</span>
                </button>

                <button
                  type="button"
                  onClick={openNewRootCauseModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B3FC7] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7] transition shadow-xs"
                >
                  <Plus className="h-4 w-4" />
                  <span>Tambah Akar Masalah</span>
                </button>
              </div>
            </div>

            {/* Verification Status Badges Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#E8E1EF] bg-white p-3">
                <span className="block text-[10px] font-bold uppercase text-[#756B7D]">Total Akar Masalah</span>
                <span className="mt-0.5 block text-base font-extrabold text-[#241B2B]">
                  {rootCauses.length}
                </span>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <span className="block text-[10px] font-bold uppercase text-emerald-800">Didukung Bukti</span>
                <span className="mt-0.5 block text-base font-extrabold text-emerald-700">
                  {rootCauses.filter(r => r.status === 'Didukung bukti').length}
                </span>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <span className="block text-[10px] font-bold uppercase text-amber-800">Perlu Analisis Lanjutan</span>
                <span className="mt-0.5 block text-base font-extrabold text-amber-700">
                  {rootCauses.filter(r => r.status === 'Perlu analisis lanjutan').length}
                </span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="block text-[10px] font-bold uppercase text-slate-600">Belum Diverifikasi</span>
                <span className="mt-0.5 block text-base font-extrabold text-slate-700">
                  {rootCauses.filter(r => r.status === 'Belum diverifikasi').length}
                </span>
              </div>
            </div>

            {/* Root Causes Table */}
            {rootCauses.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E8E1EF] p-8 text-center text-xs text-[#756B7D]">
                <ShieldCheck className="h-8 w-8 text-[#4B1C75] mx-auto mb-2 opacity-60" />
                <h5 className="text-sm font-bold text-[#241B2B]">Belum ada akar masalah yang didaftarkan</h5>
                <p className="mt-1 text-[#756B7D]">
                  Klik tombol "Sinkronkan dari Why Analysis" atau "+ Tambah Akar Masalah" di atas.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {rootCauses.map((rc, idx) => (
                  <div
                    key={rc.id || idx}
                    className={`rounded-xl border bg-white p-4 shadow-2xs space-y-3 transition hover:border-[#8B3FC7] ${
                      rc.needsReview ? 'border-rose-300 ring-1 ring-rose-200' : 'border-[#E8E1EF]'
                    }`}
                  >
                    {rc.needsReview && (
                      <div className="rounded-lg border border-rose-300 bg-rose-50 p-2.5 flex items-start gap-2 text-xs text-rose-900">
                        <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <strong className="block font-bold">Perlu Ditinjau Ulang:</strong>
                          <p className="text-[11px] text-rose-800">{rc.reviewReason || 'Jalur Why Analysis rujukan telah dihapus atau mengalami perubahan.'}</p>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#8B3FC7] text-[10px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <h5 className="text-sm font-bold text-[#241B2B]">
                            {rc.rootCause}
                          </h5>
                        </div>

                        {rc.sourceActual && (
                          <div className="flex items-start gap-1.5 text-xs text-[#756B7D]">
                            <span className="font-semibold text-[#756B7D] shrink-0 mt-0.5">Kondisi Aktual:</span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-800 break-words" title={rc.sourceActual}>
                              {rc.sourceActual}
                            </span>
                          </div>
                        )}

                        {rc.whyChain && (
                          <p className="text-[11px] text-[#756B7D] italic">
                            Alur Why: {rc.whyChain}
                          </p>
                        )}

                        {/* Why Path Link Integrity Check */}
                        {(() => {
                          if (!rc.sourceWhyPathId) return null;
                          const linkedWhy = whyPaths.find(p => p.id === rc.sourceWhyPathId);
                          if (!linkedWhy) {
                            return (
                              <div className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                <AlertTriangle className="h-3 w-3 text-amber-600" />
                                <span>Jalur Why asal tidak ditemukan (dihapus)</span>
                              </div>
                            );
                          }
                          const whyCandidate = (linkedWhy.rootCauseCandidate || '').trim();
                          if (whyCandidate && whyCandidate !== (rc.rootCause || '').trim()) {
                            return (
                              <div className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2 text-[11px] text-amber-900">
                                <span>Kesimpulan di Why Analysis telah diedit: <strong>"{whyCandidate}"</strong></span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = rootCauses.map(r => r.id === rc.id ? { ...r, rootCause: whyCandidate } : r);
                                    saveRootCauses(updated);
                                    onShowNotice('Uraian akar masalah diselaraskan dengan Why Analysis.');
                                  }}
                                  className="font-bold underline text-[#4B1C75] hover:text-[#4B1C75]"
                                >
                                  Selaraskan Sekarang
                                </button>
                              </div>
                            );
                          }
                          return null;
                        })()}
                      </div>

                      {/* Verification Status Selector */}
                      <div className="flex items-center gap-2 shrink-0 self-start">
                        <select
                          value={rc.status || 'Belum diverifikasi'}
                          onChange={e => {
                            const updated = rootCauses.map(r => r.id === rc.id ? { ...r, status: e.target.value as any } : r);
                            saveRootCauses(updated);
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold outline-none cursor-pointer ${
                            rc.status === 'Didukung bukti'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : rc.status === 'Tidak didukung bukti'
                              ? 'border-rose-300 bg-rose-50 text-rose-800'
                              : rc.status === 'Perlu analisis lanjutan'
                              ? 'border-amber-300 bg-amber-50 text-amber-800'
                              : 'border-slate-300 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <option value="Belum diverifikasi">Belum diverifikasi</option>
                          <option value="Didukung bukti">Didukung bukti (Terverifikasi)</option>
                          <option value="Perlu analisis lanjutan">Perlu analisis lanjutan</option>
                          <option value="Tidak didukung bukti">Tidak didukung bukti (Gugur)</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => openEditRootCauseModal(rc)}
                          className="rounded p-1 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]"
                          title="Edit"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRootCause(rc.id)}
                          className="rounded p-1 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                          title="Hapus"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Method & Evidence Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#F8F5FD] text-xs">
                      <div className="rounded-lg bg-[#F8F5FD] p-2.5 border border-[#F8F5FD]">
                        <span className="block text-[10px] font-bold uppercase text-[#756B7D]">Metode Verifikasi</span>
                        <span className="mt-0.5 block font-medium text-[#241B2B]">
                          {rc.verificationMethod || rc.verification || 'Belum diisi'}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#F8F5FD] p-2.5 border border-[#F8F5FD]">
                        <span className="block text-[10px] font-bold uppercase text-[#756B7D]">Bukti Verifikasi</span>
                        <span className="mt-0.5 block font-medium text-[#241B2B]">
                          {rc.verificationEvidence || 'Belum diisi'}
                        </span>
                      </div>
                    </div>

                    {/* Step 5 Readiness Badge with Reference Counter */}
                    {(() => {
                      const step5Alternatives = structuredTables[5]?.solutionAlternatives ?? [];
                      const step5ActionPlan = structuredTables[5]?.actionPlan ?? [];
                      const rcName = (rc.rootCause ?? '').trim().toLowerCase();
                      const altCount = rcName ? step5Alternatives.filter(a => (a.rootCause ?? '').trim().toLowerCase() === rcName).length : 0;
                      const planCount = rcName ? step5ActionPlan.filter(p => (p.rootCause ?? '').trim().toLowerCase() === rcName).length : 0;

                      return (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B1C75] bg-[#F1EAF8] rounded-lg px-3 py-1.5 border border-[#DDC9EB]">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="flex items-center gap-1 font-semibold">
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#4B1C75]" />
                              <span>Tersedia sebagai rujukan di Step 5</span>
                            </span>
                            {(altCount > 0 || planCount > 0) && (
                              <span className="rounded-full bg-white border border-[#4B1C75] px-2 py-0.2 text-[10px] font-bold text-[#4B1C75]">
                                Dirujuk: {altCount} Solusi · {planCount} Rencana 5W2H
                              </span>
                            )}
                          </div>

                          {onNavigateToStep && (
                            <button
                              type="button"
                              onClick={() => onNavigateToStep(5)}
                              className="font-bold underline hover:text-[#4B1C75]"
                            >
                              Ke Step 5 →
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}

            {/* Substantive judgment notice */}
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
              <Info className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Prinsip Penilaian QCC:</strong> Sistem memeriksa kelengkapan data verifikasi, namun kelengkapan isian tidak otomatis membuktikan kebenaran akar masalah. Penilaian substantif atas ketepatan akar masalah tetap menjadi tanggung jawab Circle bersama Reviewer/Facilitator.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* MODAL 1: Tambah / Edit Fishbone */}
      {fishboneModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setFishboneModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#F8F5FD] pb-3">
              <h4 className="text-sm font-bold text-[#241B2B]">
                {editingFishboneId ? 'Edit Dugaan Penyebab (Fishbone)' : 'Tambah Dugaan Penyebab (Fishbone)'}
              </h4>
              <button
                type="button"
                onClick={() => setFishboneModalOpen(false)}
                className="text-xs font-bold text-[#756B7D] hover:text-[#241B2B]"
              >
                Tutup ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Kategori Faktor 4M+1E <span className="text-rose-600">*</span>
                </label>
                <select
                  value={fbFormCategory}
                  onChange={e => setFbFormCategory(e.target.value as any)}
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Uraian Dugaan Penyebab <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={3}
                  value={fbFormCause}
                  onChange={e => setFbFormCause(e.target.value)}
                  placeholder="Contoh: Suhu pemanasan nozzle tidak stabil, Operator belum mengikuti pelatihan SOP baru..."
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Bukti Pendukung / Dasar Analisis
                </label>
                <input
                  type="text"
                  value={fbFormEvidence}
                  onChange={e => setFbFormEvidence(e.target.value)}
                  placeholder="Contoh: Hasil check sheet harian, rekaman log mesin, visual inspection"
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Tautkan ke Observasi Step 2 (Opsional)
                </label>
                <select
                  value={fbFormSourceObsId}
                  onChange={e => setFbFormSourceObsId(e.target.value)}
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                >
                  <option value="">Tidak ditautkan langsung</option>
                  {observations.map((obs, i) => (
                    <option key={obs.id || i} value={obs.id}>
                      [{obs.factor || '4M'}] {obs.object || 'Objek'}: {(obs.actual || '').slice(0, 45)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-1">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-[#241B2B]">
                  <input
                    type="checkbox"
                    checked={fbFormNeedsWhy}
                    onChange={e => setFbFormNeedsWhy(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#8B3FC7]"
                  />
                  <span>Tandai untuk dianalisis lebih dalam pada Why Analysis</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#F8F5FD] pt-3">
              <button
                type="button"
                onClick={() => setFishboneModalOpen(false)}
                className="rounded-lg border border-[#E8E1EF] px-3.5 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveFishbone}
                className="rounded-lg bg-[#8B3FC7] px-4 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7]"
              >
                Simpan Dugaan Penyebab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Tambah / Edit Root Cause */}
      {rootCauseModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => setRootCauseModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#F8F5FD] pb-3">
              <h4 className="text-sm font-bold text-[#241B2B]">
                {editingRootId ? 'Edit Akar Penyebab & Verifikasi' : 'Tambah Akar Penyebab Baru'}
              </h4>
              <button
                type="button"
                onClick={() => setRootCauseModalOpen(false)}
                className="text-xs font-bold text-[#756B7D] hover:text-[#241B2B]"
              >
                Tutup ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Uraian Akar Masalah Terverifikasi <span className="text-rose-600">*</span>
                </label>
                <textarea
                  rows={2}
                  value={rcFormText}
                  onChange={e => setRcFormText(e.target.value)}
                  placeholder="Contoh: Sensor termokopel aus sehingga pembacaan suhu melonjak dan PID controller salah merespons"
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Rujukan Kondisi Aktual Step 2
                </label>
                <input
                  type="text"
                  value={rcFormSourceActual}
                  onChange={e => setRcFormSourceActual(e.target.value)}
                  placeholder="Kondisi aktual terkait di Step 2"
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Ringkasan Alur Why-Why
                </label>
                <input
                  type="text"
                  value={rcFormWhyChain}
                  onChange={e => setRcFormWhyChain(e.target.value)}
                  placeholder="Contoh: Suhu naik → Sensor kotor → Kalibrasi tertunda → SOP tidak ada"
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#241B2B] mb-1">
                    Metode Verifikasi
                  </label>
                  <input
                    type="text"
                    value={rcFormMethod}
                    onChange={e => setRcFormMethod(e.target.value)}
                    placeholder="Contoh: Uji coba parameter, inspeksi visual"
                    className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#241B2B] mb-1">
                    Status Verifikasi
                  </label>
                  <select
                    value={rcFormStatus}
                    onChange={e => setRcFormStatus(e.target.value as any)}
                    className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs font-bold outline-none focus:border-[#8B3FC7]"
                  >
                    <option value="Belum diverifikasi">Belum diverifikasi</option>
                    <option value="Didukung bukti">Didukung bukti (Terverifikasi)</option>
                    <option value="Perlu analisis lanjutan">Perlu analisis lanjutan</option>
                    <option value="Tidak didukung bukti">Tidak didukung bukti (Gugur)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#241B2B] mb-1">
                  Bukti Verifikasi Lapangan
                </label>
                <textarea
                  rows={2}
                  value={rcFormEvidence}
                  onChange={e => setRcFormEvidence(e.target.value)}
                  placeholder="Cantumkan nomor dokumen, data pengujian, atau referensi foto bukti..."
                  className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-2 text-xs outline-none focus:border-[#8B3FC7]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-[#F8F5FD] pt-3">
              <button
                type="button"
                onClick={() => setRootCauseModalOpen(false)}
                className="rounded-lg border border-[#E8E1EF] px-3.5 py-2 text-xs font-semibold text-[#756B7D] hover:bg-[#F8F5FC]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveRootCause}
                className="rounded-lg bg-[#8B3FC7] px-4 py-2 text-xs font-bold text-white hover:bg-[#8B3FC7]"
              >
                Simpan Akar Masalah
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

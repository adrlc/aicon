import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Plus,
  Trash2,
  Edit3,
  ArrowRight,
  Info,
  Calendar,
  MapPin,
  User,
  Wrench,
  ChevronDown,
  X,
  Star,
  Check,
  AlertCircle
} from 'lucide-react';
import { ProjectData } from '../../types/circle';

import {
  Step4RootCauseSummary,
  EvaluationAspect,
  SolutionAlternativeItem,
  RootCauseSolutionDecision,
  ImprovementActionPlanItem,
  STANDARD_ASPECTS,
  computeAverageScore,
  findHighestScoringAlternativeId,
  isAlternativeNonHighest,
  getRootCauseHandlingStatus as getRootCauseHandlingStatusUtil,
  applyAlternativeDeletion
} from './step5Utils';
import { generateStableId } from '../../lib/stableId';

export type {
  Step4RootCauseSummary,
  EvaluationAspect,
  SolutionAlternativeItem,
  RootCauseSolutionDecision,
  ImprovementActionPlanItem
};
export { STANDARD_ASPECTS };

export interface Step5ImprovementPlanWorkspaceProps {
  structuredTables: Record<number, Record<string, any[]>>;
  draftValues: Record<number, Record<string, string>>;
  onUpdateStructuredTable: (step: number, fieldId: string, rows: any[]) => void;
  onUpdateDraftValue: (step: number, fieldId: string, value: string) => void;
  onShowNotice: (msg: string) => void;
  project: ProjectData | null;
  activeTab: 'coverage' | 'alternatives' | 'plan';
  onTabChange: (tab: 'coverage' | 'alternatives' | 'plan') => void;
  onNavigateToStep: (stepNumber: number) => void;
}

const createId = () => generateStableId('s5');

export const Step5ImprovementPlanWorkspace: React.FC<Step5ImprovementPlanWorkspaceProps> = ({
  structuredTables,
  draftValues,
  onUpdateStructuredTable,
  onUpdateDraftValue,
  onShowNotice,
  activeTab,
  onTabChange,
  onNavigateToStep
}) => {
  // Collapsible guidance toggles (collapsed by default)
  const [showGuidance, setShowGuidance] = useState(false);
  const [show5W2HGuidance, setShow5W2HGuidance] = useState(false);

  // Extract Step 4 Root Causes
  const step4RawRootCauses = structuredTables[4]?.rootCauses ?? [];
  const rootCauses: Step4RootCauseSummary[] = useMemo(() => {
    if (Array.isArray(step4RawRootCauses) && step4RawRootCauses.length > 0) {
      return step4RawRootCauses
        .filter(r => (r.rootCause ?? '').trim())
        .map((r, idx) => ({
          id: r.id || `rc-${idx + 1}`,
          rootCause: r.rootCause || '',
          sourceActual: r.sourceActual || '',
          whyChain: r.whyChain || '',
          verificationEvidence: r.verificationEvidence || r.verification || '',
          verification: r.verification || '',
          status: r.status || 'Belum diverifikasi'
        }));
    }
    return [];
  }, [step4RawRootCauses]);

  // Selected Root Cause for Tab 2 Evaluation
  const [selectedRootCauseId, setSelectedRootCauseId] = useState<string>('');

  // Keep selected root cause valid
  useEffect(() => {
    if (rootCauses.length > 0) {
      if (!selectedRootCauseId || !rootCauses.some(r => r.id === selectedRootCauseId)) {
        setSelectedRootCauseId(rootCauses[0].id);
      }
    } else {
      setSelectedRootCauseId('');
    }
  }, [rootCauses, selectedRootCauseId]);

  // Load Aspects from structuredTables[5]
  const rawAspects = structuredTables[5]?.aspects;
  const aspects: EvaluationAspect[] = useMemo(() => {
    if (Array.isArray(rawAspects) && rawAspects.length > 0) {
      return rawAspects.map(a => ({
        id: a.id || createId(),
        rootCauseId: a.rootCauseId,
        name: a.name || '',
        isCustom: Boolean(a.isCustom === true || a.isCustom === 'Ya'),
        definition: a.definition || '',
        direction: a.direction || 'Skor lebih tinggi berarti kondisi lebih baik',
        score1Guide: a.score1Guide || '',
        score10Guide: a.score10Guide || '',
        intermediateGuide: a.intermediateGuide || '',
        unit: a.unit || ''
      }));
    }
    return STANDARD_ASPECTS;
  }, [rawAspects]);

  // Load Alternatives from structuredTables[5]
  const rawAlternatives = structuredTables[5]?.solutionAlternatives;
  const alternatives: SolutionAlternativeItem[] = useMemo(() => {
    if (Array.isArray(rawAlternatives) && rawAlternatives.length > 0) {
      return rawAlternatives.map((alt, i) => {
        let scores: Record<string, number | null> = {};
        if (alt.scores && typeof alt.scores === 'object') {
          scores = alt.scores;
        } else if (alt.scoresJson) {
          try {
            scores = JSON.parse(alt.scoresJson);
          } catch {
            scores = {};
          }
        } else if (alt.score && Number.isFinite(Number(alt.score))) {
          scores['aspect-cost'] = Number(alt.score);
        }

        return {
          id: alt.id || `alt-${i + 1}`,
          rootCauseId: alt.rootCauseId || (rootCauses.find(r => r.rootCause === alt.rootCause)?.id || ''),
          rootCauseName: alt.rootCause || alt.rootCauseName || '',
          name: alt.name || alt.alternative || '',
          description: alt.description || alt.reason || '',
          pros: alt.pros || '',
          cons: alt.cons || '',
          scores
        };
      });
    }
    return [];
  }, [rawAlternatives, rootCauses]);

  // Load Decisions (selected solutions) from structuredTables[5]
  const rawDecisions = structuredTables[5]?.evaluations;
  const decisions: Record<string, RootCauseSolutionDecision> = useMemo(() => {
    const map: Record<string, RootCauseSolutionDecision> = {};
    if (Array.isArray(rawDecisions) && rawDecisions.length > 0) {
      rawDecisions.forEach(d => {
        if (d.rootCauseId) {
          map[d.rootCauseId] = {
            rootCauseId: d.rootCauseId,
            selectedSolutionId: d.selectedSolutionId || null,
            selectionReason: d.selectionReason || '',
            nonHighestCategory: d.nonHighestCategory || '',
            nonHighestReason: d.nonHighestReason || ''
          };
        }
      });
    }
    return map;
  }, [rawDecisions]);

  // Load Action Plans from structuredTables[5]
  const rawActionPlans = structuredTables[5]?.actionPlan;
  const actionPlans: ImprovementActionPlanItem[] = useMemo(() => {
    if (Array.isArray(rawActionPlans) && rawActionPlans.length > 0) {
      return rawActionPlans.map((p, i) => {
        let rootCauseIds: string[] = [];
        if (Array.isArray(p.rootCauseIds)) {
          rootCauseIds = p.rootCauseIds;
        } else if (p.rootCauseId) {
          rootCauseIds = [p.rootCauseId];
        } else if (p.rootCause) {
          const matched = rootCauses.find(r => r.rootCause === p.rootCause);
          if (matched) rootCauseIds = [matched.id];
        }

        const rootCauseNames = rootCauseIds
          .map(id => rootCauses.find(r => r.id === id)?.rootCause)
          .filter(Boolean) as string[];

        if (rootCauseNames.length === 0 && p.rootCause) {
          rootCauseNames.push(p.rootCause);
        }

        return {
          id: p.id || `act-${i + 1}`,
          rootCauseIds,
          rootCauseNames,
          solutionId: p.solutionId || '',
          solutionName: p.solutionName || '',
          what: p.what || '',
          why: p.why || '',
          where: p.where || '',
          when: p.when || '',
          who: p.who || '',
          how: p.how || '',
          howMuch: p.howMuch || ''
        };
      });
    }
    return [];
  }, [rawActionPlans, rootCauses]);

  // Modals state
  const [showAspectModal, setShowAspectModal] = useState(false);
  const [showAddCustomAspectModal, setShowAddCustomAspectModal] = useState(false);
  const [customAspectForm, setCustomAspectForm] = useState<{
    name: string;
    definition: string;
    direction: string;
    score1Guide: string;
    score10Guide: string;
    intermediateGuide: string;
    unit: string;
  }>({
    name: '',
    definition: '',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = kondisi terbaik, 1 = kondisi terberat)',
    score1Guide: '',
    score10Guide: '',
    intermediateGuide: '',
    unit: ''
  });

  const [showAlternativeModal, setShowAlternativeModal] = useState(false);
  const [editingAlternative, setEditingAlternative] = useState<SolutionAlternativeItem | null>(null);
  const [alternativeForm, setAlternativeForm] = useState<{
    name: string;
    description: string;
    pros: string;
    cons: string;
  }>({
    name: '',
    description: '',
    pros: '',
    cons: ''
  });

  const [showActionPlanModal, setShowActionPlanModal] = useState(false);
  const [editingActionPlan, setEditingActionPlan] = useState<ImprovementActionPlanItem | null>(null);
  const [actionPlanForm, setActionPlanForm] = useState<{
    rootCauseIds: string[];
    solutionId: string;
    what: string;
    why: string;
    where: string;
    when: string;
    who: string;
    how: string;
    howMuch: string;
  }>({
    rootCauseIds: [],
    solutionId: '',
    what: '',
    why: '',
    where: '',
    when: '',
    who: '',
    how: '',
    howMuch: ''
  });

  const [viewingAspectGuide, setViewingAspectGuide] = useState<EvaluationAspect | null>(null);
  const [planFilterRootCauseId, setPlanFilterRootCauseId] = useState<string>('all');

  // Persistence Synchronizers
  const syncAlternatives = (updated: SolutionAlternativeItem[]) => {
    const flatRows = updated.map(alt => {
      const avg = computeAverageScore(alt, aspects);
      return {
        id: alt.id,
        rootCauseId: alt.rootCauseId,
        rootCause: alt.rootCauseName,
        alternative: alt.name,
        description: alt.description,
        pros: alt.pros || '',
        cons: alt.cons || '',
        criteria: aspects.map(a => a.name).join(', '),
        score: avg !== null ? avg.toFixed(1) : '',
        scoresJson: JSON.stringify(alt.scores),
        reason: alt.description
      };
    });
    onUpdateStructuredTable(5, 'solutionAlternatives', flatRows);
  };

  const syncDecisions = (updatedDecisions: Record<string, RootCauseSolutionDecision>) => {
    const rows = Object.values(updatedDecisions).map(d => ({
      rootCauseId: d.rootCauseId,
      selectedSolutionId: d.selectedSolutionId || '',
      selectionReason: d.selectionReason || '',
      nonHighestCategory: d.nonHighestCategory || '',
      nonHighestReason: d.nonHighestReason || ''
    }));
    onUpdateStructuredTable(5, 'evaluations', rows);

    const summaryLines = rootCauses.map(rc => {
      const decision = updatedDecisions[rc.id];
      const sol = alternatives.find(a => a.id === decision?.selectedSolutionId);
      if (sol) {
        return `• ${rc.rootCause}: ${sol.name} (${decision.selectionReason || 'Solusi terpilih'})`;
      }
      return `• ${rc.rootCause}: (Belum ada solusi terpilih)`;
    });
    onUpdateDraftValue(5, 'selectedSolutions', summaryLines.join('\n'));
  };

  const syncAspects = (updated: EvaluationAspect[]) => {
    onUpdateStructuredTable(5, 'aspects', updated);
  };

  const syncActionPlans = (updated: ImprovementActionPlanItem[]) => {
    const flatRows = updated.map(p => ({
      id: p.id,
      rootCauseIds: p.rootCauseIds,
      rootCause: p.rootCauseNames.join(', ') || 'Semua Akar Masalah',
      solutionId: p.solutionId || '',
      solutionName: p.solutionName || '',
      what: p.what,
      why: p.why,
      where: p.where,
      when: p.when,
      who: p.who,
      how: p.how,
      howMuch: p.howMuch
    }));
    onUpdateStructuredTable(5, 'actionPlan', flatRows);
  };

  // Check if root causes in Step 4 changed vs Step 5 data
  const orphanedStep5RootCauses = useMemo(() => {
    const step4Ids = new Set(rootCauses.map(r => r.id));
    const altRootIds = new Set(alternatives.map(a => a.rootCauseId).filter(Boolean));
    const orphaned: string[] = [];
    altRootIds.forEach(id => {
      if (!step4Ids.has(id)) {
        const alt = alternatives.find(a => a.rootCauseId === id);
        orphaned.push(alt?.rootCauseName || id);
      }
    });
    return [...new Set(orphaned)];
  }, [rootCauses, alternatives]);

  // Current active root cause for Tab 2
  const activeRootCause = useMemo(() => {
    return rootCauses.find(r => r.id === selectedRootCauseId) || rootCauses[0] || null;
  }, [rootCauses, selectedRootCauseId]);

  // Alternatives for active root cause in Tab 2
  const activeAlternatives = useMemo(() => {
    if (!activeRootCause) return [];
    return alternatives.filter(a => a.rootCauseId === activeRootCause.id);
  }, [alternatives, activeRootCause]);

  // Decision for active root cause in Tab 2
  const activeDecision = useMemo(() => {
    if (!activeRootCause) return null;
    return decisions[activeRootCause.id] || {
      rootCauseId: activeRootCause.id,
      selectedSolutionId: null,
      selectionReason: '',
      nonHighestCategory: '',
      nonHighestReason: ''
    };
  }, [decisions, activeRootCause]);

  // Find alternative with highest average score for active root cause
  const highestScoringAlternativeId = useMemo(() => {
    return findHighestScoringAlternativeId(activeAlternatives, aspects);
  }, [activeAlternatives, aspects]);

  const isSelectedSolutionNonHighest = useMemo(() => {
    if (!activeRootCause || !activeDecision?.selectedSolutionId) return false;
    return isAlternativeNonHighest(activeRootCause.id, activeDecision.selectedSolutionId, alternatives, aspects);
  }, [activeRootCause, activeDecision, alternatives, aspects]);

  // Handling Status for a root cause
  const getRootCauseHandlingStatus = (rcId: string) => {
    return getRootCauseHandlingStatusUtil(rcId, alternatives, decisions, actionPlans, aspects);
  };

  // Handlers for Alternative Modal
  const openAddAlternativeModal = () => {
    if (!activeRootCause) {
      onShowNotice('Pilih akar masalah terlebih dahulu sebelum menambahkan alternatif solusi.');
      return;
    }
    setEditingAlternative(null);
    setAlternativeForm({
      name: '',
      description: '',
      pros: '',
      cons: ''
    });
    setShowAlternativeModal(true);
  };

  const openEditAlternativeModal = (alt: SolutionAlternativeItem) => {
    setEditingAlternative(alt);
    setAlternativeForm({
      name: alt.name,
      description: alt.description,
      pros: alt.pros || '',
      cons: alt.cons || ''
    });
    setShowAlternativeModal(true);
  };

  const handleSaveAlternative = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRootCause) return;
    if (!alternativeForm.name.trim()) {
      onShowNotice('Nama alternatif solusi wajib diisi.');
      return;
    }
    if (!alternativeForm.description.trim()) {
      onShowNotice('Deskripsi penjelasan alternatif solusi wajib diisi.');
      return;
    }

    if (editingAlternative) {
      const updated = alternatives.map(a =>
        a.id === editingAlternative.id
          ? {
              ...a,
              name: alternativeForm.name.trim(),
              description: alternativeForm.description.trim(),
              pros: alternativeForm.pros.trim(),
              cons: alternativeForm.cons.trim()
            }
          : a
      );
      syncAlternatives(updated);
      onShowNotice('Alternatif solusi berhasil diperbarui.');
    } else {
      const newAlt: SolutionAlternativeItem = {
        id: createId(),
        rootCauseId: activeRootCause.id,
        rootCauseName: activeRootCause.rootCause,
        name: alternativeForm.name.trim(),
        description: alternativeForm.description.trim(),
        pros: alternativeForm.pros.trim(),
        cons: alternativeForm.cons.trim(),
        scores: {}
      };
      aspects.forEach(a => {
        newAlt.scores[a.id] = null;
      });

      const updated = [...alternatives, newAlt];
      syncAlternatives(updated);
      onShowNotice('Alternatif solusi baru berhasil ditambahkan.');
    }

    setShowAlternativeModal(false);
  };

  const handleDeleteAlternative = (altId: string) => {
    const target = alternatives.find(a => a.id === altId);
    if (!target) return;

    if (!window.confirm(`Hapus alternatif solusi "${target.name}"?`)) {
      return;
    }

    const {
      updatedAlternatives,
      updatedDecisions,
      updatedActionPlans,
      decisionsModified,
      plansModified
    } = applyAlternativeDeletion(altId, alternatives, decisions, actionPlans);

    syncAlternatives(updatedAlternatives);
    if (decisionsModified) {
      syncDecisions(updatedDecisions);
    }
    if (plansModified) {
      syncActionPlans(updatedActionPlans);
    }

    onShowNotice('Alternatif solusi berhasil dihapus.');
  };

  const handleScoreChange = (altId: string, aspectId: string, val: string) => {
    const num = val === '' ? null : Math.max(1, Math.min(10, parseInt(val, 10)));
    const updated = alternatives.map(a => {
      if (a.id === altId) {
        return {
          ...a,
          scores: {
            ...a.scores,
            [aspectId]: num
          }
        };
      }
      return a;
    });
    syncAlternatives(updated);
  };

  const handleSelectSolution = (altId: string) => {
    if (!activeRootCause) return;
    const current = decisions[activeRootCause.id] || {
      rootCauseId: activeRootCause.id,
      selectedSolutionId: null,
      selectionReason: '',
      nonHighestCategory: '',
      nonHighestReason: ''
    };

    const updatedDecisions = {
      ...decisions,
      [activeRootCause.id]: {
        ...current,
        selectedSolutionId: altId
      }
    };
    syncDecisions(updatedDecisions);
  };

  const handleUpdateSelectionReason = (reason: string) => {
    if (!activeRootCause) return;
    const current = decisions[activeRootCause.id] || {
      rootCauseId: activeRootCause.id,
      selectedSolutionId: null,
      selectionReason: '',
      nonHighestCategory: '',
      nonHighestReason: ''
    };

    const updatedDecisions = {
      ...decisions,
      [activeRootCause.id]: {
        ...current,
        selectionReason: reason
      }
    };
    syncDecisions(updatedDecisions);
  };

  const handleUpdateNonHighestReason = (category: string, reason: string) => {
    if (!activeRootCause) return;
    const current = decisions[activeRootCause.id] || {
      rootCauseId: activeRootCause.id,
      selectedSolutionId: null,
      selectionReason: '',
      nonHighestCategory: '',
      nonHighestReason: ''
    };

    const updatedDecisions = {
      ...decisions,
      [activeRootCause.id]: {
        ...current,
        nonHighestCategory: category,
        nonHighestReason: reason
      }
    };
    syncDecisions(updatedDecisions);
  };

  const handleSaveCustomAspect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customAspectForm.name.trim()) {
      onShowNotice('Nama aspek wajib diisi.');
      return;
    }
    if (!customAspectForm.definition.trim()) {
      onShowNotice('Definisi aspek wajib diisi.');
      return;
    }
    if (!customAspectForm.score1Guide.trim() || !customAspectForm.score10Guide.trim()) {
      onShowNotice('Panduan Skor 1 dan Panduan Skor 10 wajib diisi.');
      return;
    }

    const newAspect: EvaluationAspect = {
      id: `aspect-custom-${createId()}`,
      name: customAspectForm.name.trim(),
      isCustom: true,
      definition: customAspectForm.definition.trim(),
      direction: customAspectForm.direction.trim() || 'Skor lebih tinggi berarti kondisi lebih baik (10 = kondisi terbaik, 1 = kondisi terberat)',
      score1Guide: customAspectForm.score1Guide.trim(),
      score10Guide: customAspectForm.score10Guide.trim(),
      intermediateGuide: customAspectForm.intermediateGuide.trim(),
      unit: customAspectForm.unit.trim()
    };

    const updatedAspects = [...aspects, newAspect];
    syncAspects(updatedAspects);

    setShowAddCustomAspectModal(false);
    setCustomAspectForm({
      name: '',
      definition: '',
      direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = kondisi terbaik, 1 = kondisi terberat)',
      score1Guide: '',
      score10Guide: '',
      intermediateGuide: '',
      unit: ''
    });
    onShowNotice(`Aspek custom "${newAspect.name}" berhasil ditambahkan.`);
  };

  const handleDeleteAspect = (aspectId: string) => {
    const target = aspects.find(a => a.id === aspectId);
    if (!target) return;
    if (aspects.length <= 1) {
      onShowNotice('Matriks evaluasi harus memiliki minimal satu aspek penilaian aktif.');
      return;
    }
    if (!window.confirm(`Hapus aspek penilaian "${target.name}"?`)) {
      return;
    }

    const updatedAspects = aspects.filter(a => a.id !== aspectId);
    syncAspects(updatedAspects);
    onShowNotice(`Aspek "${target.name}" berhasil dihapus.`);
  };

  // Handlers for Action Plan (5W2H)
  const openAddActionPlanModal = (prefillRootCauseId?: string) => {
    if (rootCauses.length === 0) {
      onShowNotice('Selesaikan akar masalah di Step 4 terlebih dahulu.');
      return;
    }

    const targetRootCauseId = prefillRootCauseId || selectedRootCauseId || rootCauses[0]?.id || '';
    const targetDecision = decisions[targetRootCauseId];
    const targetSolutionId = targetDecision?.selectedSolutionId || '';

    setEditingActionPlan(null);
    setActionPlanForm({
      rootCauseIds: targetRootCauseId ? [targetRootCauseId] : [],
      solutionId: targetSolutionId,
      what: '',
      why: '',
      where: 'Lini Produksi / Area Terkait',
      when: '',
      who: '',
      how: '',
      howMuch: 'Internal (Tanpa Biaya Tambahan)'
    });
    setShowActionPlanModal(true);
  };

  const openEditActionPlanModal = (plan: ImprovementActionPlanItem) => {
    setEditingActionPlan(plan);
    setActionPlanForm({
      rootCauseIds: plan.rootCauseIds,
      solutionId: plan.solutionId || '',
      what: plan.what,
      why: plan.why,
      where: plan.where,
      when: plan.when,
      who: plan.who,
      how: plan.how,
      howMuch: plan.howMuch
    });
    setShowActionPlanModal(true);
  };

  const handleSaveActionPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (actionPlanForm.rootCauseIds.length === 0) {
      onShowNotice('Pilih minimal satu akar masalah yang ditangani oleh tindakan ini.');
      return;
    }
    if (!actionPlanForm.what.trim()) {
      onShowNotice('Field What (Tindakan) wajib diisi.');
      return;
    }
    if (!actionPlanForm.why.trim()) {
      onShowNotice('Field Why (Tujuan/Alasan) wajib diisi.');
      return;
    }
    if (!actionPlanForm.where.trim()) {
      onShowNotice('Field Where (Lokasi) wajib diisi.');
      return;
    }
    if (!actionPlanForm.when.trim()) {
      onShowNotice('Field When (Jadwal/Target Waktu) wajib diisi.');
      return;
    }
    if (!actionPlanForm.who.trim()) {
      onShowNotice('Field Who (PIC / Penanggung Jawab) wajib diisi.');
      return;
    }
    if (!actionPlanForm.how.trim()) {
      onShowNotice('Field How (Cara Pelaksanaan) wajib diisi.');
      return;
    }
    if (!actionPlanForm.howMuch.trim()) {
      onShowNotice('Field How Much (Estimasi Biaya / Sumber Daya) wajib diisi.');
      return;
    }

    const rootCauseNames = actionPlanForm.rootCauseIds
      .map(id => rootCauses.find(r => r.id === id)?.rootCause)
      .filter(Boolean) as string[];

    const matchedSolution = alternatives.find(a => a.id === actionPlanForm.solutionId);

    if (editingActionPlan) {
      const updated = actionPlans.map(p =>
        p.id === editingActionPlan.id
          ? {
              ...p,
              rootCauseIds: actionPlanForm.rootCauseIds,
              rootCauseNames,
              solutionId: actionPlanForm.solutionId,
              solutionName: matchedSolution?.name || '',
              what: actionPlanForm.what.trim(),
              why: actionPlanForm.why.trim(),
              where: actionPlanForm.where.trim(),
              when: actionPlanForm.when.trim(),
              who: actionPlanForm.who.trim(),
              how: actionPlanForm.how.trim(),
              howMuch: actionPlanForm.howMuch.trim()
            }
          : p
      );
      syncActionPlans(updated);
      onShowNotice('Rencana tindakan 5W2H berhasil diperbarui.');
    } else {
      const newPlan: ImprovementActionPlanItem = {
        id: createId(),
        rootCauseIds: actionPlanForm.rootCauseIds,
        rootCauseNames,
        solutionId: actionPlanForm.solutionId,
        solutionName: matchedSolution?.name || '',
        what: actionPlanForm.what.trim(),
        why: actionPlanForm.why.trim(),
        where: actionPlanForm.where.trim(),
        when: actionPlanForm.when.trim(),
        who: actionPlanForm.who.trim(),
        how: actionPlanForm.how.trim(),
        howMuch: actionPlanForm.howMuch.trim()
      };
      const updated = [...actionPlans, newPlan];
      syncActionPlans(updated);
      onShowNotice('Rencana tindakan 5W2H baru berhasil ditambahkan.');
    }

    setShowActionPlanModal(false);
  };

  const handleDeleteActionPlan = (planId: string) => {
    const target = actionPlans.find(p => p.id === planId);
    if (!target) return;
    if (!window.confirm(`Hapus rencana tindakan "${target.what}"?`)) return;

    const updated = actionPlans.filter(p => p.id !== planId);
    syncActionPlans(updated);
    onShowNotice('Rencana tindakan 5W2H berhasil dihapus.');
  };

  const filteredActionPlans = useMemo(() => {
    if (planFilterRootCauseId === 'all') return actionPlans;
    return actionPlans.filter(p => p.rootCauseIds.includes(planFilterRootCauseId));
  }, [actionPlans, planFilterRootCauseId]);

  const selectedCount = Object.values(decisions).filter(d => Boolean(d.selectedSolutionId)).length;

  return (
    <div className="space-y-4">
      {/* 1. Compact Progress Summary Bar (Replaces Large Duplicate Header Cards) */}
      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#475569]">
          <span className="font-bold text-[#1E293B]">Ringkasan Progres:</span>
          <span>
            <strong className="text-[#12263A]">{rootCauses.length}</strong> Akar Masalah
          </span>
          <span className="text-[#CBD5E1] hidden sm:inline">•</span>
          <span>
            <strong className="text-[#008FA8]">{alternatives.length}</strong> Alternatif
          </span>
          <span className="text-[#CBD5E1] hidden sm:inline">•</span>
          <span>
            <strong className="text-emerald-700">{selectedCount}</strong>/{rootCauses.length} Solusi Terpilih
          </span>
          <span className="text-[#CBD5E1] hidden sm:inline">•</span>
          <span>
            <strong className="text-[#12263A]">{actionPlans.length}</strong> Rencana 5W2H
          </span>
        </div>

        {orphanedStep5RootCauses.length > 0 && (
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-100/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
            <AlertTriangle className="h-3 w-3 text-amber-700 shrink-0" />
            <span>Ada pembaruan akar masalah Step 4</span>
          </div>
        )}
      </div>

      {/* 2. Simplified Clean Three-Tab Navigation */}
      <div className="flex items-center gap-6 border-b border-[#E2E8F0] overflow-x-auto text-xs">
        <button
          type="button"
          onClick={() => onTabChange('coverage')}
          className={`pb-2.5 font-semibold whitespace-nowrap transition border-b-2 -mb-px ${
            activeTab === 'coverage'
              ? 'border-[#008FA8] text-[#006F80] font-bold'
              : 'border-transparent text-[#64748B] hover:text-[#1E293B]'
          }`}
        >
          1. Cakupan Akar Masalah
        </button>

        <button
          type="button"
          onClick={() => onTabChange('alternatives')}
          className={`pb-2.5 font-semibold whitespace-nowrap transition border-b-2 -mb-px ${
            activeTab === 'alternatives'
              ? 'border-[#008FA8] text-[#006F80] font-bold'
              : 'border-transparent text-[#64748B] hover:text-[#1E293B]'
          }`}
        >
          2. Alternatif Solusi & Matriks
        </button>

        <button
          type="button"
          onClick={() => onTabChange('plan')}
          className={`pb-2.5 font-semibold whitespace-nowrap transition border-b-2 -mb-px ${
            activeTab === 'plan'
              ? 'border-[#008FA8] text-[#006F80] font-bold'
              : 'border-transparent text-[#64748B] hover:text-[#1E293B]'
          }`}
        >
          3. Rencana Terpilih (5W2H)
        </button>
      </div>

      {/* 3. TAB 1: CAKUPAN AKAR MASALAH */}
      {activeTab === 'coverage' && (
        <div className="space-y-4">
          {/* Collapsible Concise Guidance */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-[#64748B]">
              Seluruh akar masalah Step 4 masuk otomatis dan wajib memiliki minimal 2 alternatif solusi serta rencana 5W2H.
            </p>
            <button
              type="button"
              onClick={() => setShowGuidance(v => !v)}
              className="text-[11px] font-semibold text-[#008FA8] hover:underline flex items-center gap-1 shrink-0"
            >
              <span>{showGuidance ? 'Tutup panduan' : 'Panduan QCC'}</span>
              <ChevronDown className={`h-3 w-3 transition-transform ${showGuidance ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {showGuidance && (
            <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-3 text-xs text-[#204E5F] space-y-1">
              <p className="font-bold text-[#006F80]">Ketentuan Metodologi Step 5:</p>
              <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                <li>Seluruh akar masalah Step 4 wajib memiliki solusi terpilih dan minimal satu rencana tindakan perbaikan.</li>
                <li>Minimal dua alternatif solusi per akar masalah untuk diperbandingkan secara objektif.</li>
                <li>Circle tidak boleh menghapus akar masalah dari cakupan Step 5.</li>
              </ul>
            </div>
          )}

          {/* Empty State (Compact) */}
          {rootCauses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE5EC] bg-[#F8FAFC] p-6 text-center space-y-2">
              <div className="text-xs font-bold text-[#1E293B]">Belum ada akar masalah</div>
              <p className="text-xs text-[#64748B]">Akar masalah dari Step 4 akan muncul di sini setelah diverifikasi.</p>
              <button
                type="button"
                onClick={() => onNavigateToStep(4)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#008FA8] hover:underline"
              >
                <span>Buka Step 4</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#475569] font-bold">
                    <tr>
                      <th className="py-2.5 px-3 border-b border-r border-[#E2E8F0] w-10 text-center">No</th>
                      <th className="py-2.5 px-3 border-b border-r border-[#E2E8F0] w-2/5">Akar Masalah (Step 4)</th>
                      <th className="py-2.5 px-3 border-b border-r border-[#E2E8F0] w-1/4">Solusi Terpilih</th>
                      <th className="py-2.5 px-3 border-b border-r border-[#E2E8F0] text-center w-28">Rencana 5W2H</th>
                      <th className="py-2.5 px-3 border-b border-r border-[#E2E8F0] text-center w-36">Status</th>
                      <th className="py-2.5 px-3 border-b border-[#E2E8F0] text-center w-36">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {rootCauses.map((rc, idx) => {
                      const handling = getRootCauseHandlingStatus(rc.id);
                      const rcAlts = alternatives.filter(a => a.rootCauseId === rc.id);
                      const decision = decisions[rc.id];
                      const selectedAlt = rcAlts.find(a => a.id === decision?.selectedSolutionId);
                      const rcPlans = actionPlans.filter(p => p.rootCauseIds.includes(rc.id));

                      return (
                        <tr key={rc.id} className="hover:bg-[#F8FAFC] transition">
                          <td className="py-3 px-3 text-center font-bold text-[#64748B] border-r border-[#EEF2F6]">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-3 border-r border-[#EEF2F6]">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-[#12263A]">{rc.rootCause}</span>
                              <span
                                className={`rounded px-1.5 py-0.2 text-[9px] font-semibold shrink-0 ${
                                  rc.status === 'Didukung bukti'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {rc.status}
                              </span>
                            </div>
                            {rc.whyChain && (
                              <p className="mt-1 text-[11px] text-[#64748B] line-clamp-1">
                                <span className="font-medium text-[#475569]">Alur:</span> {rc.whyChain}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-[#EEF2F6]">
                            <div className="text-[11px] text-[#64748B] mb-0.5">
                              {rcAlts.length} Alternatif Terdaftar
                            </div>
                            {selectedAlt ? (
                              <div className="font-bold text-[#0F172A] flex items-center gap-1">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span className="line-clamp-1">{selectedAlt.name}</span>
                              </div>
                            ) : (
                              <span className="text-[11px] text-amber-700 italic">
                                Belum ada solusi dipilih
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 border-r border-[#EEF2F6] text-center">
                            <span
                              className={`font-semibold ${
                                rcPlans.length > 0 ? 'text-[#12263A]' : 'text-amber-700'
                              }`}
                            >
                              {rcPlans.length} Tindakan
                            </span>
                          </td>
                          <td className="py-3 px-3 border-r border-[#EEF2F6] text-center">
                            <span
                              className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${
                                handling.color === 'emerald'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : handling.color === 'rose'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              {handling.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedRootCauseId(rc.id);
                                onTabChange('alternatives');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#006F80] hover:bg-[#F0FAFB] transition shadow-2xs"
                            >
                              <span>Evaluasi</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile View (Clean Non-Nested Cards) */}
              <div className="block md:hidden space-y-2.5">
                {rootCauses.map((rc, idx) => {
                  const handling = getRootCauseHandlingStatus(rc.id);
                  const rcAlts = alternatives.filter(a => a.rootCauseId === rc.id);
                  const decision = decisions[rc.id];
                  const selectedAlt = rcAlts.find(a => a.id === decision?.selectedSolutionId);
                  const rcPlans = actionPlans.filter(p => p.rootCauseIds.includes(rc.id));

                  return (
                    <div
                      key={rc.id}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2 text-xs shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-2">
                        <span className="text-[10px] font-bold text-[#64748B] uppercase">
                          Akar Masalah #{idx + 1}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                            handling.color === 'emerald'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {handling.label}
                        </span>
                      </div>

                      <h4 className="font-bold text-[#12263A] leading-snug">{rc.rootCause}</h4>

                      <div className="text-[11px] text-[#475569] space-y-0.5">
                        <div>
                          <span className="text-[#64748B]">Solusi Terpilih: </span>
                          <span className="font-semibold text-[#12263A]">
                            {selectedAlt ? selectedAlt.name : 'Belum dipilih'} ({rcAlts.length} opsi)
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B]">Rencana 5W2H: </span>
                          <span className="font-semibold text-[#12263A]">{rcPlans.length} Tindakan</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#F1F5F9]">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRootCauseId(rc.id);
                            onTabChange('alternatives');
                          }}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCE5EC] bg-white py-1.5 text-xs font-semibold text-[#006F80] hover:bg-[#F0FAFB]"
                        >
                          <span>Evaluasi Alternatif</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. TAB 2: ALTERNATIF SOLUSI & MATRIKS PENILAIAN */}
      {activeTab === 'alternatives' && (
        <div className="space-y-4">
          {rootCauses.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE5EC] bg-[#F8FAFC] p-6 text-center space-y-2">
              <div className="text-xs font-bold text-[#1E293B]">Belum ada akar masalah dari Step 4</div>
              <p className="text-xs text-[#64748B]">
                Silakan daftarkan dan verifikasi akar masalah di Step 4 terlebih dahulu sebelum mengevaluasi alternatif solusi.
              </p>
              <button
                type="button"
                onClick={() => onNavigateToStep(4)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#008FA8] hover:underline"
              >
                <span>Buka Step 4</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <>
              {/* Root Cause Selector Bar */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#12263A]">Pilih Akar Masalah:</span>
                </div>

                {/* Horizontal Pill Selector */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {rootCauses.map((rc, idx) => {
                    const isCurrent = rc.id === activeRootCause?.id;
                    return (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => setSelectedRootCauseId(rc.id)}
                        className={`shrink-0 rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                          isCurrent
                            ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80] font-bold ring-1 ring-[#008FA8]/30'
                            : 'border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#475569]'
                        }`}
                      >
                        <span>AM #{idx + 1}: {rc.rootCause.slice(0, 30)}{rc.rootCause.length > 30 ? '...' : ''}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Root Cause Banner */}
                {activeRootCause && (
                  <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-bold text-[#12263A] mr-1.5">Fokus:</span>
                      <span className="text-[#334155]">{activeRootCause.rootCause}</span>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-[#008FA8]">
                      {activeAlternatives.length} Alternatif Terdaftar
                    </span>
                  </div>
                )}
              </div>

              {/* Matrix Table & Alternatives Section */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs">
                    <span className="font-bold text-[#12263A]">Matriks Evaluasi Alternatif</span>
                    <span className="text-[#64748B] ml-2">(Skor 1–10, bobot sama, rata-rata aritmatika)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAspectModal(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
                    >
                      <HelpCircle className="h-3 w-3 text-[#008FA8]" />
                      <span>Atur Aspek ({aspects.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={openAddAlternativeModal}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#008FA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007B91] transition shadow-2xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Alternatif</span>
                    </button>
                  </div>
                </div>

                {activeAlternatives.length < 2 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    <span>Minimal dua alternatif solusi diperlukan untuk diperbandingkan secara objektif (saat ini: {activeAlternatives.length}).</span>
                  </div>
                )}

                {/* Empty State Alternatives */}
                {activeAlternatives.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#DCE5EC] bg-[#F8FAFC] p-5 text-center space-y-2">
                    <div className="text-xs font-semibold text-[#64748B]">Belum ada alternatif solusi untuk akar masalah ini.</div>
                    <button
                      type="button"
                      onClick={openAddAlternativeModal}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#008FA8] hover:underline"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Tambah Alternatif Solusi</span>
                    </button>
                  </div>
                ) : (
              <div className="space-y-4">
                {/* Clean Table */}
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-[#F8FAFC]">
                      <tr>
                        <th className="border-b border-r border-[#E2E8F0] p-2.5 font-bold text-[#334155] min-w-[180px]">
                          Aspek Penilaian
                        </th>
                        {activeAlternatives.map((alt, i) => (
                          <th
                            key={alt.id}
                            className="border-b border-r border-[#E2E8F0] p-2.5 font-bold text-[#12263A] min-w-[200px]"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span>Opsi {String.fromCharCode(65 + i)}: {alt.name}</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditAlternativeModal(alt)}
                                  className="text-[#64748B] hover:text-[#008FA8]"
                                  title="Edit"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAlternative(alt.id)}
                                  className="text-rose-500 hover:text-rose-700"
                                  title="Hapus"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <p className="mt-0.5 text-[10px] font-normal text-[#64748B] line-clamp-1">
                              {alt.description}
                            </p>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F6]">
                      {aspects.map(aspect => (
                        <tr key={aspect.id} className="hover:bg-[#F8FAFC]">
                          <td className="border-r border-[#EEF2F6] p-2.5 font-semibold text-[#334155]">
                            <div className="flex items-center justify-between gap-1">
                              <span>{aspect.name}</span>
                              <button
                                type="button"
                                onClick={() => setViewingAspectGuide(aspect)}
                                className="text-[#94A3B8] hover:text-[#008FA8]"
                                title="Panduan skor"
                              >
                                <HelpCircle className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                          {activeAlternatives.map(alt => {
                            const currentScore = alt.scores[aspect.id];
                            return (
                              <td
                                key={`${alt.id}-${aspect.id}`}
                                className="border-r border-[#EEF2F6] p-1.5 text-center"
                              >
                                <div className="flex items-center justify-center gap-1">
                                  <input
                                    type="number"
                                    min={1}
                                    max={10}
                                    placeholder="1–10"
                                    value={currentScore !== null && currentScore !== undefined ? currentScore : ''}
                                    onChange={e => handleScoreChange(alt.id, aspect.id, e.target.value)}
                                    className={`w-14 rounded border px-1.5 py-1 text-center text-xs font-bold outline-none transition focus:border-[#008FA8] ${
                                      currentScore === null || currentScore === undefined
                                        ? 'border-amber-300 bg-amber-50/50'
                                        : 'border-[#CBD5E1] bg-white'
                                    }`}
                                  />
                                  <span className="text-[10px] text-[#94A3B8]">/10</span>
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}

                      {/* Average Score Row */}
                      <tr className="bg-[#F0FAFB] font-bold text-xs">
                        <td className="border-r border-[#B8E2E8] p-2.5 text-[#006F80]">
                          Skor Rata-rata
                        </td>
                        {activeAlternatives.map(alt => {
                          const avg = computeAverageScore(alt, aspects);
                          const isHighest = highestScoringAlternativeId === alt.id;

                          return (
                            <td
                              key={`avg-${alt.id}`}
                              className="border-r border-[#B8E2E8] p-2.5 text-center"
                            >
                              {avg !== null ? (
                                <div className="flex items-center justify-center gap-1.5">
                                  <span className="text-sm font-black text-[#006F80]">
                                    {avg.toFixed(1)}
                                  </span>
                                  {isHighest && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.2 text-[9px] font-bold text-emerald-800">
                                      <Star className="h-2.5 w-2.5 fill-emerald-600 text-emerald-600" />
                                      <span>Tertinggi</span>
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[10px] text-amber-800 font-semibold">
                                  Skor belum lengkap
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Solution Decision (Clean & Compact) */}
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3">
                  <div className="text-xs font-bold text-[#12263A]">
                    Keputusan Solusi Terpilih:
                  </div>

                  {/* Radio Choice Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                    {activeAlternatives.map((alt, i) => {
                      const isSelected = activeDecision?.selectedSolutionId === alt.id;
                      const avg = computeAverageScore(alt, aspects);

                      return (
                        <div
                          key={alt.id}
                          onClick={() => handleSelectSolution(alt.id)}
                          className={`cursor-pointer rounded-lg border p-2.5 transition flex flex-col justify-between ${
                            isSelected
                              ? 'border-[#008FA8] bg-white ring-1 ring-[#008FA8] shadow-2xs'
                              : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="text-[10px] font-bold text-[#64748B] uppercase">
                                Opsi {String.fromCharCode(65 + i)}
                              </span>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#008FA8] px-1.5 py-0.2 text-[9px] font-bold text-white">
                                  <Check className="h-2.5 w-2.5" />
                                  <span>Terpilih</span>
                                </span>
                              ) : (
                                <span className="text-[10px] text-[#64748B]">Pilih</span>
                              )}
                            </div>
                            <h5 className="text-xs font-bold text-[#12263A] line-clamp-1">
                              {alt.name}
                            </h5>
                          </div>
                          <div className="mt-2 pt-1.5 border-t border-[#F1F5F9] flex items-center justify-between text-[11px]">
                            <span className="text-[#64748B]">Rata-rata:</span>
                            <span className="font-bold text-[#12263A]">
                              {avg !== null ? `${avg.toFixed(1)}` : '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Selection Reason Input */}
                  {activeDecision?.selectedSolutionId && (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="block text-xs font-semibold text-[#12263A] mb-1">
                          Alasan Pemilihan Solusi <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          placeholder="Jelaskan alasan objektif mengapa solusi ini dipilih..."
                          value={activeDecision.selectionReason || ''}
                          onChange={e => handleUpdateSelectionReason(e.target.value)}
                          className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                        />
                      </div>

                      {/* Non-highest score special justification */}
                      {isSelectedSolutionNonHighest && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 space-y-2 text-xs">
                          <div className="flex items-center gap-1.5 text-amber-900 font-bold text-[11px]">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                            <span>Solusi terpilih bukan skor tertinggi. Jelaskan pertimbangan lapangan:</span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <select
                                value={activeDecision.nonHighestCategory || ''}
                                onChange={e =>
                                  handleUpdateNonHighestReason(
                                    e.target.value,
                                    activeDecision.nonHighestReason || ''
                                  )
                                }
                                className={`w-full rounded border bg-white px-2 py-1 text-xs text-[#1E293B] outline-none transition focus:border-[#008FA8] ${
                                  !activeDecision.nonHighestCategory?.trim()
                                    ? 'border-amber-400 bg-amber-50/50'
                                    : 'border-amber-300'
                                }`}
                              >
                                <option value="">Pilih kategori pertimbangan (wajib)...</option>
                                <option value="Kendala teknis / fasilitas">Kendala teknis / fasilitas</option>
                                <option value="Keterbatasan sumber daya / manpower">Keterbatasan sumber daya / manpower</option>
                                <option value="Risiko keselamatan / operasional">Risiko keselamatan / operasional</option>
                                <option value="Kesesuaian dengan kondisi lantai kerja">Kesesuaian dengan kondisi lantai kerja</option>
                                <option value="Kemudahan standarisasi jangka panjang">Kemudahan standarisasi jangka panjang</option>
                                <option value="Pertimbangan lainnya">Pertimbangan lainnya</option>
                              </select>
                              {!activeDecision.nonHighestCategory?.trim() && (
                                <p className="mt-0.5 text-[10px] text-rose-600 font-medium">Kategori pertimbangan wajib dipilih.</p>
                              )}
                            </div>

                            <div>
                              <input
                                type="text"
                                placeholder="Uraian pertimbangan khusus (wajib)..."
                                value={activeDecision.nonHighestReason || ''}
                                onChange={e =>
                                  handleUpdateNonHighestReason(
                                    activeDecision.nonHighestCategory || '',
                                    e.target.value
                                  )
                                }
                                className={`w-full rounded border bg-white px-2 py-1 text-xs text-[#1E293B] outline-none transition focus:border-[#008FA8] ${
                                  !activeDecision.nonHighestReason?.trim()
                                    ? 'border-amber-400 bg-amber-50/50'
                                    : 'border-amber-300'
                                }`}
                              />
                              {!activeDecision.nonHighestReason?.trim() && (
                                <p className="mt-0.5 text-[10px] text-rose-600 font-medium">Uraian pertimbangan wajib diisi.</p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    )}

      {/* 5. TAB 3: RENCANA TERPILIH (5W2H / RENANG) */}
      {activeTab === 'plan' && (
        <div className="space-y-4">
          {/* Collapsible 5W2H Guidance */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <p className="text-[#64748B]">
              Kembangkan solusi terpilih menjadi rencana tindakan konkret 5W2H / RENANG.
            </p>
            <button
              type="button"
              onClick={() => setShow5W2HGuidance(v => !v)}
              className="text-[11px] font-semibold text-[#008FA8] hover:underline flex items-center gap-1 shrink-0"
            >
              <span>{show5W2HGuidance ? 'Tutup panduan' : 'Panduan 5W2H'}</span>
              <ChevronDown className={`h-3 w-3 transition-transform ${show5W2HGuidance ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {show5W2HGuidance && (
            <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-3 text-xs text-[#204E5F] space-y-1">
              <p className="font-bold text-[#006F80]">Prinsip 5W2H / RENANG:</p>
              <p className="text-[11px]">
                Satu solusi dapat memiliki beberapa tindakan perbaikan. Satu tindakan dapat menangani beberapa akar masalah jika relevan.
              </p>
            </div>
          )}

          {/* Action Plan Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#64748B]">Filter Akar Masalah:</span>
              <select
                value={planFilterRootCauseId}
                onChange={e => setPlanFilterRootCauseId(e.target.value)}
                className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
              >
                <option value="all">Semua ({actionPlans.length})</option>
                {rootCauses.map((rc, idx) => (
                  <option key={rc.id} value={rc.id}>
                    AM #{idx + 1}: {rc.rootCause.slice(0, 25)}...
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => openAddActionPlanModal()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#008FA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007B91] transition shadow-2xs"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Tindakan (5W2H)</span>
            </button>
          </div>

          {/* Empty State for Action Plans */}
          {filteredActionPlans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE5EC] bg-[#F8FAFC] p-6 text-center space-y-2">
              <div className="text-xs font-semibold text-[#64748B]">
                Belum ada rencana tindakan 5W2H {planFilterRootCauseId !== 'all' ? 'untuk filter ini' : ''}.
              </div>
              <button
                type="button"
                onClick={() => openAddActionPlanModal()}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#008FA8] hover:underline"
              >
                <Plus className="h-3 w-3" />
                <span>Tambah Rencana Tindakan</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Responsive Cards for Mobile */}
              <div className="block lg:hidden space-y-2.5">
                {filteredActionPlans.map((plan, idx) => (
                  <div
                    key={plan.id || idx}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-2 text-xs shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-[#F1F5F9] pb-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-[#008FA8]">
                          Tindakan #{idx + 1}
                        </span>
                        <h4 className="font-bold text-[#12263A]">{plan.what}</h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditActionPlanModal(plan)}
                          className="rounded p-1 text-[#64748B] hover:text-[#008FA8]"
                        >
                          <Edit3 className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteActionPlan(plan.id)}
                          className="rounded p-1 text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="text-[#64748B] block">Why:</span>
                        <span className="text-[#1E293B]">{plan.why || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Who (PIC):</span>
                        <span className="text-[#1E293B] font-semibold">{plan.who || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Where:</span>
                        <span className="text-[#1E293B]">{plan.where || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">When:</span>
                        <span className="text-[#1E293B]">{plan.when || '—'}</span>
                      </div>
                    </div>

                    <div className="text-[11px] pt-1 border-t border-[#F1F5F9]">
                      <span className="text-[#64748B]">How: </span>
                      <span className="text-[#1E293B]">{plan.how || '—'}</span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#F1F5F9]">
                      <span className="text-[#64748B]">Estimasi Biaya:</span>
                      <span className="font-bold text-emerald-700">{plan.howMuch || '—'}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Clean Table */}
              <div className="hidden lg:block overflow-x-auto rounded-xl border border-[#E2E8F0]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-[#F8FAFC] text-[#475569] font-bold">
                    <tr>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0] w-7 text-center">No</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0] w-1/5">What (Tindakan)</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0] w-1/6">Why (Tujuan)</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0]">Where</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0]">When</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0]">Who (PIC)</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0] w-1/6">How (Cara)</th>
                      <th className="py-2 px-2.5 border-b border-r border-[#E2E8F0]">How Much</th>
                      <th className="py-2 px-2.5 border-b border-[#E2E8F0] text-center w-14">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {filteredActionPlans.map((plan, idx) => (
                      <tr key={plan.id || idx} className="hover:bg-[#F8FAFC]">
                        <td className="py-2 px-2.5 text-center font-bold text-[#64748B] border-r border-[#EEF2F6]">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] font-bold text-[#12263A]">
                          <div>{plan.what}</div>
                          {plan.rootCauseNames && plan.rootCauseNames.length > 0 && (
                            <div className="mt-0.5 flex flex-wrap gap-1">
                              {plan.rootCauseNames.map((name, i) => (
                                <span
                                  key={i}
                                  className="rounded bg-[#E8F7F9] px-1 py-0.2 text-[9px] font-semibold text-[#006F80]"
                                >
                                  {name.slice(0, 20)}...
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] text-[#475569]">
                          {plan.why}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] text-[#475569] whitespace-nowrap">
                          {plan.where}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] text-[#475569] whitespace-nowrap">
                          {plan.when}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] font-bold text-[#12263A] whitespace-nowrap">
                          {plan.who}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] text-[#475569]">
                          {plan.how}
                        </td>
                        <td className="py-2 px-2.5 border-r border-[#EEF2F6] font-bold text-emerald-700 whitespace-nowrap">
                          {plan.howMuch}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditActionPlanModal(plan)}
                              className="rounded p-1 text-[#64748B] hover:text-[#008FA8]"
                              title="Edit"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteActionPlan(plan.id)}
                              className="rounded p-1 text-rose-500 hover:text-rose-700"
                              title="Hapus"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: Tambah / Edit Alternatif Solusi */}
      {showAlternativeModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 bg-[#F8FAFC]">
              <div>
                <h3 className="text-sm font-bold text-[#12263A]">
                  {editingAlternative ? 'Edit Alternatif Solusi' : 'Tambah Alternatif Solusi'}
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Akar Masalah: <span className="font-semibold text-[#008FA8]">{activeRootCause?.rootCause}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAlternativeModal(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAlternative} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Nama Alternatif Solusi <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Modifikasi Jig Poka-yoke dengan Sensor Proximity"
                  value={alternativeForm.name}
                  onChange={e => setAlternativeForm({ ...alternativeForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Deskripsi Penjelasan Solusi <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Jelaskan secara rinci bagaimana solusi ini bekerja..."
                  value={alternativeForm.description}
                  onChange={e => setAlternativeForm({ ...alternativeForm, description: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#12263A] mb-1">
                    Kelebihan (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Biaya murah, siap cepat"
                    value={alternativeForm.pros}
                    onChange={e => setAlternativeForm({ ...alternativeForm, pros: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#12263A] mb-1">
                    Tantangan (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Perlu kalibrasi mingguan"
                    value={alternativeForm.cons}
                    onChange={e => setAlternativeForm({ ...alternativeForm, cons: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowAlternativeModal(false)}
                  className="rounded-lg border border-[#DCE5EC] px-4 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#008FA8] px-4 py-2 text-xs font-bold text-white hover:bg-[#007B91]"
                >
                  Simpan Alternatif
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Atur Aspek Penilaian */}
      {showAspectModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 bg-[#F8FAFC]">
              <div>
                <h3 className="text-sm font-bold text-[#12263A]">Pengaturan Aspek Penilaian</h3>
                <p className="text-[11px] text-[#64748B]">
                  Daftar aspek penilaian standar dan custom yang digunakan pada matriks evaluasi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAspectModal(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3 text-xs">
              <div className="space-y-2">
                {aspects.map((aspect, idx) => (
                  <div
                    key={aspect.id}
                    className="rounded-xl border border-[#E2E8F0] p-3 flex items-start justify-between gap-3 bg-[#F8FAFC]"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#12263A]">
                          {idx + 1}. {aspect.name}
                        </span>
                        {aspect.isCustom ? (
                          <span className="rounded bg-purple-100 px-1 py-0.2 text-[9px] font-bold text-purple-700">
                            Custom
                          </span>
                        ) : (
                          <span className="rounded bg-blue-100 px-1 py-0.2 text-[9px] font-bold text-blue-700">
                            Standar
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B]">{aspect.definition}</p>
                    </div>

                    <div className="shrink-0 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewingAspectGuide(aspect)}
                        className="rounded border border-[#DCE5EC] bg-white px-2 py-1 text-[11px] font-semibold text-[#475569] hover:bg-[#F1F5F9]"
                      >
                        Panduan
                      </button>
                      {aspect.isCustom && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAspect(aspect.id)}
                          className="rounded p-1 text-rose-500 hover:text-rose-700 hover:bg-white"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAspectModal(false);
                    setShowAddCustomAspectModal(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] py-2 text-xs font-bold text-[#006F80] hover:bg-[#E2F6F8] transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Aspek Custom Baru</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setShowAspectModal(false)}
                className="rounded-xl bg-[#008FA8] px-4 py-2 text-xs font-bold text-white hover:bg-[#007B91]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Tambah Aspek Custom Baru */}
      {showAddCustomAspectModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 bg-[#F8FAFC]">
              <div>
                <h3 className="text-sm font-bold text-[#12263A]">Tambah Aspek Custom</h3>
                <p className="text-[11px] text-[#64748B]">
                  Definisikan panduan penilaian objektif agar evaluasi konsisten.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddCustomAspectModal(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomAspect} className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Nama Aspek <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Keselamatan Kerja / Kualitas Produk / Kapasitas Mesin"
                  value={customAspectForm.name}
                  onChange={e => setCustomAspectForm({ ...customAspectForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Definisi Hal yang Dinilai <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Jelaskan apa yang dinilai secara spesifik oleh aspek ini..."
                  value={customAspectForm.definition}
                  onChange={e => setCustomAspectForm({ ...customAspectForm, definition: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-emerald-800 mb-1">
                    Panduan Skor 10 (Kondisi Terbaik) <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Kondisi ideal / paling menguntungkan..."
                    value={customAspectForm.score10Guide}
                    onChange={e => setCustomAspectForm({ ...customAspectForm, score10Guide: e.target.value })}
                    className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="block font-bold text-rose-800 mb-1">
                    Panduan Skor 1 (Kondisi Terberat) <span className="text-rose-600">*</span>
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Kondisi paling tidak ideal..."
                    value={customAspectForm.score1Guide}
                    onChange={e => setCustomAspectForm({ ...customAspectForm, score1Guide: e.target.value })}
                    className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-rose-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Panduan Skor 2–9
                </label>
                <input
                  type="text"
                  placeholder="Contoh: Skor 7–9: Tinggi; Skor 4–6: Sedang; Skor 2–3: Rendah"
                  value={customAspectForm.intermediateGuide}
                  onChange={e => setCustomAspectForm({ ...customAspectForm, intermediateGuide: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowAddCustomAspectModal(false)}
                  className="rounded-lg border border-[#DCE5EC] px-4 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#008FA8] px-4 py-2 text-xs font-bold text-white hover:bg-[#007B91]"
                >
                  Simpan Aspek
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Panduan Skor Aspek (Info Modal) */}
      {viewingAspectGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 bg-[#F8FAFC]">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#008FA8]" />
                <h3 className="text-sm font-bold text-[#12263A]">
                  Panduan: {viewingAspectGuide.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingAspectGuide(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div>
                <span className="font-bold text-[#12263A] block mb-0.5">Definisi:</span>
                <p className="text-[#475569] leading-relaxed">{viewingAspectGuide.definition}</p>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                <span className="font-bold text-emerald-900 block mb-0.5">Skor 10 (Terbaik):</span>
                <p className="text-emerald-800">{viewingAspectGuide.score10Guide}</p>
              </div>

              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5">
                <span className="font-bold text-rose-900 block mb-0.5">Skor 1 (Terberat):</span>
                <p className="text-rose-800">{viewingAspectGuide.score1Guide}</p>
              </div>

              {viewingAspectGuide.intermediateGuide && (
                <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-2.5">
                  <span className="font-bold text-[#334155] block mb-0.5">Panduan Skor 2–9:</span>
                  <p className="text-[#475569]">{viewingAspectGuide.intermediateGuide}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end px-5 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setViewingAspectGuide(null)}
                className="rounded-xl bg-[#008FA8] px-4 py-2 text-xs font-bold text-white hover:bg-[#007B91]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Tambah / Edit Tindakan 5W2H */}
      {showActionPlanModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 bg-[#F8FAFC]">
              <div>
                <h3 className="text-sm font-bold text-[#12263A]">
                  {editingActionPlan ? 'Edit Tindakan 5W2H' : 'Tambah Tindakan 5W2H'}
                </h3>
                <p className="text-[11px] text-[#64748B]">
                  Kerangka RENANG (What, Why, Where, When, Who, How, How Much)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowActionPlanModal(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#E2E8F0]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveActionPlan} className="p-5 space-y-3.5 text-xs overflow-y-auto">
              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Akar Masalah yang Ditangani <span className="text-rose-600">*</span>
                </label>
                <div className="space-y-1.5 max-h-32 overflow-y-auto rounded-lg border border-[#CBD5E1] p-2 bg-[#F8FAFC]">
                  {rootCauses.map((rc, idx) => {
                    const isChecked = actionPlanForm.rootCauseIds.includes(rc.id);
                    return (
                      <label
                        key={rc.id}
                        className="flex items-start gap-2 p-1 rounded hover:bg-white cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={e => {
                            if (e.target.checked) {
                              setActionPlanForm({
                                ...actionPlanForm,
                                rootCauseIds: [...actionPlanForm.rootCauseIds, rc.id]
                              });
                            } else {
                              setActionPlanForm({
                                ...actionPlanForm,
                                rootCauseIds: actionPlanForm.rootCauseIds.filter(id => id !== rc.id)
                              });
                            }
                          }}
                          className="mt-0.5 rounded text-[#008FA8] focus:ring-[#008FA8]"
                        />
                        <span className="text-[11px] text-[#1E293B]">
                          <strong>AM #{idx + 1}:</strong> {rc.rootCause}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Solusi Dasar Terkait:
                </label>
                <select
                  value={actionPlanForm.solutionId}
                  onChange={e => setActionPlanForm({ ...actionPlanForm, solutionId: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                >
                  <option value="">Pilih solusi terkait (opsional)...</option>
                  {alternatives.map(alt => (
                    <option key={alt.id} value={alt.id}>
                      {alt.name} ({alt.rootCauseName.slice(0, 25)}...)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  What — Tindakan Perbaikan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Modifikasi fixture dengan sensor proximity auto-stop"
                  value={actionPlanForm.what}
                  onChange={e => setActionPlanForm({ ...actionPlanForm, what: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  Why — Target / Alasan Tindakan <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Mencegah pemasangan terbalik secara poka-yoke"
                  value={actionPlanForm.why}
                  onChange={e => setActionPlanForm({ ...actionPlanForm, why: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block font-bold text-[#12263A] mb-1">
                    Where — Lokasi <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Lini Welding 2"
                    value={actionPlanForm.where}
                    onChange={e => setActionPlanForm({ ...actionPlanForm, where: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#12263A] mb-1">
                    When — Jadwal <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: 15–20 Mar 2026"
                    value={actionPlanForm.when}
                    onChange={e => setActionPlanForm({ ...actionPlanForm, when: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#12263A] mb-1">
                    Who — PIC <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Budi (Mtc)"
                    value={actionPlanForm.who}
                    onChange={e => setActionPlanForm({ ...actionPlanForm, who: e.target.value })}
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  How — Cara Pelaksanaan <span className="text-rose-600">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  placeholder="Contoh: Desain bracket sensor, wiring ke PLC, trial 50 siklus"
                  value={actionPlanForm.how}
                  onChange={e => setActionPlanForm({ ...actionPlanForm, how: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#12263A] mb-1">
                  How Much — Estimasi Biaya / Sumber Daya <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Rp 450.000 & 4 jam kerja teknisi"
                  value={actionPlanForm.howMuch}
                  onChange={e => setActionPlanForm({ ...actionPlanForm, howMuch: e.target.value })}
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setShowActionPlanModal(false)}
                  className="rounded-xl border border-[#DCE5EC] px-4 py-2 text-xs font-semibold text-[#526477] hover:bg-[#F8FAFC]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#008FA8] px-4 py-2 text-xs font-bold text-white hover:bg-[#007B91]"
                >
                  Simpan Tindakan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

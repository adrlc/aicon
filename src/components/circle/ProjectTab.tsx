import React, { useState } from 'react';
import {
  FileText,
  Plus,
  CheckCircle2,
  Clock,
  Target,
  TrendingUp,
  ShieldAlert,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { ProjectData, CircleParticipation } from '../../types/circle';
import { circleService } from '../../services/circleService';

interface ProjectTabProps {
  participation: CircleParticipation;
  project: ProjectData | null;
  onRefresh: () => void;
}

export const ProjectTab: React.FC<ProjectTabProps> = ({
  participation,
  project,
  onRefresh
}) => {
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [theme, setTheme] = useState('Quality Defect & Scrap Reduction');
  const [summary, setSummary] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pdcaSteps = [
    { step: 1, name: 'Step 1: Activity Topic Selection & Target Setting', pdca: 'Plan' },
    { step: 2, name: 'Step 2: Grasping the Status Quo & Process Flow', pdca: 'Plan' },
    { step: 3, name: 'Step 3: Factor Analysis & Root Cause Investigation', pdca: 'Plan' },
    { step: 4, name: 'Step 4: Root Cause Determination & Verification', pdca: 'Plan' },
    { step: 5, name: 'Step 5: Countermeasure Formulation & Implementation', pdca: 'Do' },
    { step: 6, name: 'Step 6: Evaluation of Countermeasure Results', pdca: 'Check' },
    { step: 7, name: 'Step 7: Standardization & Operational Control', pdca: 'Action' },
    { step: 8, name: 'Step 8: Review & Reflection for Subsequent Topics', pdca: 'Action' },
  ];

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Please complete the required fields. Project Title is mandatory.');
      return;
    }

    const res = circleService.createProject(participation.participationId, title, theme, summary);
    if (res.success) {
      setIsCreating(false);
      setTitle('');
      setSummary('');
      setErrorMsg(null);
      onRefresh();
    } else {
      setErrorMsg(res.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* If Project Not Started (PRD Section 45) */}
      {!project && !isCreating && (
        <div className="surface-card p-8 sm:p-12 text-center">
          <div className="h-16 w-16 rounded-full bg-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center mx-auto text-[#008FA8] mb-4">
            <FileText className="h-8 w-8" />
          </div>
          {/* PRD Exact Empty State String */}
          <h2 className="text-2xl font-black text-[#0F172A] font-heading">
            Project Not Started
          </h2>
          <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto">
            Your Circle has not created a project yet.
          </p>

          <div className="mt-6 flex justify-center">
            {/* PRD Exact CTA String */}
            <button
              type="button"
              onClick={() => setIsCreating(true)}
              className="btn-pill-navy text-sm font-bold shadow-xs flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          </div>

          <div className="mt-10 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 max-w-xl mx-auto text-xs text-[#64748B] text-left">
            <strong className="font-bold text-[#0F172A] block mb-1">About QCC Risalah:</strong>
            Circle Leader initializes the project report following the standardized 8-step PDCA methodology. After project completion, the committee reviews the documentation to finalize category classification.
          </div>
        </div>
      )}

      {/* Creation Modal / Form Inline */}
      {isCreating && (
        <div className="surface-card p-6 sm:p-8">
          <div className="border-b border-[#E2E8F0] pb-4 mb-6">
            <h3 className="text-xl font-black text-[#0F172A] font-heading">
              Initialize Circle Project / Risalah
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Establish project reference for {participation.circleNameSnapshot} (Convention {participation.conventionId}).
            </p>
          </div>

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleCreateProject} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Project / Risalah Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Elimination of Welding Micro-Spatter Defect Using Synchronized Gas Nozzle"
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 px-3.5 text-sm text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#008FA8]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Improvement Theme
              </label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 px-3.5 text-sm text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#008FA8]/20"
              >
                <option value="Quality Defect & Scrap Reduction">Quality Defect & Scrap Reduction</option>
                <option value="Productivity & Cycle-Time Optimization">Productivity & Cycle-Time Optimization</option>
                <option value="Logistics Lead-Time & Warehouse Flow">Logistics Lead-Time & Warehouse Flow</option>
                <option value="Equipment Reliability & OEE Improvement">Equipment Reliability & OEE Improvement</option>
                <option value="Safety, Ergonometrics & 5S Environment">Safety, Ergonometrics & 5S Environment</option>
                <option value="Energy & Operational Cost Elimination">Energy & Operational Cost Elimination</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0F172A]">
                Brief Problem & Scope Summary
              </label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe current shopfloor pain point, root cause investigation hypothesis, or expected improvement target..."
                className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 px-3.5 text-sm text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#008FA8]/20"
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="rounded-full border border-[#CBD5E1] bg-white px-5 py-2.5 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-pill-navy text-xs font-bold py-2.5 px-6"
              >
                Save & Initialize Project
              </button>
            </div>
          </form>
        </div>
      )}

      {/* When Project is Active */}
      {project && (
        <div className="space-y-6">
          {/* Main Project Card */}
          <div className="surface-card p-6 sm:p-8 border-t-4 border-t-[#008FA8]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black text-[#008FA8] bg-[#E0F2FE] px-2.5 py-0.5 rounded-full">
                    {project.projectId}
                  </span>
                  <span className="text-xs text-[#64748B]">·</span>
                  <span className="text-xs font-bold text-[#475569]">{project.theme}</span>
                </div>
                <h3 className="mt-2 text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
                  {project.title}
                </h3>
              </div>

              <span className="rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 px-3.5 py-1 text-xs font-bold shrink-0">
                Status: {project.status}
              </span>
            </div>

            <p className="mt-4 text-sm text-[#475569] leading-relaxed">
              {project.summary}
            </p>

            {/* Quick Metrics */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-[#E2E8F0]">
              <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Current Phase</div>
                <div className="text-sm font-bold text-[#0F172A] mt-0.5">{project.stepName}</div>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Estimated Impact</div>
                <div className="text-sm font-bold text-emerald-600 mt-0.5">{project.targetSaving || 'Rp 148,500,000 / yr'}</div>
              </div>
              <div className="rounded-xl bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Last Updated</div>
                <div className="text-sm font-bold text-[#0F172A] mt-0.5">{project.updatedAt}</div>
              </div>
            </div>
          </div>

          {/* 8-Step PDCA Roadmap Breakdown */}
          <div className="surface-card p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4 mb-6">
              <div>
                <h4 className="text-base font-bold text-[#0F172A] font-heading">
                  Standard 8-Step PDCA Methodology Progress
                </h4>
                <p className="text-xs text-[#475569]">
                  Step-by-step audit of continuous improvement documentation.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#008FA8]">
                {project.currentStep} of 8 Steps Complete
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {pdcaSteps.map((stepItem) => {
                const isCompleted = stepItem.step < project.currentStep;
                const isCurrent = stepItem.step === project.currentStep;

                return (
                  <div
                    key={stepItem.step}
                    className={`rounded-xl p-4 border transition-all flex items-start justify-between gap-3 ${
                      isCurrent
                        ? 'border-[#008FA8] bg-[#F0F9FF] shadow-xs'
                        : isCompleted
                        ? 'border-[#CBD5E1] bg-white'
                        : 'border-[#E2E8F0] bg-[#F8FAFC] opacity-60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-500 text-white'
                            : isCurrent
                            ? 'bg-[#008FA8] text-white'
                            : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : stepItem.step}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#0F172A]">
                          {stepItem.name}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#64748B]">
                          Cycle Stage: <strong className="text-[#008FA8]">{stepItem.pdca}</strong>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-100 text-emerald-800'
                          : isCurrent
                          ? 'bg-[#008FA8] text-white'
                          : 'bg-[#E2E8F0] text-[#64748B]'
                      }`}
                    >
                      {isCompleted ? 'Done' : isCurrent ? 'Active' : 'Pending'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

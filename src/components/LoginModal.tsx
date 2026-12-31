import React, { useState } from 'react';
import { X, Lock, User, ArrowRight, ShieldCheck, CheckCircle, Sparkles, KeyRound } from 'lucide-react';
import { CircleUser, CircleParticipation } from '../types/circle';
import { circleService, DUMMY_CIRCLE_ACCOUNTS, DummyCircleAccount } from '../services/circleService';
import { startNewLoginSession } from './common/guidedTourUtils';
import { AiconLogo } from './AiconLogo';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchToSignup: () => void;
  onLoginSuccess: (user: CircleUser, participation: CircleParticipation) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onSwitchToSignup,
  onLoginSuccess
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAuthenticate = (u: string, p: string) => {
    setIsSubmitting(true);
    setErrorMessage(null);

    setTimeout(() => {
      const result = circleService.authenticateCircle(u, p);
      setIsSubmitting(false);

      if (result.success && result.user && result.participation) {
        const loginSessionId = startNewLoginSession();
        onLoginSuccess({ ...result.user, loginSessionId }, result.participation);
        onClose();
      } else {
        setErrorMessage(
          result.error || 'Invalid credentials. Please select one of the dummy circle accounts below.'
        );
      }
    }, 450);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setErrorMessage('Please complete the required fields.');
      return;
    }
    handleAuthenticate(username, password);
  };

  const handleQuickLogin = (account: DummyCircleAccount) => {
    setUsername(account.username);
    setPassword(account.password);
    handleAuthenticate(account.username, account.password);
  };

  const handleReset = () => {
    setErrorMessage(null);
    setUsername('');
    setPassword('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B092C]/65 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-[#E8E1EF] bg-white p-6 shadow-2xl sm:p-8 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={() => {
            handleReset();
            onClose();
          }}
          className="absolute top-5 right-5 rounded-full p-2 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] transition-colors"
          aria-label="Close dialog"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center justify-between mb-2">
          <span className="font-heading text-xl font-black tracking-tight text-[#241B2B]">AICON</span>
        </div>

        <h3 id="login-dialog-title" className="mt-2.5 text-2xl font-black text-[#241B2B] font-heading">
          Sign In to Circle Workspace
        </h3>
        <p className="mt-1 text-xs text-[#756B7D] leading-relaxed">
          Sign in to access your designated Circle Dashboard, manage team members, and view convention milestones.
        </p>

        {/* Quick Demo Access - Dummy Accounts (User Request) */}
        <div className="mt-5 rounded-xl bg-[#F1EAF8] border border-[#DDC9EB] p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-bold text-[#241B2B] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#4B1C75]" />
              <span>1-Click Demo Circle Accounts:</span>
            </span>
            <span className="text-[10px] font-mono text-[#4B1C75] bg-white px-2 py-0.5 rounded-full border border-[#DDC9EB]">
              PRD Pre-Configured
            </span>
          </div>

          <div className="space-y-2">
            {DUMMY_CIRCLE_ACCOUNTS.map((acc) => (
              <button
                key={acc.username}
                type="button"
                onClick={() => handleQuickLogin(acc)}
                className="w-full text-left p-2.5 rounded-lg bg-white hover:bg-[#F8F5FC]/50 border border-[#DDC9EB]/80 hover:border-[#8B3FC7] transition-all flex items-center justify-between group shadow-2xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#241B2B] group-hover:text-[#32114E] transition-colors">
                      {acc.circleName}
                    </span>
                    <span className="text-[10px] font-mono text-[#756B7D] bg-[#F8F5FD] px-1.5 py-0.2 rounded">
                      {acc.circleId}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#756B7D] mt-0.5">
                    Leader: <strong className="text-[#241B2B]">{acc.leaderName}</strong> · {acc.statusBadge}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-block text-[10px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-full">
                    {acc.badge}
                  </span>
                  <div className="h-7 w-7 rounded-full bg-[#F8F5FD] group-hover:bg-[#762EAA] group-hover:text-white flex items-center justify-center text-[#756B7D] transition-colors">
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-2 text-[10px] text-[#756B7D] text-center">
            Click any circle above for instant authenticated access.
          </div>
        </div>

        {/* Manual Credentials Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#756B7D] pb-1 border-b border-[#F8F5FD]">
            <KeyRound className="h-3.5 w-3.5 text-[#4B1C75]" />
            <span>Or Enter Credentials</span>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#241B2B]">Username</label>
            <div className="relative mt-1">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#756B7D]">
                <User className="h-4 w-4" />
              </div>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. qcc_hpk or circle username"
                className="w-full rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#8B3FC7]/20"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#241B2B]">Password</label>
            <div className="relative mt-1">
              <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#756B7D]">
                <Lock className="h-4 w-4" />
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="circle123"
                className="w-full rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#8B3FC7]/20"
              />
            </div>
          </div>

          {errorMessage && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full btn-pill-navy py-3 text-sm font-bold shadow-xs flex items-center justify-center gap-2"
          >
            <span>{isSubmitting ? 'Authenticating...' : 'Sign In to Circle Dashboard'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>

          <div className="pt-3 border-t border-[#E8E1EF] text-center text-xs text-[#756B7D]">
            <span>Need to register a new QCC team? </span>
            <button
              type="button"
              onClick={onSwitchToSignup}
              className="font-bold text-[#4B1C75] hover:underline"
            >
              REGISTER YOUR CIRCLE
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

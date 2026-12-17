import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface UbeSelectOption {
  value: string;
  label: string;
}

export interface UbeSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: UbeSelectOption[];
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  buttonClassName?: string;
  alignMenu?: 'left' | 'right';
}

/**
 * Custom AICON 2027 Ube Purple Select Dropdown.
 * Avoids Chromium/WebView native <select> triangle & vertical-alignment glitches.
 */
export const UbeSelect: React.FC<UbeSelectProps> = ({
  value,
  onChange,
  options,
  ariaLabel,
  placeholder = 'Pilih...',
  className = '',
  buttonClassName = '',
  alignMenu = 'left'
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(opt => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(prev => !prev)}
        className={`w-full h-11 rounded-xl border bg-white px-3.5 text-xs sm:text-[13px] font-medium text-[#241B2B] shadow-2xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
          open
            ? 'border-[#4B1C75] ring-2 ring-[#F1EAF8]'
            : 'border-[#E8E1EF] hover:border-[#DDC9EB]'
        } ${buttonClassName}`}
      >
        <span className="truncate text-left">
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[#756B7D] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-[#4B1C75]' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-40 mt-1.5 min-w-full w-max max-w-[300px] max-h-64 overflow-y-auto rounded-xl border border-[#E8E1EF] bg-white p-1.5 shadow-[0_14px_34px_-10px_rgba(33,19,51,0.22)] ${
            alignMenu === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map(opt => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                  isSelected
                    ? 'bg-[#F1EAF8] text-[#4B1C75] font-bold'
                    : 'text-[#241B2B] font-medium hover:bg-[#F8F5FC]'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && <Check className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default UbeSelect;

import React from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';

interface SidebarToggleButtonProps {
  isCollapsed: boolean;
  onClick: () => void;
  className?: string;
  labelCollapsed?: string;
  labelExpanded?: string;
}

/**
 * Reusable Workspace Sidebar Toggle button matching Circle Workspace's visual standard.
 * Renders PanelLeftOpen when collapsed/closed and PanelLeftClose when expanded/open.
 */
export const SidebarToggleButton: React.FC<SidebarToggleButtonProps> = ({
  isCollapsed,
  onClick,
  className = '',
  labelCollapsed = 'Buka sidebar',
  labelExpanded = 'Tutup sidebar'
}) => {
  const label = isCollapsed ? labelCollapsed : labelExpanded;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={!isCollapsed}
      title={label}
      className={`items-center justify-center rounded-xl text-[#4B1C75] bg-[#F8F5FD] hover:bg-[#F1EAF8] active:bg-[#E8DAF4] border border-[#E8E1EF] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 ${className}`}
    >
      {isCollapsed ? (
        <PanelLeftOpen className="h-4 w-4 shrink-0" />
      ) : (
        <PanelLeftClose className="h-4 w-4 shrink-0" />
      )}
    </button>
  );
};

export default SidebarToggleButton;

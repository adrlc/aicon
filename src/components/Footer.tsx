import React from 'react';
import { AiconLogo } from './AiconLogo';

interface FooterProps {
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onSelectQcc?: () => void;
  onSelectQcp?: () => void;
  onNavigateSection?: (sectionId: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenLogin,
  onOpenSignup,
  onSelectQcc,
  onSelectQcp,
  onNavigateSection,
}) => {
  const handleNav = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    if (onNavigateSection) {
      onNavigateSection(id);
    } else {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const currentYear = new Date().getFullYear().toString();

  return (
    <footer className="border-t border-[#32114E] bg-[#1B092C] text-[#DDC9EB]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3 text-left">
            <AiconLogo variant="light" height={24} showYear />
            <div className="pt-1">
              <h3 className="text-base font-bold text-white font-heading">
                ADR Innovation Convention
              </h3>
              <p className="text-xs text-[#C5A4DD] font-medium mt-0.5">
                Driving Improvement. Creating Impact.
              </p>
            </div>
          </div>

          {/* Navigation Column 1: ABOUT AICON */}
          <div className="md:col-span-3 text-left">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
              About AICON
            </h4>
            <ul className="mt-3.5 space-y-2 text-xs font-medium list-none p-0 m-0">
              <li>
                <a
                  href="#about"
                  onClick={(e) => handleNav(e, 'about')}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors"
                >
                  About AICON
                </a>
              </li>
              <li>
                <a
                  href="#programs"
                  onClick={(e) => handleNav(e, 'programs')}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors"
                >
                  Programs
                </a>
              </li>
              <li>
                <a
                  href="#journey"
                  onClick={(e) => handleNav(e, 'journey')}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors"
                >
                  Journey
                </a>
              </li>
              <li>
                <a
                  href="#announcements"
                  onClick={(e) => handleNav(e, 'announcements')}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors"
                >
                  Announcements
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  onClick={(e) => handleNav(e, 'faq')}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors"
                >
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          {/* Navigation Column 2: PROGRAMS */}
          <div className="md:col-span-2 text-left">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
              Programs
            </h4>
            <ul className="mt-3.5 space-y-2 text-xs font-medium list-none p-0 m-0">
              <li>
                <button
                  type="button"
                  onClick={onSelectQcc}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors text-left focus:outline-none focus-visible:underline"
                >
                  QCC
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onSelectQcp}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors text-left focus:outline-none focus-visible:underline"
                >
                  QCP
                </button>
              </li>
            </ul>
          </div>

          {/* Navigation Column 3: ACCESS */}
          <div className="md:col-span-2 text-left">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-white">
              Access
            </h4>
            <ul className="mt-3.5 space-y-2 text-xs font-medium list-none p-0 m-0">
              <li>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="inline-block py-1 text-[#DDC9EB] hover:text-white transition-colors text-left focus:outline-none focus-visible:underline"
                >
                  Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenSignup}
                  className="inline-block py-1 text-[#C5A4DD] hover:text-white transition-colors text-left font-semibold focus:outline-none focus-visible:underline"
                >
                  Registration
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar with Dynamic Current Calendar Year */}
        <div className="mt-12 border-t border-[#32114E] pt-6 text-xs text-[#C5A4DD] text-left">
          <p>© {currentYear} ADR Innovation Convention. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

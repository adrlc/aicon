// src/components/common/FaqRichAnswer.tsx
// Safe, structured, neutral-first React rich-text and media renderer for AICON 2027 FAQ answers.
// Design rules:
// - Neutral gray labels for section headings ("Sebelum Memulai", "Langkah-Langkah", etc.) — NO purple background/border
// - Compact neutral gray step circles (22px) for numbered step lists — NO purple circle fill
// - Understated neutral gray container for troubleshooting ("Jika Mengalami Kendala" / "Jika ...") sections
// - Compact spacing (14-15px text, 1.55 line-height, 10-14px section rhythm)
// - Protocol-validated hyperlinks [label](url); NEVER uses dangerouslySetInnerHTML or innerHTML.

import React from 'react';
import { ExternalLink, Film, Image as ImageIcon, Info } from 'lucide-react';
import { isSafeHttpOrRelativeUrl, type FaqMediaReference } from '../../types/faq';

interface FaqRichAnswerProps {
  answer: string;
  media?: FaqMediaReference[];
}

type AnswerBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

type AnswerSection =
  | { kind: 'blocks'; blocks: AnswerBlock[] }
  | { kind: 'troubleshooting'; heading: string; blocks: AnswerBlock[] };

const TROUBLESHOOTING_HEADING_PATTERN =
  /^(jika\b|kendala\b|mengatasi\b|solusi\b|troubleshoot|jika mengalami kendala)/i;

function parseAnswerBlocks(raw: string): AnswerBlock[] {
  const lines = String(raw || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: AnswerBlock[] = [];

  let paragraphBuffer: string[] = [];
  let ulBuffer: string[] = [];
  let olBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      blocks.push({ type: 'paragraph', text: paragraphBuffer.join(' ').trim() });
      paragraphBuffer = [];
    }
  };

  const flushUl = () => {
    if (ulBuffer.length > 0) {
      blocks.push({ type: 'ul', items: [...ulBuffer] });
      ulBuffer = [];
    }
  };

  const flushOl = () => {
    if (olBuffer.length > 0) {
      blocks.push({ type: 'ol', items: [...olBuffer] });
      olBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushUl();
      flushOl();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushUl();
      flushOl();
      blocks.push({ type: 'heading', text: headingMatch[1].trim() });
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      flushOl();
      ulBuffer.push(ulMatch[1].trim());
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      flushUl();
      olBuffer.push(olMatch[1].trim());
      continue;
    }

    flushUl();
    flushOl();
    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushUl();
  flushOl();

  return blocks;
}

/**
 * Groups troubleshooting headings ("Jika Mengalami Kendala", "Jika ...", etc.) with their
 * immediately following body blocks so they render in a quiet neutral-gray troubleshooting block.
 */
function groupIntoSections(blocks: AnswerBlock[]): AnswerSection[] {
  const sections: AnswerSection[] = [];
  let normalBuffer: AnswerBlock[] = [];

  const flushNormal = () => {
    if (normalBuffer.length > 0) {
      sections.push({ kind: 'blocks', blocks: normalBuffer });
      normalBuffer = [];
    }
  };

  let i = 0;
  while (i < blocks.length) {
    const current = blocks[i];
    if (current.type === 'heading' && TROUBLESHOOTING_HEADING_PATTERN.test(current.text)) {
      flushNormal();
      const bodyBlocks: AnswerBlock[] = [];
      let j = i + 1;
      while (j < blocks.length && blocks[j].type !== 'heading') {
        bodyBlocks.push(blocks[j]);
        j++;
      }
      sections.push({
        kind: 'troubleshooting',
        heading: current.text,
        blocks: bodyBlocks
      });
      i = j;
      continue;
    }
    normalBuffer.push(current);
    i++;
  }

  flushNormal();
  return sections;
}

/**
 * Renders inline tokens safely as React nodes:
 * - [label](url) -> validated anchor (blocks javascript:, data:, vbscript:, etc.)
 * - **bold** -> <strong>
 * - `code` -> <code>
 */
function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRegex = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = tokenRegex.exec(text);
  let idx = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    if (match[1] !== undefined && match[2] !== undefined) {
      const label = match[1];
      const href = match[2].trim();
      if (isSafeHttpOrRelativeUrl(href)) {
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        nodes.push(
          <a
            key={`${keyPrefix}-link-${idx}`}
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer' : undefined}
            className="inline-flex items-center gap-1 font-medium text-[#4B1C75] underline decoration-[#4B1C75]/35 underline-offset-2 hover:text-[#3D155F] hover:decoration-[#4B1C75] break-words"
          >
            <span>{label}</span>
            {isExternal && <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          </a>
        );
      } else {
        nodes.push(label);
      }
    } else if (match[3] !== undefined) {
      nodes.push(
        <strong key={`${keyPrefix}-bold-${idx}`} className="font-semibold text-[#1F1A26]">
          {match[3]}
        </strong>
      );
    } else if (match[4] !== undefined) {
      nodes.push(
        <code
          key={`${keyPrefix}-code-${idx}`}
          className="px-1.5 py-0.5 rounded bg-[#F1F0F4] text-[#2F2A36] text-[0.86em] font-mono break-words"
        >
          {match[4]}
        </code>
      );
    }

    lastIndex = match.index + match[0].length;
    idx++;
    match = tokenRegex.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function renderBlock(block: AnswerBlock, key: string): React.ReactNode {
  if (block.type === 'heading') {
    return (
      <div key={key} className="pt-1 first:pt-0">
        <span
          data-faq-section-label="true"
          className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#F1F0F4] text-[#2F2A36] text-[12px] sm:text-[12.5px] font-semibold tracking-[-0.005em]"
        >
          {renderInlineTokens(block.text, key)}
        </span>
      </div>
    );
  }

  if (block.type === 'paragraph') {
    return (
      <p key={key} className="text-[#3A3442] leading-[1.58]">
        {renderInlineTokens(block.text, key)}
      </p>
    );
  }

  if (block.type === 'ul') {
    return (
      <ul key={key} className="list-disc pl-5 space-y-1.5 text-[#3A3442] marker:text-[#8E8799]">
        {block.items.map((item, i) => (
          <li key={`${key}-li-${i}`} className="leading-[1.56]">
            {renderInlineTokens(item, `${key}-li-${i}`)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ol key={key} className="space-y-2 list-none pl-0 m-0">
      {block.items.map((item, i) => (
        <li key={`${key}-ol-${i}`} className="flex items-start gap-2.5">
          <span
            data-faq-step-number="true"
            aria-hidden="true"
            className="w-[22px] h-[22px] rounded-full bg-[#ECEBF0] text-[#2F2A36] text-[12px] font-semibold tabular-nums flex items-center justify-center shrink-0 mt-[1px]"
          >
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 text-[#3A3442] leading-[1.56]">
            {renderInlineTokens(item, `${key}-ol-${i}`)}
          </span>
        </li>
      ))}
    </ol>
  );
}

export const FaqRichAnswer: React.FC<FaqRichAnswerProps> = ({ answer, media }) => {
  const blocks = parseAnswerBlocks(answer);
  const sections = groupIntoSections(blocks);
  const safeMedia = (media || []).filter(
    (item) => item && isSafeHttpOrRelativeUrl(item.url) && String(item.alt || '').trim().length > 0
  );

  return (
    <div className="space-y-3 text-[14px] sm:text-[14.5px] leading-[1.58] text-[#3A3442] break-words">
      {sections.map((section, sIdx) => {
        if (section.kind === 'troubleshooting') {
          return (
            <div
              key={`sec-${sIdx}`}
              data-faq-troubleshooting-box="true"
              className="rounded-lg bg-[#F5F4F8] border border-[#E7E5ED] px-3.5 py-3 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#2F2A36]">
                <Info className="w-3.5 h-3.5 text-[#6E6778] shrink-0" aria-hidden="true" />
                <span>{section.heading}</span>
              </div>
              <div className="space-y-2 text-[13.5px] sm:text-[14px] text-[#3A3442]">
                {section.blocks.map((block, bIdx) =>
                  renderBlock(block, `sec-${sIdx}-blk-${bIdx}`)
                )}
              </div>
            </div>
          );
        }

        return (
          <div key={`sec-${sIdx}`} className="space-y-2.5">
            {section.blocks.map((block, bIdx) => renderBlock(block, `sec-${sIdx}-blk-${bIdx}`))}
          </div>
        );
      })}

      {safeMedia.length > 0 && (
        <div className="pt-1 space-y-3">
          {safeMedia.map((item) => (
            <figure
              key={item.id}
              className="rounded-lg border border-[#E5E1EC] bg-[#FAF9FC] overflow-hidden"
            >
              {item.media_type === 'image' ? (
                <img
                  src={item.url}
                  alt={item.alt}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="w-full max-h-[380px] object-contain bg-white"
                />
              ) : (
                <video
                  src={item.url}
                  controls
                  preload="metadata"
                  playsInline
                  aria-label={item.alt}
                  className="w-full max-h-[380px] bg-black"
                >
                  Browser Anda tidak mendukung pemutar video HTML5.
                </video>
              )}
              {(item.caption || item.alt) && (
                <figcaption className="px-3.5 py-2.5 text-xs text-[#6E6778] border-t border-[#E5E1EC] flex items-center gap-2">
                  {item.media_type === 'image' ? (
                    <ImageIcon className="w-3.5 h-3.5 text-[#6E6778] shrink-0" aria-hidden="true" />
                  ) : (
                    <Film className="w-3.5 h-3.5 text-[#6E6778] shrink-0" aria-hidden="true" />
                  )}
                  <span>{item.caption || item.alt}</span>
                </figcaption>
              )}
            </figure>
          ))}
        </div>
      )}
    </div>
  );
};

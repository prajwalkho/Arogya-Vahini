import React from 'react';

interface HighlightTextProps {
  text: string;
  query: string;
  className?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const HighlightText: React.FC<HighlightTextProps> = ({ text, query, className }) => {
  const trimmed = query.trim().replace(/^#/, '');
  if (!trimmed || !text) {
    return <span className={className}>{text}</span>;
  }

  const tokens: string[] = Array.from(
    new Set<string>(
      trimmed
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
    )
  );

  if (tokens.length === 0) {
    return <span className={className}>{text}</span>;
  }

  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, index) => {
        const isMatch = tokens.some((t) => part.toLowerCase() === t.toLowerCase());
        return isMatch ? (
          <mark
            key={index}
            className="bg-emerald-100 text-emerald-950 font-semibold rounded-sm px-0.5"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        );
      })}
    </span>
  );
};

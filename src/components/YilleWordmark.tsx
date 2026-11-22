import React from 'react';

interface YilleWordmarkProps {
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

/**
 * Monochrome text-only Yillee brand wordmark rendered in Pacifico Regular (weight 400).
 * Uses dark lettering in Light Mode and light lettering in Dark Mode — no icon, badge, or symbol.
 * Natural script letter spacing is preserved so connected glyphs flow smoothly, with generous
 * vertical line-height and horizontal padding so the descending "Y", ascenders, and trailing "ee" never clip.
 *
 * Font license notice: Pacifico is licensed under the SIL Open Font License 1.1
 * (Copyright © The Pacifico Project Authors, loaded via Google Fonts).
 */
export function YilleWordmark({
  size = 'md',
  compact = false,
  onClick,
  className = '',
}: YilleWordmarkProps) {
  const sizeClass = compact
    ? 'text-[19px]'
    : size === 'lg'
    ? 'text-[28px]'
    : size === 'sm'
    ? 'text-[20px]'
    : 'text-[24px]';

  const content = (
    <span
      className={`yille-wordmark inline-block whitespace-nowrap shrink-0 px-1 py-0.5 text-[#111114] dark:text-[#F5F5F7] ${sizeClass} ${className}`}
    >
      Yillee
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label="Yillee"
        className="inline-flex items-center rounded-lg px-1 -mx-1 py-0.5 text-left transition-opacity hover:opacity-80 cursor-pointer shrink-0 overflow-visible"
      >
        {content}
      </button>
    );
  }

  return (
    <span aria-label="Yillee" className="inline-flex items-center shrink-0 overflow-visible">
      {content}
    </span>
  );
}

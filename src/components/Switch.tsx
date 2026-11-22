import React from 'react';
import { Check, X } from 'lucide-react';

export interface SwitchProps {
  /** Whether the switch is currently enabled (ON) */
  checked: boolean;
  /** Callback invoked when the user toggles the switch */
  onCheckedChange: (checked: boolean) => void | Promise<void>;
  /** Whether the switch is non-interactive */
  disabled?: boolean;
  /** Whether an async preference update is currently saving */
  loading?: boolean;
  /** Optional DOM id for label association */
  id?: string;
  /** Accessible label when no visible label element is linked via aria-labelledby */
  'aria-label'?: string;
  /** ID(s) of the element(s) that label this switch */
  'aria-labelledby'?: string;
  /** ID(s) of the element(s) that describe this switch */
  'aria-describedby'?: string;
  /** Optional additional class names for layout positioning */
  className?: string;
  /** Optional test identifier */
  'data-testid'?: string;
}

/**
 * Yillee Design System — Standardized Accessible Toggle Switch
 *
 * Geometry & Positioning Specification:
 * - Track dimensions: 42 × 24px (box-border, border-0, p-[3px] internal padding -> 36 × 18px inner track)
 * - Thumb dimensions: 18 × 18px, pure white (#FFFFFF)
 * - OFF position: translate-x-0 (3px from left, 3px from top/bottom, 21px from right)
 * - ON position: translate-x-[18px] (21px from left, 3px from top/bottom, 3px from right)
 * - Thumb travel distance: 18px (single CSS translate property — no duplicate transform overrides)
 * - Enabled (ON) track: Yillee primary blue (#0066DD)
 * - Disabled (OFF) track: theme-aware neutral gray (#D4D4D8 light / #3F3F46 dark)
 * - Interactive touch target: minimum 44 × 44px hit area via ::before without enlarging the 42 × 24px track
 * - Motion: 170ms smooth transition, automatically disabled under prefers-reduced-motion
 */
export const Switch: React.FC<SwitchProps> = ({
  checked,
  onCheckedChange,
  disabled = false,
  loading = false,
  id,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  className = '',
  'data-testid': dataTestId,
}) => {
  const isDisabled = disabled || loading;

  const handleToggle = () => {
    if (isDisabled) return;
    void onCheckedChange(!checked);
  };

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-busy={loading || undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      disabled={isDisabled}
      data-state={checked ? 'checked' : 'unchecked'}
      data-testid={dataTestId}
      onClick={handleToggle}
      className={`relative inline-flex w-[42px] h-[24px] p-[3px] border-0 box-border shrink-0 items-center justify-start rounded-full cursor-pointer select-none transition-colors duration-170 ease-out motion-reduce:transition-none before:content-[''] before:absolute before:top-1/2 before:left-1/2 before:w-[44px] before:h-[44px] before:-translate-x-1/2 before:-translate-y-1/2 disabled:cursor-not-allowed disabled:opacity-54 ${
        checked
          ? 'bg-[#0066DD] hover:enabled:bg-[#0055BD] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]'
          : 'bg-zinc-300 dark:bg-zinc-700 hover:enabled:bg-zinc-400/80 dark:hover:enabled:bg-zinc-600 shadow-[inset_0_0_0_1px_rgba(17,17,20,0.14)] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]'
      } ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        data-slot="switch-thumb"
        className={`pointer-events-none block w-[18px] h-[18px] shrink-0 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.24)] transition-transform duration-170 ease-out motion-reduce:transition-none ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
};

export interface NotificationPreferenceToastProps {
  /** Concise confirmation message to display when non-null */
  message: string | null;
  /** Handler to manually dismiss the toast */
  onDismiss: () => void;
}

/**
 * Compact, non-intrusive Yillee toast notification for confirmed preference updates.
 * - Positioned bottom-right on desktop and mobile-safe bottom on small viewports.
 * - Uses fixed positioning so it never shifts page layout or causes horizontal overflow.
 * - Announces politely to assistive technologies via role="status" and aria-live="polite".
 */
export const NotificationPreferenceToast: React.FC<NotificationPreferenceToastProps> = ({
  message,
  onDismiss,
}) => {
  if (!message) return null;

  return (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex justify-center sm:justify-end pointer-events-none"
      data-testid="notif-pref-toast-container"
    >
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="notif-pref-toast"
        className="pointer-events-auto inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--surface-solid)] border border-[var(--border-strong)] shadow-lg text-xs font-medium text-[#111114] dark:text-[#F5F5F7] max-w-full sm:max-w-xs transition-opacity duration-150 motion-reduce:transition-none"
      >
        <Check
          className="w-3.5 h-3.5 text-[#0066DD] dark:text-[#64AAFF] shrink-0"
          aria-hidden="true"
        />
        <span className="truncate">{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 p-0.5 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

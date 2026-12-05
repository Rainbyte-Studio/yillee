import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  LifeBuoy,
  Mail,
  Monitor,
  Moon,
  Scale,
  Sun,
} from 'lucide-react';
import { YILLE_APP_META } from '../config/appMeta';
import {
  buildSupportMailtoHref,
  PolicySection,
  PublicPageRoute,
  YILLE_LEGAL_DOC_META,
  YILLE_PRIVACY_SECTIONS,
  YILLE_SUPPORT_CONFIG,
  YILLE_TERMS_SECTIONS,
} from '../config/legalAndSupportContent';
import { ThemePreference } from '../types/domain';
import { YilleWordmark } from './YilleWordmark';

function PublicThemeSelector({
  themePreference,
  onSelect,
}: {
  themePreference: ThemePreference;
  onSelect: (t: ThemePreference) => void;
}) {
  return (
    <div
      className="inline-flex items-center gap-0.5 p-1 rounded-xl liquid-glass-control"
      role="group"
      aria-label="Theme selector"
    >
      {[
        { id: 'light', label: 'Light', icon: Sun },
        { id: 'dark', label: 'Dark', icon: Moon },
        { id: 'system', label: 'System', icon: Monitor },
      ].map(({ id, label, icon: Icon }) => {
        const isSelected = themePreference === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(id as ThemePreference)}
            title={`${label} theme`}
            className={`flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg transition-all whitespace-nowrap shrink-0 ${
              isSelected
                ? 'bg-white dark:bg-zinc-900 text-[#111114] dark:text-[#F5F5F7] font-semibold shadow-2xs ring-1 ring-black/5 dark:ring-white/10'
                : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function handleSpaLinkClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  callback: () => void
) {
  if (
    e.button === 0 &&
    !e.metaKey &&
    !e.ctrlKey &&
    !e.shiftKey &&
    !e.altKey
  ) {
    e.preventDefault();
    callback();
  }
}

export function PublicPagesView({
  route,
  isAuthenticated,
  themePreference,
  onSelectTheme,
  onNavigatePublic,
  onReturnToApp,
}: {
  route: PublicPageRoute;
  isAuthenticated: boolean;
  themePreference: ThemePreference;
  onSelectTheme: (t: ThemePreference) => void;
  onNavigatePublic: (nextRoute: PublicPageRoute) => void;
  onReturnToApp: () => void;
}) {
  const [emailCopyState, setEmailCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const handleCopySupportEmail = async () => {
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(YILLE_SUPPORT_CONFIG.contactEmail);
      setEmailCopyState('copied');
      setTimeout(() => setEmailCopyState('idle'), 3500);
    } catch {
      setEmailCopyState('failed');
      setTimeout(() => setEmailCopyState('idle'), 4000);
    }
  };

  const navLinks: Array<{
    id: PublicPageRoute;
    label: string;
    href: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'support', label: 'Support', href: YILLE_APP_META.supportPath, icon: LifeBuoy },
    { id: 'privacy', label: 'Privacy Policy', href: YILLE_APP_META.privacyPath, icon: FileText },
    { id: 'terms', label: 'Terms of Service', href: YILLE_APP_META.termsPath, icon: Scale },
  ];

  const issueMailtoHref = buildSupportMailtoHref('issue');
  const featureMailtoHref = buildSupportMailtoHref('feature');

  return (
    <div className="min-h-dvh flex flex-col justify-between bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Shared Public Header */}
      <header className="liquid-glass sticky top-0 z-30 border-b px-4 sm:px-8 py-3.5">
        <div className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 min-w-0">
            <YilleWordmark size="md" onClick={onReturnToApp} />
            <nav
              aria-label="Public pages navigation"
              className="flex items-center gap-1 sm:gap-2 -ml-2 sm:ml-0"
            >
              {navLinks.map(({ id, label, href }) => {
                const isActive = route === id;
                return (
                  <a
                    key={id}
                    href={href}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={(e) => handleSpaLinkClick(e, () => onNavigatePublic(id))}
                    className={`px-2 sm:px-3 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap ${
                      isActive
                        ? 'font-semibold text-[var(--yille-link)] bg-[var(--surface-elevated)]'
                        : 'font-medium text-zinc-600 dark:text-zinc-400 hover:text-[#111114] dark:hover:text-[#F5F5F7]'
                    }`}
                  >
                    {label}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <PublicThemeSelector
              themePreference={themePreference}
              onSelect={onSelectTheme}
            />
            <a
              href="/"
              onClick={(e) => handleSpaLinkClick(e, onReturnToApp)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isAuthenticated ? 'Return to workspace' : 'Sign in to Yillee'}</span>
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-12 flex-1 space-y-8">
        {route === 'support' && (
          <div className="space-y-6">
            {/* Support Page Header */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                {YILLE_SUPPORT_CONFIG.providerName} · {YILLE_SUPPORT_CONFIG.country}
              </div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
                Yillee Support
              </h1>
              <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
                Need help with Yillee, found a bug, or have an idea that would improve your studio
                workflow? Reach out directly to Rainbyte Studio.
              </p>
            </div>

            {/* Concise Privacy & Security Reminder */}
            <div className="rounded-xl yille-solid-card p-5 space-y-2">
              <div className="text-xs font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                How support requests work
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {YILLE_SUPPORT_CONFIG.mailtoExplanation}
              </p>
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 pt-1">
                {YILLE_SUPPORT_CONFIG.safetyReminder}
              </p>
            </div>

            {/* Two Primary Working Support Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* 1. Report an issue */}
              <section className="rounded-xl yille-solid-card p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      {YILLE_SUPPORT_CONFIG.issueReport.title}
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {YILLE_SUPPORT_CONFIG.issueReport.description}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-b border-[var(--border-subtle)] pb-2">
                      <span>
                        To:{' '}
                        <strong className="font-mono text-[#111114] dark:text-[#F5F5F7]">
                          {YILLE_SUPPORT_CONFIG.issueReport.recipient}
                        </strong>
                      </span>
                      <span>
                        Subject:{' '}
                        <strong className="text-[#111114] dark:text-[#F5F5F7]">
                          {YILLE_SUPPORT_CONFIG.issueReport.subject}
                        </strong>
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Suggested editable email body:
                    </div>
                    <pre className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {YILLE_SUPPORT_CONFIG.issueReport.bodyLines
                        .filter((line) => line.length > 0)
                        .join('\n')}
                    </pre>
                  </div>
                </div>

                <div className="pt-1">
                  <a
                    href={issueMailtoHref}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg yille-btn-primary"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Report an issue</span>
                  </a>
                </div>
              </section>

              {/* 2. Suggest a feature */}
              <section className="rounded-xl yille-solid-card p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                      {YILLE_SUPPORT_CONFIG.featureSuggestion.title}
                    </h2>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {YILLE_SUPPORT_CONFIG.featureSuggestion.description}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-subtle)] space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 border-b border-[var(--border-subtle)] pb-2">
                      <span>
                        To:{' '}
                        <strong className="font-mono text-[#111114] dark:text-[#F5F5F7]">
                          {YILLE_SUPPORT_CONFIG.featureSuggestion.recipient}
                        </strong>
                      </span>
                      <span>
                        Subject:{' '}
                        <strong className="text-[#111114] dark:text-[#F5F5F7]">
                          {YILLE_SUPPORT_CONFIG.featureSuggestion.subject}
                        </strong>
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Suggested editable email body:
                    </div>
                    <pre className="font-mono text-[11px] text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                      {YILLE_SUPPORT_CONFIG.featureSuggestion.bodyLines
                        .filter((line) => line.length > 0)
                        .join('\n')}
                    </pre>
                  </div>
                </div>

                <div className="pt-1">
                  <a
                    href={featureMailtoHref}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg yille-btn-secondary"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Suggest a feature</span>
                  </a>
                </div>
              </section>
            </div>

            {/* Direct Email Address & Copy-Email Fallback */}
            <section className="rounded-xl yille-solid-card p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    Direct email address &amp; copy fallback
                  </h2>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    If your browser or device does not have a default mail handler configured, copy
                    our support address below:
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <a
                    href={`mailto:${YILLE_SUPPORT_CONFIG.contactEmail}`}
                    className="font-mono text-xs font-semibold yille-link px-3 py-2 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)]"
                  >
                    {YILLE_SUPPORT_CONFIG.contactEmail}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopySupportEmail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg yille-btn-secondary whitespace-nowrap shrink-0"
                  >
                    {emailCopyState === 'copied' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Copied email</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy email address</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div aria-live="polite" role="status" className="text-xs">
                {emailCopyState === 'copied' && (
                  <p className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Copied {YILLE_SUPPORT_CONFIG.contactEmail} to your clipboard. Paste it into
                      your preferred email client to compose a message.
                    </span>
                  </p>
                )}
                {emailCopyState === 'failed' && (
                  <p className="text-red-600 dark:text-red-400 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Automatic clipboard access was blocked by your browser. Please select and copy{' '}
                      <strong className="font-mono">{YILLE_SUPPORT_CONFIG.contactEmail}</strong>{' '}
                      directly.
                    </span>
                  </p>
                )}
              </div>
            </section>
          </div>
        )}

        {(route === 'privacy' || route === 'terms') && (
          <LegalDocumentView
            title={route === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
            subtitle={
              route === 'privacy'
                ? 'How Yillee and Rainbyte Studio handle account, workspace, and operational records.'
                : 'Operational terms governing access to and use of the Yillee web application.'
            }
            sections={route === 'privacy' ? YILLE_PRIVACY_SECTIONS : YILLE_TERMS_SECTIONS}
          />
        )}
      </main>

      {/* Shared Public Footer */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-solid)] px-4 sm:px-8 py-6">
        <div className="max-w-5xl w-full mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
              {YILLE_APP_META.productName}
            </span>
            <span>·</span>
            <span>{YILLE_APP_META.creatorAttribution}</span>
            <span>·</span>
            <span>{YILLE_APP_META.country}</span>
            <span>·</span>
            <a href={`mailto:${YILLE_APP_META.supportEmail}`} className="yille-link font-mono">
              {YILLE_APP_META.supportEmail}
            </a>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a
              href={YILLE_APP_META.supportPath}
              onClick={(e) => handleSpaLinkClick(e, () => onNavigatePublic('support'))}
              className={
                route === 'support'
                  ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                  : 'hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }
            >
              Support
            </a>
            <a
              href={YILLE_APP_META.privacyPath}
              onClick={(e) => handleSpaLinkClick(e, () => onNavigatePublic('privacy'))}
              className={
                route === 'privacy'
                  ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                  : 'hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }
            >
              Privacy Policy
            </a>
            <a
              href={YILLE_APP_META.termsPath}
              onClick={(e) => handleSpaLinkClick(e, () => onNavigatePublic('terms'))}
              className={
                route === 'terms'
                  ? 'font-semibold text-[#111114] dark:text-[#F5F5F7]'
                  : 'hover:text-[#111114] dark:hover:text-[#F5F5F7]'
              }
            >
              Terms of Service
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function LegalDocumentView({
  title,
  subtitle,
  sections,
}: {
  title: string;
  subtitle: string;
  sections: PolicySection[];
}) {
  return (
    <article className="space-y-6">
      {/* Draft Status Banner */}
      <div
        role="note"
        aria-label="Document status"
        className="rounded-xl yille-solid-card px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#111114] dark:text-[#F5F5F7]">
            {YILLE_LEGAL_DOC_META.draftNotice}
          </span>
        </div>
        <div className="text-zinc-500 dark:text-zinc-400 font-mono text-[11px] tabular-nums">
          Version {YILLE_LEGAL_DOC_META.documentVersion} · Revised{' '}
          {YILLE_LEGAL_DOC_META.revisionDateISO}
        </div>
      </div>

      {/* Document Header */}
      <header className="space-y-2">
        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          {YILLE_LEGAL_DOC_META.productName} · {YILLE_LEGAL_DOC_META.providerName} (
          {YILLE_LEGAL_DOC_META.country})
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-[#111114] dark:text-[#F5F5F7] font-display tracking-tight">
          {title}
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed max-w-2xl">
          {subtitle}
        </p>
      </header>

      {/* Document Sections */}
      <div className="rounded-xl yille-solid-card p-6 sm:p-8 divide-y divide-[var(--border-subtle)]">
        {sections.map((section) => (
          <section
            key={section.id}
            id={section.id}
            className="py-6 first:pt-0 last:pb-0 space-y-3"
          >
            <h2 className="text-base font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
              {section.heading}
            </h2>
            {section.paragraphs.map((p, idx) => (
              <p
                key={idx}
                className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed"
              >
                {p}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {section.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            )}
            {section.subsections &&
              section.subsections.map((sub, sIdx) => (
                <div key={sIdx} className="pt-2 space-y-2">
                  <h3 className="text-xs sm:text-sm font-semibold text-[#111114] dark:text-[#F5F5F7] font-display">
                    {sub.subheading}
                  </h3>
                  {sub.paragraphs.map((sp, pIdx) => (
                    <p
                      key={pIdx}
                      className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed"
                    >
                      {sp}
                    </p>
                  ))}
                  {sub.bullets && sub.bullets.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {sub.bullets.map((sb, bIdx) => (
                        <li key={bIdx}>{sb}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
          </section>
        ))}
      </div>
    </article>
  );
}

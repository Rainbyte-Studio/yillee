export interface ChangelogEntry {
  version: string;
  channel: 'Beta' | 'Stable';
  date: string;
  summary: string;
  highlights: string[];
}

/**
 * Versioned product changelog for Yillee.
 * Stored as a dedicated data module separate from UI presentation components.
 */
export const YILLE_CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.2.0',
    channel: 'Beta',
    date: '2026-11-03',
    summary: 'Expenses & Suppliers module, Quotes & Package Templates, and Yillee product name refinement.',
    highlights: [
      'Added Expenses & Suppliers inside Billing to manage suppliers, studio expenses, supplier payments, and recurring supplier renewal schedules separately from client revenue.',
      'Linked expenses and recurring schedules to multiple managed assets and client services, with Shared cost indicators and overlap notices alongside service direct costs.',
      'Introduced structured Quotes and reusable Package Templates with explicit project and service conversion workflows and clean print/PDF views.',
      'Corrected the product name and Pacifico wordmark across the entire application to Yillee.',
    ],
  },
  {
    version: '0.1.0',
    channel: 'Beta',
    date: '2026-11-03',
    summary: 'Initial Beta release with Digital Assets, refined navigation, and studio billing.',
    highlights: [
      'Refined operational navigation into Overview, Clients, Projects, Assets, Services, Billing, and Tasks, with Settings anchored above account controls.',
      'Expanded managed Websites into Digital Assets supporting Websites, E-commerce stores, Web applications, and Custom properties with type-aware fields.',
      'Streamlined Services ("All services" and "Renewals" views) and Billing ("Charges" and "Payments" views) while preserving idempotent renewal snapshots and minor-unit accounting.',
      'Added About Yillee in Settings with build metadata, release notes, font and open-source acknowledgements, and privacy-safe diagnostic copy.',
      'Introduced sequential empty-workspace onboarding, restrained Apple-inspired Liquid Glass navigation chrome, and the Pacifico Regular product wordmark.',
    ],
  },
];

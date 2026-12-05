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
    version: '0.4.1',
    channel: 'Beta',
    date: '2026-12-05',
    summary: 'Better layout on phones and tablets, and no more zoom when typing on iPhone.',
    highlights: [
      'On iPhone and iPad, tapping a field (for example on the sign-in screen) no longer zooms the page in. Pinch-to-zoom still works.',
      'On phones, the menu now lets you switch workspace, open Help & Support and see the app version, like the desktop sidebar.',
      'Search moves to its own row at the top on phones, so it is easier to use.',
      'Long dialogs scroll on small screens instead of being cut off, and wide tables and tab bars scroll sideways.',
      'The Support, Privacy and Terms pages fit phone screens without zooming out.',
    ],
  },
  {
    version: '0.4.0',
    channel: 'Beta',
    date: '2026-12-05',
    summary: 'Workspace avatar image, and workspace and Help menus close when clicking outside.',
    highlights: [
      'Workspace owners can upload an image as the workspace avatar in Settings → Workspace. Without an image, the monogram is shown as before.',
      'The workspace menu has a shortcut to the workspace settings and avatar.',
      'The workspace menu and the Help menu now close when you click anywhere else on the page or press Esc.',
    ],
  },
  {
    version: '0.3.3',
    channel: 'Beta',
    date: '2026-12-05',
    summary: 'New app icon and favicon.',
    highlights: [
      'Yillee now has its own icon: a black “Y” in light mode and a white one in dark mode, in the browser tab, bookmarks and the home screen.',
      'You can add Yillee to your phone or computer home screen with the new icon.',
    ],
  },
  {
    version: '0.3.2',
    channel: 'Beta',
    date: '2026-12-05',
    summary: 'Website leads show whether the visitor opted in to studio news.',
    highlights: [
      'Leads received from the website inquiry form show whether the visitor opted in to studio news, with the date and consent version.',
    ],
  },
  {
    version: '0.3.1',
    channel: 'Beta',
    date: '2026-12-04',
    summary: 'Every update now has its own version number.',
    highlights: [
      'Each change to Yillee gets a new version, listed here with its release notes.',
      'The current version is shown in the Help menu next to About Yillee.',
      'What’s new shows the five latest releases, with an option to see all of them.',
    ],
  },
  {
    version: '0.3.0',
    channel: 'Beta',
    date: '2026-12-03',
    summary: 'Stability and security hardening, private beta waitlist, and faster loading.',
    highlights: [
      'Deep links such as /privacy and /terms now open correctly after a page refresh, and unknown API paths return a clear error.',
      'New studios join through invitation or the private beta waitlist; platform operators approve requests from Studio Access & Waitlist.',
      'Client portal settings are visible only to workspace members and clients with an active portal membership.',
      'Error messages no longer show internal identifiers, and request limits protect sign-up and invitation flows.',
      'Large sections load on demand, so the app starts faster.',
      'Added security headers, App Check, daily backups and uptime monitoring.',
    ],
  },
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

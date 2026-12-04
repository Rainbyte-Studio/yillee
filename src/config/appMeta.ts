import { YILLE_CHANGELOG } from './changelog.ts';

export const OFFICIAL_MARKETING_URL = 'https://yillee.com';
export const OFFICIAL_APP_URL = 'https://app.yillee.com';
export const OFFICIAL_SUPPORT_EMAIL = 'help@rainbyte.studio';

export interface YilleAppMeta {
  productName: 'Yillee';
  description: string;
  creatorName: string;
  creatorAttribution: string;
  country: string;
  supportEmail: string;
  marketingWebsiteUrl: string;
  appUrl: string;
  version: string;
  releaseChannel: 'Early Access' | 'Beta' | 'Production';
  buildId: string;
  buildTimestampISO: string;
  supportPath: '/support';
  privacyPath: '/privacy';
  termsPath: '/terms';
}

// Fallback when the bundler did not inject build metadata (tests, tooling): the newest
// changelog entry, which `scripts/version.mjs check` keeps equal to package.json.
const LATEST_CHANGELOG_VERSION = YILLE_CHANGELOG[0]?.version ?? '0.0.0';

declare const __YILLE_APP_VERSION__: string | undefined;
declare const __YILLE_RELEASE_CHANNEL__: string | undefined;
declare const __YILLE_BUILD_ID__: string | undefined;
declare const __YILLE_BUILD_TIMESTAMP__: string | undefined;

const rawChannel =
  typeof __YILLE_RELEASE_CHANNEL__ !== 'undefined' && __YILLE_RELEASE_CHANNEL__
    ? __YILLE_RELEASE_CHANNEL__
    : 'Beta';

const normalizedChannel: YilleAppMeta['releaseChannel'] =
  rawChannel === 'Early Access' || rawChannel === 'Production' ? rawChannel : 'Beta';

export const YILLE_APP_META: YilleAppMeta = {
  productName: 'Yillee',
  description:
    'Yillee brings clients, digital assets, recurring services, renewals, projects, and billing together in one clear workspace.',
  creatorName: 'Rainbyte Studio',
  creatorAttribution: 'Built by Rainbyte Studio',
  country: 'Greece',
  supportEmail: OFFICIAL_SUPPORT_EMAIL,
  marketingWebsiteUrl: OFFICIAL_MARKETING_URL,
  appUrl: OFFICIAL_APP_URL,
  version:
    typeof __YILLE_APP_VERSION__ !== 'undefined' && __YILLE_APP_VERSION__
      ? __YILLE_APP_VERSION__
      : LATEST_CHANGELOG_VERSION,
  releaseChannel: normalizedChannel,
  buildId:
    typeof __YILLE_BUILD_ID__ !== 'undefined' && __YILLE_BUILD_ID__
      ? __YILLE_BUILD_ID__
      : `yillee-${LATEST_CHANGELOG_VERSION}+dev`,
  buildTimestampISO:
    typeof __YILLE_BUILD_TIMESTAMP__ !== 'undefined' && __YILLE_BUILD_TIMESTAMP__
      ? __YILLE_BUILD_TIMESTAMP__
      : '2026-04-13T12:00:00Z',
  supportPath: '/support',
  privacyPath: '/privacy',
  termsPath: '/terms',
};

export const EARLY_ACCESS_EMAIL_SUBJECT = 'Yillee — Early access request';

export const EARLY_ACCESS_EMAIL_BODY_TEMPLATE = [
  'Name: ',
  'Studio or company: ',
  'What kind of work do you do? ',
  'What would you like Yillee to help you manage? ',
].join('\n\n');

/**
 * Builds the privacy-safe mailto link for requesting early access to Yillee.
 * Never includes authentication tokens, client data, or internal IDs.
 */
export function buildEarlyAccessMailtoUrl(): string {
  const subject = encodeURIComponent(EARLY_ACCESS_EMAIL_SUBJECT);
  const body = encodeURIComponent(EARLY_ACCESS_EMAIL_BODY_TEMPLATE);
  return `mailto:${OFFICIAL_SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
}

export interface ThirdPartyAcknowledgement {
  name: string;
  category: string;
  license: string;
  notes: string;
}

export const THIRD_PARTY_ACKNOWLEDGEMENTS: ThirdPartyAcknowledgement[] = [
  {
    name: 'Pacifico',
    category: 'Brand Wordmark Font',
    license: 'SIL Open Font License 1.1',
    notes: 'Used exclusively for the Yillee brand wordmark.',
  },
  {
    name: 'Space Grotesk',
    category: 'Display & Section Headings Font',
    license: 'SIL Open Font License 1.1',
    notes: 'Used for page titles, section headings, and KPI figures.',
  },
  {
    name: 'Manrope',
    category: 'Primary Interface & Body Font',
    license: 'SIL Open Font License 1.1',
    notes: 'Used for body copy, tables, forms, and tabular numeric columns.',
  },
  {
    name: 'JetBrains Mono',
    category: 'Monospace Font',
    license: 'SIL Open Font License 1.1',
    notes: 'Used for build identifiers, invoice references, and technical codes.',
  },
  {
    name: 'React & React DOM',
    category: 'Application UI Runtime',
    license: 'MIT License',
    notes: 'Component rendering and state coordination.',
  },
  {
    name: 'Firebase Web SDK',
    category: 'Authentication & Cloud Firestore',
    license: 'Apache License 2.0',
    notes: 'Google authentication and workspace-isolated document persistence.',
  },
  {
    name: 'Lucide Icons',
    category: 'Interface Iconography',
    license: 'ISC License',
    notes: 'Vector icons across navigation and workspace views.',
  },
  {
    name: 'Tailwind CSS',
    category: 'Styling & Design Tokens',
    license: 'MIT License',
    notes: 'Utility styling, Light/Dark theme tokens, and Liquid Glass surfaces.',
  },
];

/**
 * Summarizes the user's browser and OS from navigator.userAgent without collecting
 * any personal, account, workspace, or financial information.
 */
export function summarizeBrowserEnvironment(userAgent?: string): string {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '');
  if (!ua) return 'Unknown environment';

  let browser = 'Browser';
  if (/Edg\/(\d+)/.test(ua)) {
    browser = `Edge ${RegExp.$1}`;
  } else if (/OPR\/(\d+)/.test(ua)) {
    browser = `Opera ${RegExp.$1}`;
  } else if (/Chrome\/(\d+)/.test(ua) && !/Edg|OPR/.test(ua)) {
    browser = `Chrome ${RegExp.$1}`;
  } else if (/Firefox\/(\d+)/.test(ua)) {
    browser = `Firefox ${RegExp.$1}`;
  } else if (/Version\/(\d+(?:\.\d+)?).*Safari/.test(ua) && !/Chrome/.test(ua)) {
    browser = `Safari ${RegExp.$1}`;
  }

  let os = 'OS';
  if (/Windows NT 10\.0/.test(ua)) {
    os = 'Windows 10/11';
  } else if (/Mac OS X (\d+[._]\d+)/.test(ua)) {
    os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
  } else if (/Android (\d+(?:\.\d+)?)/.test(ua)) {
    os = `Android ${RegExp.$1}`;
  } else if (/iPhone|iPad|iPod/.test(ua)) {
    os = 'iOS / iPadOS';
  } else if (/Linux/.test(ua)) {
    os = 'Linux';
  }

  return `${browser} (${os})`;
}

/**
 * Formats an ISO timestamp into a readable UTC string for technical diagnostics.
 */
export function formatBuildTimestamp(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  const d = new Date(parsed);
  return d.toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
}

export const APP_VERSION = YILLE_APP_META.version;
export const APP_ENVIRONMENT_LABEL = `${YILLE_APP_META.releaseChannel} ·Early Access`;

/**
 * Generates the privacy-safe 6-line diagnostic text for "Copy app details".
 * Explicitly excludes workspace names, client records, emails, UIDs, or financial figures.
 */
export function buildCopyAppDetailsText(
  meta: YilleAppMeta = YILLE_APP_META,
  envOverride?: {
    browserNameAndVersion?: string;
    osFamily?: string;
  }
): string {
  const ua = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '';
  let browser = envOverride?.browserNameAndVersion || 'Browser';
  let os = envOverride?.osFamily || 'OS';

  if (!envOverride?.browserNameAndVersion && ua) {
    if (/Edg\/(\d+)/.test(ua)) browser = `Edge ${RegExp.$1}`;
    else if (/OPR\/(\d+)/.test(ua)) browser = `Opera ${RegExp.$1}`;
    else if (/Chrome\/(\d+)/.test(ua) && !/Edg|OPR/.test(ua)) browser = `Chrome ${RegExp.$1}`;
    else if (/Firefox\/(\d+)/.test(ua)) browser = `Firefox ${RegExp.$1}`;
    else if (/Version\/(\d+(?:\.\d+)?).*Safari/.test(ua) && !/Chrome/.test(ua)) {
      browser = `Safari ${RegExp.$1}`;
    }
  }

  if (!envOverride?.osFamily && ua) {
    if (/Windows NT 10\.0/.test(ua)) os = 'Windows 10/11';
    else if (/Mac OS X (\d+[._]\d+)/.test(ua)) os = `macOS ${RegExp.$1.replace(/_/g, '.')}`;
    else if (/Android (\d+(?:\.\d+)?)/.test(ua)) os = `Android ${RegExp.$1}`;
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS / iPadOS';
    else if (/Linux/.test(ua)) os = 'Linux';
  }

  return [
    `Product: ${meta.productName}`,
    `Version: ${meta.version}`,
    `Release channel: ${meta.releaseChannel}`,
    `Build: ${meta.buildId} (${meta.buildTimestampISO})`,
    `Browser: ${browser}`,
    `OS: ${os}`,
  ].join('\n');
}

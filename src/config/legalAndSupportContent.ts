/**
 * Centralized Support, Privacy Policy, and Terms of Service content for Yillee.
 * Kept separate from presentation components for structured legal and product review.
 */

export type PublicPageRoute = 'support' | 'privacy' | 'terms';

export interface LegalDocumentMetadata {
  documentVersion: string;
  revisionDateISO: string;
  draftNotice: string;
  productName: 'Yillee';
  providerName: 'Rainbyte Studio';
  country: 'Greece';
  contactEmail: 'help@rainbyte.studio';
}

export const YILLE_LEGAL_DOC_META: LegalDocumentMetadata = {
  documentVersion: '0.2.0-draft.1',
  revisionDateISO: '2026-11-03',
  draftNotice: 'Draft — under review before commercial launch.',
  productName: 'Yillee',
  providerName: 'Rainbyte Studio',
  country: 'Greece',
  contactEmail: 'help@rainbyte.studio',
};

export interface SupportActionConfig {
  id: 'issue' | 'feature';
  title: string;
  description: string;
  recipient: 'help@rainbyte.studio';
  subject: string;
  bodyLines: string[];
}

export const YILLE_SUPPORT_CONFIG: {
  contactEmail: 'help@rainbyte.studio';
  providerName: 'Rainbyte Studio';
  country: 'Greece';
  safetyReminder: string;
  mailtoExplanation: string;
  issueReport: SupportActionConfig;
  featureSuggestion: SupportActionConfig;
} = {
  contactEmail: 'help@rainbyte.studio',
  providerName: 'Rainbyte Studio',
  country: 'Greece',
  safetyReminder:
    'Please do not include passwords, payment details, or confidential client information.',
  mailtoExplanation:
    'Selecting either action opens a pre-addressed draft in your default email application so you can review and edit the message before sending. Yillee never sends emails automatically in the background.',
  issueReport: {
    id: 'issue',
    title: 'Report an issue',
    description:
      'Let us know if something in Yillee is not working as expected. Include the steps that led to the problem and any non-sensitive build details.',
    recipient: 'help@rainbyte.studio',
    subject: 'Yillee — Issue report',
    bodyLines: [
      '- What were you trying to do?',
      '',
      '- What happened?',
      '',
      '- What did you expect?',
      '',
      '- Steps to reproduce:',
      '',
      '- App version / build, if available:',
      '',
    ],
  },
  featureSuggestion: {
    id: 'feature',
    title: 'Suggest a feature',
    description:
      'Share workflow improvements, digital asset capabilities, or studio billing refinements that would help your day-to-day work.',
    recipient: 'help@rainbyte.studio',
    subject: 'Yillee — Feature suggestion',
    bodyLines: [
      '- What would you like to do?',
      '',
      '- How do you handle this today?',
      '',
      '- How would this help your work?',
      '',
    ],
  },
};

/**
 * Builds an RFC 6068 compliant mailto URL with URL-encoded subject and body.
 * Never injects workspace records, client data, account identifiers, tokens, or URLs.
 */
export function buildSupportMailtoHref(type: 'issue' | 'feature'): string {
  const config =
    type === 'issue'
      ? YILLE_SUPPORT_CONFIG.issueReport
      : YILLE_SUPPORT_CONFIG.featureSuggestion;
  const encodedSubject = encodeURIComponent(config.subject);
  const encodedBody = encodeURIComponent(config.bodyLines.join('\n'));
  return `mailto:${config.recipient}?subject=${encodedSubject}&body=${encodedBody}`;
}

export interface PolicySection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  subsections?: Array<{
    subheading: string;
    paragraphs: string[];
    bullets?: string[];
  }>;
}

export const YILLE_PRIVACY_SECTIONS: PolicySection[] = [
  {
    id: 'provider-and-scope',
    heading: '1. Provider, Scope, and Contact Details',
    paragraphs: [
      'Yillee is a web application for managing clients, quotes, projects, digital assets, recurring services, client billing, and studio expenses, built and operated under the Rainbyte Studio brand in Greece.',
      'This Privacy Policy draft describes how information is handled in the current Beta implementation of Yillee. Formal legal entity registration details, controller/processor designations, and commercial launch disclosures are under review prior to general commercial availability.',
      'For any questions about this policy or how data is handled in Yillee, contact Rainbyte Studio at help@rainbyte.studio.',
    ],
  },
  {
    id: 'data-categories',
    heading: '2. Categories of Data Processed in Yillee',
    paragraphs: [
      'Yillee separates information into two distinct categories based on how the application operates:',
    ],
    subsections: [
      {
        subheading: 'A. Data used to operate Yillee and manage user accounts',
        paragraphs: [
          'When you sign in to Yillee and configure your user profile or workspaces, the application processes:',
        ],
        bullets: [
          'Authentication profile details provided through Google Sign-In via Firebase Authentication: your Firebase User UID, email address, display name, and authentication provider identifier (google.com).',
          'User interface preferences stored in your user profile document (users/{userId}) and mirrored in your browser’s localStorage: theme preference (Light, Dark, or System) and reduced-transparency accessibility preference.',
          'Workspace membership and access-control records (user_memberships and workspaces/{workspaceId}/members): your User UID, email address, display name, assigned workspace role (Owner or Member), the UID of the user who granted access, and creation/update timestamps.',
          'Client portal account and membership records (user_client_memberships and workspaces/{workspaceId}/client_memberships): your User UID, verified email address, display name, assigned client role (Client Admin or Client Member), invited client organization identifier, and activation/login timestamps.',
          'Client portal invitation records (workspaces/{workspaceId}/client_invitations): invited email address, client role, single-use cryptographic token SHA-256 hashes (raw tokens are never stored in the database or server logs), expiration timestamps, and redemption status.',
        ],
      },
      {
        subheading: 'B. Workspace and client records entered by businesses using Yillee',
        paragraphs: [
          'Workspace Owners and authorized Members enter operational business records into their isolated workspace (workspaces/{workspaceId}). Depending on how a business uses Yillee, this data may include:',
        ],
        bullets: [
          'Workspace profile data: business or studio name, workspace slug, monogram text, contact email, contact phone, billing address, tax identification / VAT number, default currency, timezone, and date format.',
          'Client records (clients) and portal enablement profiles (portal_clients): client or business name, primary contact name, email address, phone number, billing address, tax identification number, status (active or archived), portal enablement status, and internal notes.',
          'Quote and package template records (quotes and package_templates): quote numbers, titles, validity dates, line items, scope, deliverables, exclusions, payment terms, and historical sent snapshots. When client quotes are published to the Client Portal (portal_quotes), only sent or decided commercial versions are made accessible to authorized Client Admins without exposing internal studio notes, supplier costs, or margins.',
          'Project records (projects) and client-facing project updates (portal_projects): project name, type, status, agreed one-time fee, delivery checklist items, published milestones, target delivery dates, client status summaries, and requested client action items.',
          'Digital asset records (websites) and client portal projections (portal_assets): asset name, asset type (Website, E-commerce store, Web application, or Custom), URL or primary identifier, platform/stack, hosting provider, domain registrar, and operational status. Client-facing projections strictly omit private credential vault hints (credentialRef) and internal notes.',
          'Recurring service and renewal records (services and renewals) and portal projections (portal_services and portal_service_pricing): service name, category, agreed selling price, billing interval, coverage and renewal dates, and provider details. Internal notes, direct provider costs, and studio margin details are strictly omitted from client-visible projections.',
          'Operational billing, expense, and task records (charges, payments, suppliers, expenses, expense_payments, recurring_expense_schedules, tasks, and activities): client charge descriptions, due dates, payment allocations, supplier profiles, studio expense occurrences, supplier payment allocations, recurring supplier renewal schedules, task titles/assignees/logged minutes, and append-only workspace activity log entries recording which user created or modified a record.',
          'Support request records and messages (support_requests and public replies): client-submitted or studio-triaged support requests, category, subject, description, client urgency, status, and public conversation replies visible to both the client organization and studio team. Studio-only triage details, logged time, priority, billing classification, and internal notes are stored in separate protected collections (support_request_internal and support_request_notes) and are never exposed to client users.',
        ],
      },
    ],
  },
  {
    id: 'purposes-and-roles',
    heading: '3. Purposes of Processing, Provider Roles, and Legal Bases',
    paragraphs: [
      'Yillee processes the information described above strictly to provide the application’s core functionality:',
    ],
    bullets: [
      'Authenticating users via Google Sign-In and maintaining active sessions.',
      'Enforcing strict multi-workspace isolation and role-based access control (Owner and Member permissions for studios; Client Admin and Client Member permissions for client organizations) through application logic and Cloud Firestore security rules.',
      'Storing, displaying, and calculating operational studio data—including upcoming service renewals, supplier expense renewals, project checklists, and minor-unit client charge and studio expense balances.',
      'Providing an isolated Client Portal allowing invited clients to review published projects, track active recurring services, view outstanding billing and payment history (for Client Admins), accept or decline quotes, and submit and respond to support requests.',
      'Maintaining an append-only activity log within each workspace so team members can see a clear history of operational changes.',
      'Remembering per-user visual theme (Light, Dark, System) and transparency accessibility settings.',
    ],
    subsections: [
      {
        subheading: 'Provider roles and legal bases (under pre-launch legal review)',
        paragraphs: [
          'Where a business or studio uses Yillee to store information about its own clients or suppliers, the allocation of data protection roles (such as whether the workspace operator acts as a data controller for its client records and Rainbyte Studio acts as a service provider / processor, and the terms of any applicable Data Processing Agreement) is a legal matter requiring formal confirmation before commercial launch.',
          'Similarly, the specific legal bases under applicable data protection law (such as performance of a contract, legitimate interests, or compliance with legal obligations) are being finalized as part of pre-launch legal review. Rainbyte Studio does not treat ordinary use of the Yillee interface as blanket consent to unrelated processing.',
        ],
      },
    ],
  },
  {
    id: 'infrastructure-and-third-parties',
    heading: '4. Authentication, Infrastructure, and Third-Party Services',
    paragraphs: [
      'The current implementation of Yillee relies on the following technical providers:',
    ],
    bullets: [
      'Google Firebase Authentication: Handles Google Sign-In (OAuth popup flow) and session token management.',
      'Google Cloud Firestore: Stores user profiles, workspace memberships, client memberships, and workspace-scoped business collections.',
      'Google Cloud Run / Application Hosting: Serves the Yillee web application.',
      'Google Fonts (fonts.googleapis.com and fonts.gstatic.com): Serves the Pacifico, Space Grotesk, Manrope, and JetBrains Mono typefaces to your browser, which involves standard web font requests from your device to Google’s servers.',
    ],
    subsections: [
      {
        subheading: 'Infrastructure locations and international transfers',
        paragraphs: [
          'Cloud infrastructure resources used by Yillee may operate across multiple Google Cloud / Firebase regions depending on deployment configuration. Rainbyte Studio does not claim EU-only hosting unless and until specific regional locks and transfer safeguards are formally verified and documented for production workspaces.',
        ],
      },
    ],
  },
  {
    id: 'workspace-access-and-isolation',
    heading: '5. Workspace Membership, Client Portal, and Access Controls',
    paragraphs: [
      'Yillee is architected around strict workspace and organization isolation. New user accounts are not automatically added to existing workspaces or client organizations.',
      'Within a workspace, all studio members granted access by a Workspace Owner can view and manage operational records (clients, quotes, projects, digital assets, services, renewals, charges, payments, suppliers, expenses, tasks, and the workspace activity log). Only users with the Owner role can modify workspace-level branding and settings, seed or clear labeled demo data, configure Client Portal permissions, or manage workspace members.',
      'Client Portal access is strictly opt-in and client-isolated. Clients cannot access a workspace unless an authorized studio user explicitly enables portal access and issues an individual invitation to a verified email address. Client users only have access to designated client projections for their specific client organization, and never have access to studio internal notes, provider costs, supplier expenses, other clients’ records, or studio workspace settings.',
    ],
  },
  {
    id: 'storage-logging-and-analytics',
    heading: '6. Browser Storage, Logging, Analytics, and Retention',
    paragraphs: [
      'Based on the current application code:',
    ],
    bullets: [
      'Browser storage: Yillee stores two interface preference keys in localStorage (yille_theme_pref and yille_reduce_transparency). Firebase Authentication also uses browser storage (such as IndexedDB or localStorage) to persist your signed-in session.',
      'Application and security logging: Workspace actions create append-only entries in workspaces/{workspaceId}/activities (recording actor UID, actor display name, event type, summary, and UTC timestamp). If a Firestore permission or network error occurs, structured diagnostic details are logged to the local browser console. Underlying cloud infrastructure also maintains standard HTTP and service logs.',
      'Analytics and cookies: The Yillee application code does not embed third-party advertising trackers or marketing pixels, and measurementId in the Firebase configuration is currently unset. Standard authentication and infrastructure requests by Google Firebase may still set or read technical storage or cookies required for security and session continuity.',
      'Diagnostic copy tool: The "Copy app details" button in Settings → About Yillee copies only the product name, version, release channel, build ID/timestamp, browser name/version, and operating-system family to your clipboard. It never collects or transmits workspace or personal data.',
      'Data retention and deletion: Workspace users can edit or archive client and supplier records and owners can remove demo data in the app. Formal data retention schedules, automated workspace/account deletion pipelines, and backup expiration periods have not yet been established, and deletion from active tables does not guarantee instant removal from all infrastructure backups.',
    ],
  },
  {
    id: 'rights-and-contact',
    heading: '7. Data Export, Requests, and Policy Updates',
    paragraphs: [
      'Authenticated workspace users can export their workspace’s Clients, Projects, Assets, Services, Charges, Payments, Suppliers, and Expenses to UTF-8 CSV files at any time from Settings → Workspace & Access.',
      'To ask questions about privacy, or to request access, correction, export assistance, or deletion of account or workspace data, contact Rainbyte Studio at help@rainbyte.studio. Please do not send passwords or sensitive client credentials by email.',
      'When this draft policy is updated, we will revise the document version and revision date displayed at the top of this page.',
    ],
  },
];

export const YILLE_TERMS_SECTIONS: PolicySection[] = [
  {
    id: 'service-overview',
    heading: '1. Overview of Yillee',
    paragraphs: [
      'Yillee is a web application built by Rainbyte Studio (Greece) that helps freelancers, web studios, and digital agencies organize clients, quotes, projects, managed digital assets, recurring services, renewals, operational billing records, studio expenses, suppliers, and tasks.',
      'These Terms of Service are a pre-launch draft governing use of the current Beta version of Yillee. Commercial subscription terms, service-level commitments, and final legal provisions are under review before commercial launch.',
    ],
  },
  {
    id: 'accounts-and-workspaces',
    heading: '2. Accounts, Workspaces, and Role Permissions',
    paragraphs: [
      'Access to Yillee requires signing in with a valid Google account via Firebase Authentication.',
      'In Yillee, users and business workspaces are distinct. Creating a workspace assigns you the Owner role for that workspace. Workspace Owners may grant access to additional team members as Owners or Members.',
    ],
    bullets: [
      'Workspace Owners control workspace settings, regional defaults, demo data seeding/removal, and team member access.',
      'Workspace Members have operational access to view, create, and update clients, quotes, projects, digital assets, services, renewals, charges, payments, suppliers, expenses, and tasks within the workspace they are added to.',
      'Workspace Owners are responsible for verifying the identity of users they add to their workspace and for revoking access when a team member should no longer have access.',
    ],
  },
  {
    id: 'operational-billing-disclaimer',
    heading: '3. Operational Financial Tracking Only (No Statutory Invoicing or Tax Filing)',
    paragraphs: [
      'Yillee includes tools to record project fees, service renewal charges, studio expenses, supplier payment allocations, partial or full client payment allocations, and external invoice reference strings.',
      'These features are strictly for internal operational tracking. Yillee is not a certified accounting system, statutory invoicing provider, electronic tax-reporting integration (such as Greek AADE / myDATA), payment processor, or source of tax or legal advice. You remain solely responsible for issuing legally compliant invoices, collecting and remitting taxes, and maintaining official accounting books in your jurisdiction.',
    ],
  },
  {
    id: 'user-data-and-credentials',
    heading: '4. User Responsibilities for Uploaded Data',
    paragraphs: [
      'You are responsible for all client, project, asset, service, supplier, and financial data entered into your workspace, including ensuring that you have the necessary rights and notices in place to store your clients’ and suppliers’ business contact and billing details in Yillee.',
      'Do not store plaintext passwords, secret API keys, private cryptographic keys, or payment card numbers in Yillee. The Credential Vault Reference field on Digital Assets is intended solely for non-sensitive location hints (for example, "1Password // Client Vault").',
    ],
  },
  {
    id: 'acceptable-use',
    heading: '5. Acceptable Use',
    paragraphs: [
      'When using Yillee, you agree not to:',
    ],
    bullets: [
      'Attempt to access workspaces, collections, or user profiles to which you have not been granted membership.',
      'Probe, bypass, or interfere with Cloud Firestore security rules, authentication flows, or application availability.',
      'Use Yillee to store unlawful, infringing, fraudulent, or malicious content.',
      'Misrepresent your identity or affiliation when creating workspaces or contacting support.',
    ],
  },
  {
    id: 'intellectual-property',
    heading: '6. Ownership of Content and Product Materials',
    paragraphs: [
      'Your Workspace Data: Between you and Rainbyte Studio, you (and, where applicable, your clients) retain ownership of the client records, project details, digital asset inventories, and financial records you enter into your workspace.',
      'Yillee Product Materials: Rainbyte Studio retains all rights, title, and interest in and to the Yillee application, interface design, software code, documentation, and the Yillee name and wordmark. Workspace branding configured inside a workspace (such as your studio name and monogram) remains separate from Yillee product branding.',
    ],
  },
  {
    id: 'third-party-services-and-changes',
    heading: '7. Third-Party Infrastructure and Beta Service Changes',
    paragraphs: [
      'Yillee depends on third-party infrastructure, including Google Firebase (Authentication and Cloud Firestore) and Google Fonts. Continued availability of authentication and data persistence depends on the operation of those services.',
      'Because Yillee is currently in Beta (v0.2.0), Rainbyte Studio may update, refine, or change features, user interface components, or workspace limits as the product evolves. Commercial pricing, trial durations, refund policies, automatic subscription renewal terms, liability limitations, and governing law / dispute resolution terms have not yet been established and will be published before paid commercial plans are introduced.',
    ],
  },
  {
    id: 'export-and-closure',
    heading: '8. Data Export, Account Closure, and Contact',
    paragraphs: [
      'You can export your workspace’s Clients, Projects, Assets, Services, Charges, Payments, Suppliers, and Expenses in UTF-8 CSV format at any time from Settings → Workspace & Access. Workspace Owners can also remove team members or clear labeled demo records directly in the interface.',
      'Self-service full workspace deletion and automated account deletion are not yet implemented in the application interface. To request workspace removal, account closure, or assistance with your data, contact Rainbyte Studio at help@rainbyte.studio.',
    ],
  },
];

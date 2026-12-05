import crypto from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import {
  validateRainbyteInquiryPayload,
  type ValidatedRainbyteInquiry,
} from '../domain/businessLogic.ts';
import type { Lead, PortalNotification } from '../types/domain.ts';

export class WebhookProcessingError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'WebhookProcessingError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Constant-time string equality check to prevent timing attacks on API keys and HMAC signatures.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Computes HMAC-SHA256 signature for `${timestamp}.${rawBody}` given the webhook secret.
 */
export function computeRainbyteWebhookSignature(
  secret: string,
  timestamp: string | number,
  rawBody: string | Buffer
): string {
  return crypto.createHmac('sha256', secret).update(String(timestamp) + '.').update(rawBody).digest('hex');
}

/**
 * Resolves header value regardless of casing or array formatting.
 */
export function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return (v[0] || '').trim();
      return (v || '').trim();
    }
  }
  return '';
}

const isExternalId = (value: string) => /^[a-zA-Z0-9_-]{1,100}$/.test(value);

export function getRainbyteWorkspaceId(env: NodeJS.ProcessEnv): string {
  const workspaceId = (env.RAINBYTE_WORKSPACE_ID || '').trim();
  if (!isExternalId(workspaceId)) {
    throw new WebhookProcessingError(503, 'WORKSPACE_NOT_CONFIGURED', 'Rainbyte workspace is not configured.');
  }
  return workspaceId;
}

export function validateRainbyteWebhookConfig(env: NodeJS.ProcessEnv): void {
  getRainbyteWorkspaceId(env);
  const apiKey = (env.YILLEE_CRM_API_KEY || '').trim();
  const secret = (env.YILLEE_CRM_WEBHOOK_SECRET || '').trim();
  if (apiKey.length < 32 || secret.length < 32 || timingSafeStringEqual(apiKey, secret)) {
    throw new WebhookProcessingError(503, 'SERVICE_UNCONFIGURED', 'Rainbyte integration credentials are not configured correctly.');
  }
}

export interface ProcessWebhookParams {
  db: Firestore | (() => Firestore);
  headers: Record<string, string | string[] | undefined>;
  rawBody: string | Buffer;
  env?: NodeJS.ProcessEnv;
  nowMs?: number;
}

export interface ProcessWebhookResult {
  success: boolean;
  leadId: string;
  inquiryId: string;
  workspaceId: string;
  duplicate: boolean;
  message: string;
}

/**
 * Ingests an incoming project inquiry from Rainbyte Studio via authenticated webhook.
 * Enforces API Key, HMAC-SHA256 signature, 5-minute replay window, and atomic idempotency.
 * Customer PII is never exposed in server logs.
 */
export async function processRainbyteInquiryWebhook(
  params: ProcessWebhookParams
): Promise<ProcessWebhookResult> {
  const { db: database, headers, rawBody, env = process.env, nowMs = Date.now() } = params;

  validateRainbyteWebhookConfig(env);

  // 1. Authenticate with Authorization: Bearer <API_KEY>
  const authHeader = getHeader(headers, 'authorization');
  if (!authHeader.startsWith('Bearer ')) {
    throw new WebhookProcessingError(
      401,
      'UNAUTHORIZED',
      'Missing or malformed Authorization header. Bearer API key required.'
    );
  }
  const providedApiKey = authHeader.slice('Bearer '.length).trim();
  const configuredApiKey = (env.YILLEE_CRM_API_KEY || '').trim();

  if (!timingSafeStringEqual(providedApiKey, configuredApiKey)) {
    throw new WebhookProcessingError(
      401,
      'UNAUTHORIZED',
      'Invalid API key provided.'
    );
  }

  // 2. Extract required Rainbyte headers
  const signature = getHeader(headers, 'x-rainbyte-signature');
  const timestampHeader = getHeader(headers, 'x-rainbyte-timestamp');
  const idempotencyKey = getHeader(headers, 'x-idempotency-key');
  const inquiryIdHeader = getHeader(headers, 'x-rainbyte-inquiry-id');

  if (!signature || !timestampHeader || !idempotencyKey || !inquiryIdHeader) {
    throw new WebhookProcessingError(
      400,
      'MISSING_REQUIRED_HEADERS',
      'Missing required webhook headers: X-Rainbyte-Signature, X-Rainbyte-Timestamp, X-Idempotency-Key, and X-Rainbyte-Inquiry-Id are all required.'
    );
  }

  // 3. Verify timestamp within 5-minute clock tolerance (300,000 ms)
  const parsedTimestamp = Number(timestampHeader);
  if (!/^\d{1,13}$/.test(timestampHeader) || !Number.isSafeInteger(parsedTimestamp) || parsedTimestamp <= 0) {
    throw new WebhookProcessingError(
      400,
      'INVALID_TIMESTAMP',
      'X-Rainbyte-Timestamp must be a valid numeric Unix timestamp.'
    );
  }
  // Convert seconds to milliseconds if timestamp is in seconds (< 1e11)
  const timestampMs = parsedTimestamp < 1e11 ? parsedTimestamp * 1000 : parsedTimestamp;
  const clockSkewMs = Math.abs(nowMs - timestampMs);
  const MAX_CLOCK_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes

  if (clockSkewMs > MAX_CLOCK_TOLERANCE_MS) {
    throw new WebhookProcessingError(
      400,
      'TIMESTAMP_OUT_OF_TOLERANCE',
      `Webhook timestamp exceeds maximum 5-minute clock tolerance (skew: ${Math.round(clockSkewMs / 1000)}s).`
    );
  }

  // 4. Verify HMAC-SHA256 signature
  const configuredSecret = (env.YILLEE_CRM_WEBHOOK_SECRET || '').trim();

  const expectedSignature = computeRainbyteWebhookSignature(
    configuredSecret,
    timestampHeader,
    rawBody
  );

  if (!timingSafeStringEqual(signature.toLowerCase(), expectedSignature.toLowerCase())) {
    throw new WebhookProcessingError(
      401,
      'INVALID_SIGNATURE',
      'X-Rainbyte-Signature HMAC-SHA256 verification failed.'
    );
  }

  // 5. Parse and validate payload
  let parsedPayload: unknown;
  try {
    parsedPayload = JSON.parse(typeof rawBody === 'string' ? rawBody : new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  } catch {
    throw new WebhookProcessingError(
      400,
      'MALFORMED_JSON',
      'Request body is not valid JSON.'
    );
  }

  const envelope = parsedPayload as Record<string, unknown> | null;
  const isEnvelope = envelope !== null && typeof envelope === 'object' && 'record' in envelope;
  if (isEnvelope && (envelope.event !== 'rainbyte.project_inquiry.created' || envelope.schemaVersion !== '2026-11-v1')) {
    throw new WebhookProcessingError(400, 'UNSUPPORTED_INQUIRY_EVENT', 'Unsupported inquiry event or schema version.');
  }
  const record = (isEnvelope ? envelope.record : parsedPayload) as Record<string, unknown> | null;
  const validationResult = validateRainbyteInquiryPayload(record);
  if (!validationResult.valid) {
    throw new WebhookProcessingError(400, validationResult.code, validationResult.error);
  }
  const inquiry: ValidatedRainbyteInquiry = validationResult.inquiry;
  // The inquiry identity must be inside the signed body. The second key is
  // optional in legacy flat bodies and cannot override that identity.
  if (!isExternalId(inquiryIdHeader) || !/^[a-zA-Z0-9_-]{1,128}$/.test(idempotencyKey) ||
      (record?.inquiryId ?? record?.id) !== inquiryIdHeader ||
      inquiry.inquiryId !== inquiryIdHeader ||
      ((isEnvelope || record?.idempotencyKey !== undefined) && record?.idempotencyKey !== idempotencyKey)) {
    throw new WebhookProcessingError(400, 'INVALID_INQUIRY_IDENTITY', 'Inquiry identifiers are invalid or inconsistent.');
  }

  const workspaceId = getRainbyteWorkspaceId(env);
  const db = typeof database === 'function' ? database() : database;
  const workspaceRef = db.collection('workspaces').doc(workspaceId);
  // The website's short display ID can collide across different retry keys.
  const leadDocId = isEnvelope
    ? 'lead_rb_' + crypto.createHash('sha256').update(idempotencyKey).digest('hex')
    : 'lead_rb_' + inquiry.inquiryId;
  const leadRef = workspaceRef.collection('leads').doc(leadDocId);
  const idempotencyRef = workspaceRef.collection('leads_idempotency').doc('idemp_' + idempotencyKey);
  const nowISO = new Date(nowMs).toISOString();
  const submittedAt = typeof record?.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(record.createdAt)
    && Number.isFinite(Date.parse(record.createdAt)) ? new Date(record.createdAt).toISOString() : undefined;
  const referenceProjectId = typeof record?.referenceProjectId === 'string' && isExternalId(record.referenceProjectId)
    ? record.referenceProjectId : undefined;
  const { inquiryId, source, ...inquiryDetails } = inquiry;
  const sourcePage = source !== 'rainbyte_inquiry' && isExternalId(source) ? source : undefined;
  const projectOrigin = typeof record?.projectOrigin === 'string' && isExternalId(record.projectOrigin)
    ? record.projectOrigin : undefined;
  const desiredOutcomes = typeof record?.desiredOutcomes === 'string'
    ? record.desiredOutcomes.trim().slice(0, 1000) : undefined;
  // Optional studio-news opt-in from the website form. Only an explicit true is
  // recorded. It is kept out of the fingerprint so that retries of inquiries
  // sent before the website forwarded it are still recognised as duplicates.
  const consentVersion = typeof record?.consentVersion === 'string' && /^[a-zA-Z0-9._-]{1,40}$/.test(record.consentVersion)
    ? record.consentVersion : undefined;
  const marketingConsent = record?.marketingConsentAccepted === true
    ? { granted: true as const, ...(consentVersion && { consentVersion }), recordedAt: submittedAt ?? nowISO }
    : undefined;
  const fingerprint = crypto.createHash('sha256')
    .update(JSON.stringify({ inquiryDetails, sourcePage, projectOrigin, referenceProjectId, desiredOutcomes: desiredOutcomes || undefined }))
    .digest('hex');

  const result = await db.runTransaction(async (transaction) => {
    const [workspaceSnap, leadSnap, idempSnap] = await Promise.all([
      transaction.get(workspaceRef),
      transaction.get(leadRef),
      transaction.get(idempotencyRef),
    ]);

    // The configured workspace ID is the operator's explicit authorization.
    if (!workspaceSnap.exists) {
      throw new WebhookProcessingError(503, 'WORKSPACE_NOT_CONFIGURED', 'Configured Rainbyte workspace does not exist.');
    }
    const existingKey = idempSnap.data();
    const existingLead = leadSnap.data();
    const existingFingerprint = existingKey?.fingerprint ?? existingLead?.rawPayloadMetadata?.inquiryFingerprint;
    if ((idempSnap.exists && (existingKey?.leadId !== leadDocId || (!isEnvelope && existingKey?.inquiryId !== inquiryId))) ||
        (existingFingerprint && existingFingerprint !== fingerprint)) {
      throw new WebhookProcessingError(409, 'INQUIRY_CONFLICT', 'An inquiry identifier has already been used.');
    }
    if (leadSnap.exists || idempSnap.exists) {
      return { duplicate: true, inquiryId: existingKey?.inquiryId ?? existingLead?.inquiryId ?? inquiryId };
    }

    // Create the Lead record
    const newLead: Lead = {
      id: leadDocId,
      workspaceId,
      inquiryId: inquiry.inquiryId,
      idempotencyKey,
      status: 'new',
      source: 'rainbyte_inquiry',
      contactName: inquiry.contactName,
      contactEmail: inquiry.contactEmail,
      ...(inquiry.contactPhone && { contactPhone: inquiry.contactPhone }),
      ...(inquiry.companyName && { companyName: inquiry.companyName }),
      ...(inquiry.projectTitle && { projectTitle: inquiry.projectTitle }),
      projectBrief: inquiry.projectBrief,
      selectedServices: inquiry.selectedServices,
      ...(inquiry.budgetRange && { budgetRange: inquiry.budgetRange }),
      ...(inquiry.targetTimeline && { targetTimeline: inquiry.targetTimeline }),
      ...(inquiry.portfolioReference && { portfolioReference: inquiry.portfolioReference }),
      internalNotes: '',
      isDemo: false,
      rawPayloadMetadata: {
        receivedAt: nowISO,
        ...(submittedAt && { submittedAt }),
        ...(sourcePage && { sourcePage }),
        ...(projectOrigin && { projectOrigin }),
        ...(referenceProjectId && { referenceProjectId }),
        ...(desiredOutcomes && { desiredOutcomes }),
        inquiryFingerprint: fingerprint,
        ...(marketingConsent && { marketingConsent }),
      },
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    transaction.set(leadRef, newLead);

    // Record idempotency pointer
    transaction.set(idempotencyRef, {
      idempotencyKey,
      inquiryId: inquiry.inquiryId,
      leadId: leadDocId,
      fingerprint,
      workspaceId,
      createdAt: nowISO,
    });

    // Notify studio team via in-app portal notification
    const notifId = `notif_lead_${leadDocId}`;
    const notifRef = db
      .collection('workspaces')
      .doc(workspaceId)
      .collection('portal_notifications')
      .doc(notifId);

    const notificationRecord: PortalNotification = {
      id: notifId,
      workspaceId,
      recipientScope: 'studio',
      clientId: '',
      category: 'requests',
      priority: 'important',
      actionRequired: true,
      actionType: 'lead_review',
      actionLabel: 'Review Lead',
      actionStatus: 'open',
      dedupeKey: 'lead_created_' + leadDocId,
      eventType: 'website_inquiry_received',
      title: 'New Website Inquiry',
      summary: 'A project inquiry is ready for review.',
      message: 'A new project inquiry was received from Rainbyte Studio.',
      entityType: 'workspace',
      entityId: workspaceId,
      relatedEntityId: leadDocId,
      actionUrl: `/#leads`,
      readByUids: [],
      createdBy: 'system',
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    transaction.set(notifRef, notificationRecord);
    return { duplicate: false, inquiryId };
  });

  console.info(JSON.stringify({ event: 'rainbyte_inquiry_ingested', duplicate: result.duplicate }));

  return {
    success: true,
    leadId: leadDocId,
    inquiryId: result.inquiryId,
    workspaceId,
    duplicate: result.duplicate,
    message: result.duplicate
      ? 'Inquiry already received and recorded (idempotent duplicate).'
      : 'Inquiry successfully processed and lead created.',
  };
}

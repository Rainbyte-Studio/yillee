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
  rawBody: string
): string {
  const payloadToSign = `${timestamp}.${rawBody}`;
  return crypto.createHmac('sha256', secret).update(payloadToSign, 'utf8').digest('hex');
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

/**
 * Resolves the target studio workspace for incoming Rainbyte inquiries.
 * Prioritizes explicit environment variable, then looks up by slug or name in Firestore.
 */
export async function resolveRainbyteWorkspaceId(
  db: Firestore,
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  const explicitWsId = (env.RAINBYTE_WORKSPACE_ID || '').trim();
  if (explicitWsId) {
    return explicitWsId;
  }

  try {
    // 1. Try finding workspace with slug 'rainbyte-studio' or 'rainbyte'
    const slugQuery1 = await db
      .collection('workspaces')
      .where('slug', 'in', ['rainbyte-studio', 'rainbyte'])
      .limit(1)
      .get();
    if (!slugQuery1.empty) {
      return slugQuery1.docs[0].id;
    }

    // 2. Try finding workspace with name 'Rainbyte Studio'
    const nameQuery = await db
      .collection('workspaces')
      .where('name', '==', 'Rainbyte Studio')
      .limit(1)
      .get();
    if (!nameQuery.empty) {
      return nameQuery.docs[0].id;
    }
  } catch (err) {
    throw new WebhookProcessingError(
      503,
      'WORKSPACE_LOOKUP_FAILED',
      'Unable to verify authorized Rainbyte Studio workspace in Firestore.'
    );
  }

  throw new WebhookProcessingError(
    503,
    'WORKSPACE_NOT_CONFIGURED',
    'RAINBYTE_WORKSPACE_ID is not configured and no authorized Rainbyte Studio workspace was found.'
  );
}

export interface ProcessWebhookParams {
  db: Firestore;
  headers: Record<string, string | string[] | undefined>;
  rawBody: string;
  body?: unknown;
  env?: NodeJS.ProcessEnv;
  nowMs?: number;
  clientIp?: string;
  userAgent?: string;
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
  const { db, headers, rawBody, env = process.env, nowMs = Date.now() } = params;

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

  if (!configuredApiKey) {
    throw new WebhookProcessingError(
      503,
      'SERVICE_UNCONFIGURED',
      'Yillee CRM API key (YILLEE_CRM_API_KEY) is not configured on the server.'
    );
  }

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
  if (!Number.isFinite(parsedTimestamp) || parsedTimestamp <= 0) {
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
  if (!configuredSecret) {
    throw new WebhookProcessingError(
      503,
      'SERVICE_UNCONFIGURED',
      'Yillee CRM webhook secret (YILLEE_CRM_WEBHOOK_SECRET) is not configured on the server.'
    );
  }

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
    parsedPayload = params.body ?? JSON.parse(rawBody || '{}');
  } catch {
    throw new WebhookProcessingError(
      400,
      'MALFORMED_JSON',
      'Request body is not valid JSON.'
    );
  }

  const validationResult = validateRainbyteInquiryPayload(parsedPayload, inquiryIdHeader);
  if (!validationResult.valid) {
    throw new WebhookProcessingError(
      400,
      validationResult.code,
      validationResult.error
    );
  }
  const inquiry: ValidatedRainbyteInquiry = validationResult.inquiry;

  // 6. Resolve target workspace on server (never accept from payload)
  const workspaceId = await resolveRainbyteWorkspaceId(db, env);

  // 7. Atomic Idempotency & Persistence
  // Deterministic lead ID derived from inquiryId prevents parallel race conditions
  const sanitizedInquiryId = inquiry.inquiryId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const sanitizedIdempotencyKey = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const leadDocId = `lead_rb_${sanitizedInquiryId}`;
  const idempotencyDocId = `idemp_${sanitizedIdempotencyKey}`;

  const leadRef = db.collection('workspaces').doc(workspaceId).collection('leads').doc(leadDocId);
  const idempotencyRef = db
    .collection('workspaces')
    .doc(workspaceId)
    .collection('leads_idempotency')
    .doc(idempotencyDocId);

  const nowISO = new Date(nowMs).toISOString();

  let isDuplicate = false;
  let resolvedLeadId = leadDocId;

  await db.runTransaction(async (transaction) => {
    const [leadSnap, idempSnap] = await Promise.all([
      transaction.get(leadRef),
      transaction.get(idempotencyRef),
    ]);

    if (leadSnap.exists) {
      isDuplicate = true;
      resolvedLeadId = leadSnap.id;
      return;
    }

    if (idempSnap.exists) {
      isDuplicate = true;
      const existingData = idempSnap.data();
      resolvedLeadId = existingData?.leadId || leadDocId;
      return;
    }

    // Create the Lead record
    const newLead: Lead = {
      id: leadDocId,
      workspaceId,
      inquiryId: inquiry.inquiryId,
      idempotencyKey,
      status: 'new',
      source: inquiry.source || 'rainbyte_inquiry',
      contactName: inquiry.contactName,
      contactEmail: inquiry.contactEmail,
      contactPhone: inquiry.contactPhone,
      companyName: inquiry.companyName,
      projectTitle: inquiry.projectTitle,
      projectBrief: inquiry.projectBrief,
      selectedServices: inquiry.selectedServices,
      budgetRange: inquiry.budgetRange,
      targetTimeline: inquiry.targetTimeline,
      portfolioReference: inquiry.portfolioReference,
      internalNotes: '',
      isDemo: false,
      rawPayloadMetadata: {
        receivedAt: nowISO,
        userAgent: params.userAgent?.slice(0, 200),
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
      dedupeKey: `lead_created_${inquiry.inquiryId}`,
      eventType: 'support_request_created',
      title: `New Inquiry: ${inquiry.companyName || inquiry.contactName}`,
      summary: `Inquiry received for ${inquiry.selectedServices.join(', ') || 'digital services'}.`,
      message: inquiry.projectBrief.slice(0, 280),
      entityType: 'workspace',
      entityId: workspaceId,
      actionUrl: `/#leads`,
      readByUids: [],
      createdBy: 'system',
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    transaction.set(notifRef, notificationRecord);
  });

  // Safe logging without PII
  console.log(
    `[Rainbyte Inquiry Webhook] Processed inquiry: inquiryId=${inquiry.inquiryId}, workspace=${workspaceId}, duplicate=${isDuplicate}`
  );

  return {
    success: true,
    leadId: resolvedLeadId,
    inquiryId: inquiry.inquiryId,
    workspaceId,
    duplicate: isDuplicate,
    message: isDuplicate
      ? 'Inquiry already received and recorded (idempotent duplicate).'
      : 'Inquiry successfully processed and lead created.',
  };
}

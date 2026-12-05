import { describe, expect, it, beforeEach } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { createRainbyteWebhookRouter } from '../../server';
import {
  computeRainbyteWebhookSignature,
  processRainbyteInquiryWebhook,
  WebhookProcessingError,
  timingSafeStringEqual,
} from '../server/rainbyteInquiryWebhookService';
import {
  validateRainbyteInquiryPayload,
  prepareLeadClientConversion,
} from '../domain/businessLogic';
import type { Lead, Client } from '../types/domain';

// Mock in-memory Firestore implementation for hermetic unit testing
class MockDocRef {
  constructor(
    public readonly path: string,
    public readonly id: string,
    private readonly store: Map<string, any>
  ) {}

  collection(subcollectionName: string): MockCollectionRef {
    return new MockCollectionRef(`${this.path}/${subcollectionName}`, this.store);
  }

  async get() {
    const data = this.store.get(this.path);
    return {
      exists: data !== undefined,
      id: this.id,
      data: () => (data ? JSON.parse(JSON.stringify(data)) : undefined),
    };
  }

  async set(data: any) {
    this.store.set(this.path, JSON.parse(JSON.stringify(data)));
  }

  async update(patch: any) {
    const existing = this.store.get(this.path) || {};
    this.store.set(this.path, { ...existing, ...JSON.parse(JSON.stringify(patch)) });
  }

  async delete() {
    this.store.delete(this.path);
  }
}

class MockCollectionRef {
  constructor(
    public readonly path: string,
    private readonly store: Map<string, any>
  ) {}

  doc(id?: string): MockDocRef {
    const resolvedId = id || `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return new MockDocRef(`${this.path}/${resolvedId}`, resolvedId, this.store);
  }

  where(field: string, op: string, val: any) {
    return {
      limit: (count: number) => ({
        get: async () => {
          const results: any[] = [];
          for (const [docPath, docData] of this.store.entries()) {
            if (docPath.startsWith(this.path + '/') && docPath.split('/').length === this.path.split('/').length + 1) {
              if (op === '==' && docData[field] === val) {
                const id = docPath.split('/').pop()!;
                results.push({ id, data: () => docData });
              } else if (op === 'in' && Array.isArray(val) && val.includes(docData[field])) {
                const id = docPath.split('/').pop()!;
                results.push({ id, data: () => docData });
              }
            }
            if (results.length >= count) break;
          }
          return {
            empty: results.length === 0,
            docs: results,
          };
        },
      }),
    };
  }

  limit(count: number) {
    return {
      get: async () => {
        const results: any[] = [];
        for (const [docPath, docData] of this.store.entries()) {
          if (docPath.startsWith(this.path + '/') && docPath.split('/').length === this.path.split('/').length + 1) {
            const id = docPath.split('/').pop()!;
            results.push({ id, data: () => docData });
          }
          if (results.length >= count) break;
        }
        return {
          empty: results.length === 0,
          docs: results,
        };
      },
    };
  }
}

class MockFirestore {
  readonly store = new Map<string, any>();

  collection(path: string): MockCollectionRef {
    return new MockCollectionRef(path, this.store);
  }

  doc(path: string): MockDocRef {
    const parts = path.split('/');
    const id = parts[parts.length - 1];
    return new MockDocRef(path, id, this.store);
  }

  async runTransaction<T>(updateFunction: (transaction: any) => Promise<T>): Promise<T> {
    const tx = {
      get: async (ref: MockDocRef) => ref.get(),
      set: (ref: MockDocRef, data: any) => ref.set(data),
      update: (ref: MockDocRef, patch: any) => ref.update(patch),
      delete: (ref: MockDocRef) => ref.delete(),
    };
    return await updateFunction(tx);
  }
}

describe('Rainbyte Studio -> Yillee CRM Inquiry Webhook Integration Suite', () => {
  const TEST_API_KEY = 'test_yillee_crm_api_key_secure_value_123';
  const TEST_SECRET = 'test_yillee_crm_webhook_secret_value_xyz';
  const TEST_WORKSPACE_ID = 'ws_rainbyte_studio_test';

  const testEnv: NodeJS.ProcessEnv = {
    YILLEE_CRM_API_KEY: TEST_API_KEY,
    YILLEE_CRM_WEBHOOK_SECRET: TEST_SECRET,
    RAINBYTE_WORKSPACE_ID: TEST_WORKSPACE_ID,
  };

  let mockDb: MockFirestore;

  beforeEach(() => {
    mockDb = new MockFirestore();
    // Seed workspace
    mockDb.store.set(`workspaces/${TEST_WORKSPACE_ID}`, {
      id: TEST_WORKSPACE_ID,
      name: 'Rainbyte Studio',
      slug: 'rainbyte-studio',
      ownerId: 'usr_owner_1',
    });
  });

  const validPayload = {
    inquiryId: 'inq_2026_03_14_001',
    name: 'Elena Rostova',
    email: 'elena@nordicdesign.example',
    phone: '+44 20 7946 0991',
    company: 'Nordic Architecture Studio',
    projectTitle: 'Brand Identity & Web Experience',
    projectBrief: 'We are redesigning our portfolio and architecture catalogue for 2026. Need high-performance Next.js engineering and editorial design.',
    selectedServices: ['Web Design', 'Full-Stack Development', 'Cloud Hosting'],
    budgetRange: '£15,000 - £25,000',
    targetTimeline: 'Q3 2026',
    portfolioReference: 'https://nordicdesign.example',
  };

  it('1. Successfully processes valid inquiry webhook and creates Lead with status "new"', async () => {
    const rawBody = JSON.stringify(validPayload);
    const nowMs = Date.now();
    const timestampStr = String(nowMs);
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    const headers = {
      authorization: `Bearer ${TEST_API_KEY}`,
      'x-rainbyte-signature': signature,
      'x-rainbyte-timestamp': timestampStr,
      'x-idempotency-key': 'idemp_key_uuid_001',
      'x-rainbyte-inquiry-id': validPayload.inquiryId,
    };

    const result = await processRainbyteInquiryWebhook({
      db: mockDb as any,
      headers,
      rawBody,

      env: testEnv,
      nowMs,

    });

    expect(result.success).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.workspaceId).toBe(TEST_WORKSPACE_ID);
    expect(result.inquiryId).toBe(validPayload.inquiryId);

    // Verify lead stored in Firestore at /workspaces/{wsId}/leads/{leadId}
    const leadPath = `workspaces/${TEST_WORKSPACE_ID}/leads/${result.leadId}`;
    const storedLead = mockDb.store.get(leadPath) as Lead;
    expect(storedLead).toBeDefined();
    expect(storedLead.status).toBe('new');
    expect(storedLead.source).toBe('rainbyte_inquiry');
    expect(storedLead.contactName).toBe('Elena Rostova');
    expect(storedLead.contactEmail).toBe('elena@nordicdesign.example');
    expect(storedLead.companyName).toBe('Nordic Architecture Studio');
    expect(storedLead.projectBrief).toContain('architecture catalogue');
    expect(storedLead.selectedServices).toEqual(['Web Design', 'Full-Stack Development', 'Cloud Hosting']);
    expect(storedLead.budgetRange).toBe('£15,000 - £25,000');
    expect(storedLead.targetTimeline).toBe('Q3 2026');
    expect(storedLead.portfolioReference).toBe('https://nordicdesign.example');

    // Verify studio notification was generated
    const notifPath = `workspaces/${TEST_WORKSPACE_ID}/portal_notifications/notif_lead_${result.leadId}`;
    const notif = mockDb.store.get(notifPath);
    expect(notif).toBeDefined();
    expect(notif.recipientScope).toBe('studio');
    expect(notif.priority).toBe('important');
    expect(notif.actionRequired).toBe(true);
    expect(notif.actionType).toBe('lead_review');
    expect(notif.actionUrl).toBe('/#leads');
  });

  it('2. Rejects request with missing or invalid Bearer API key (401 Unauthorized)', async () => {
    const rawBody = JSON.stringify(validPayload);
    const timestampStr = String(Date.now());
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    // Missing auth header
    await expect(
      processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': timestampStr,
          'x-idempotency-key': 'idemp_key_002',
          'x-rainbyte-inquiry-id': 'inq_002',
        },
        rawBody,
        env: testEnv,
      })
    ).rejects.toThrow(WebhookProcessingError);

    // Invalid auth key
    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: 'Bearer wrong_malicious_key',
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': timestampStr,
          'x-idempotency-key': 'idemp_key_002',
          'x-rainbyte-inquiry-id': 'inq_002',
        },
        rawBody,
        env: testEnv,
      });
      expect.unreachable('Should have thrown 401 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe('UNAUTHORIZED');
    }
  });

  it('3. Rejects invalid HMAC-SHA256 signature (401 Unauthorized)', async () => {
    const rawBody = JSON.stringify(validPayload);
    const timestampStr = String(Date.now());
    const badSignature = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': badSignature,
          'x-rainbyte-timestamp': timestampStr,
          'x-idempotency-key': 'idemp_key_003',
          'x-rainbyte-inquiry-id': 'inq_003',
        },
        rawBody,
        env: testEnv,
      });
      expect.unreachable('Should have thrown 401 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(401);
      expect(err.code).toBe('INVALID_SIGNATURE');
    }
  });

  it('4. Rejects expired timestamp older than 5 minutes (400 Bad Request)', async () => {
    const rawBody = JSON.stringify(validPayload);
    const now = Date.now();
    const expiredTimestamp = String(now - 6 * 60 * 1000); // 6 minutes ago
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, expiredTimestamp, rawBody);

    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': expiredTimestamp,
          'x-idempotency-key': 'idemp_key_004',
          'x-rainbyte-inquiry-id': 'inq_004',
        },
        rawBody,
        env: testEnv,
        nowMs: now,
      });
      expect.unreachable('Should have thrown 400 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('TIMESTAMP_OUT_OF_TOLERANCE');
    }
  });

  it('5. Rejects future timestamp beyond 5-minute tolerance (400 Bad Request)', async () => {
    const rawBody = JSON.stringify(validPayload);
    const now = Date.now();
    const futureTimestamp = String(now + 6 * 60 * 1000); // 6 minutes in the future
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, futureTimestamp, rawBody);

    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': futureTimestamp,
          'x-idempotency-key': 'idemp_key_005',
          'x-rainbyte-inquiry-id': 'inq_005',
        },
        rawBody,
        env: testEnv,
        nowMs: now,
      });
      expect.unreachable('Should have thrown 400 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('TIMESTAMP_OUT_OF_TOLERANCE');
    }
  });

  it('6. Enforces atomic idempotency on replay with identical idempotency key or inquiry ID', async () => {
    const rawBody = JSON.stringify(validPayload);
    const nowMs = Date.now();
    const timestampStr = String(nowMs);
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    const headers = {
      authorization: `Bearer ${TEST_API_KEY}`,
      'x-rainbyte-signature': signature,
      'x-rainbyte-timestamp': timestampStr,
      'x-idempotency-key': 'idemp_key_unique_100',
      'x-rainbyte-inquiry-id': validPayload.inquiryId,
    };

    // First attempt -> creates lead
    const firstResult = await processRainbyteInquiryWebhook({
      db: mockDb as any,
      headers,
      rawBody,

      env: testEnv,
      nowMs,
    });
    expect(firstResult.success).toBe(true);
    expect(firstResult.duplicate).toBe(false);

    // Second attempt with exact same payload and idempotency key (webhook retry)
    const secondResult = await processRainbyteInquiryWebhook({
      db: mockDb as any,
      headers,
      rawBody,

      env: testEnv,
      nowMs: nowMs + 1000,
    });
    expect(secondResult.success).toBe(true);
    expect(secondResult.duplicate).toBe(true);
    expect(secondResult.leadId).toBe(firstResult.leadId);

    // Verify only ONE lead exists in the database
    let leadCount = 0;
    for (const key of mockDb.store.keys()) {
      if (key.startsWith(`workspaces/${TEST_WORKSPACE_ID}/leads/lead_rb_`)) {
        leadCount++;
      }
    }
    expect(leadCount).toBe(1);
  });

  it('7. Rejects request missing required headers (400 Bad Request)', async () => {
    const rawBody = JSON.stringify(validPayload);
    const timestampStr = String(Date.now());
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    // Missing X-Idempotency-Key
    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': timestampStr,
          'x-rainbyte-inquiry-id': 'inq_missing_key',
        },
        rawBody,
        env: testEnv,
      });
      expect.unreachable('Should have thrown 400 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('MISSING_REQUIRED_HEADERS');
    }
  });

  it('8. Rejects malformed payload or missing required inquiry fields (400 Bad Request)', async () => {
    const invalidPayload = {
      // missing contact name
      email: 'not-an-email',
      projectBrief: 'hi', // too short (< 5 chars)
    };
    const rawBody = JSON.stringify(invalidPayload);
    const timestampStr = String(Date.now());
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    try {
      await processRainbyteInquiryWebhook({
        db: mockDb as any,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': signature,
          'x-rainbyte-timestamp': timestampStr,
          'x-idempotency-key': 'idemp_key_008',
          'x-rainbyte-inquiry-id': 'inq_008',
        },
        rawBody,

        env: testEnv,
      });
      expect.unreachable('Should have thrown 400 error');
    } catch (err: any) {
      expect(err).toBeInstanceOf(WebhookProcessingError);
      expect(err.statusCode).toBe(400);
      expect(err.code).toBe('INVALID_CONTACT_NAME');
    }
  });

  it('9. Workspace isolation: binds exclusively to server-resolved workspace, ignoring client workspace tampering', async () => {
    const spoofedPayload = {
      ...validPayload,
      inquiryId: 'inq_spoofed_009',
      workspaceId: 'malicious_injected_workspace_999', // Attack attempt
    };
    const rawBody = JSON.stringify(spoofedPayload);
    const timestampStr = String(Date.now());
    const signature = computeRainbyteWebhookSignature(TEST_SECRET, timestampStr, rawBody);

    const result = await processRainbyteInquiryWebhook({
      db: mockDb as any,
      headers: {
        authorization: `Bearer ${TEST_API_KEY}`,
        'x-rainbyte-signature': signature,
        'x-rainbyte-timestamp': timestampStr,
        'x-idempotency-key': 'idemp_key_009',
        'x-rainbyte-inquiry-id': spoofedPayload.inquiryId,
      },
      rawBody,

      env: testEnv,
    });

    // Bound to authorized Rainbyte workspace, NOT spoofed workspace
    expect(result.workspaceId).toBe(TEST_WORKSPACE_ID);
    expect(mockDb.store.get(`workspaces/malicious_injected_workspace_999/leads/${result.leadId}`)).toBeUndefined();
    expect(mockDb.store.get(`workspaces/${TEST_WORKSPACE_ID}/leads/${result.leadId}`)).toBeDefined();
  });

  it('10. Controlled conversion to Client: creates client record, sets lead to "converted", creates no automated charges', async () => {
    const lead: Lead = {
      id: 'lead_rb_test_conv',
      workspaceId: TEST_WORKSPACE_ID,
      inquiryId: 'inq_conv_001',
      status: 'qualified',
      source: 'rainbyte_inquiry',
      contactName: 'Marcus Vance',
      contactEmail: 'marcus@vancecreative.com',
      contactPhone: '+1 415 555 2671',
      companyName: 'Vance Creative Group',
      projectBrief: 'High-end branding and interactive digital portal for luxury design firm.',
      selectedServices: ['Web Development', 'Design System'],
      budgetRange: '$20,000 - $35,000',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Mode A: Create new client from lead
    const conversionResult = prepareLeadClientConversion({
      lead,
      mode: 'create_new',
      actorUid: 'usr_studio_owner',
      actorName: 'Studio Owner',
      newClientData: {
        name: lead.companyName!,
        contactName: lead.contactName,
        email: lead.contactEmail,
        phone: lead.contactPhone,
      },
    });

    expect(conversionResult.valid).toBe(true);
    expect(conversionResult.leadUpdatePatch.status).toBe('converted');
    expect(conversionResult.leadUpdatePatch.convertedClientId).toBe(conversionResult.targetClientId);
    expect(conversionResult.leadUpdatePatch.convertedClientName).toBe('Vance Creative Group');
    expect(conversionResult.newClientDraft).toBeDefined();
    expect(conversionResult.newClientDraft?.name).toBe('Vance Creative Group');
    expect(conversionResult.newClientDraft?.email).toBe('marcus@vancecreative.com');
    expect(conversionResult.newClientDraft?.status).toBe('active');

    // Does NOT create quotes, charges, or invoices
    expect((conversionResult as any).createdCharge).toBeUndefined();
    expect((conversionResult as any).createdQuote).toBeUndefined();
  });

  it('11. Constant-time string equality guards against timing variations and length mismatches', () => {
    expect(timingSafeStringEqual('secret_token_123', 'secret_token_123')).toBe(true);
    expect(timingSafeStringEqual('secret_token_123', 'secret_token_124')).toBe(false);
    expect(timingSafeStringEqual('secret_token_123', 'secret_token')).toBe(false);
    expect(timingSafeStringEqual('', '')).toBe(true);
    expect(timingSafeStringEqual(undefined as any, 'token')).toBe(false);
  });
  it('returns a retryable response for an unavailable store and succeeds with the same signed inquiry on retry', async () => {
    const transact = mockDb.runTransaction.bind(mockDb);
    let failAttempt = true;
    mockDb.runTransaction = async (fn) => {
      if (failAttempt) throw new Error('Synthetic unavailable storage');
      return transact(fn);
    };
    const app = express();
    app.use('/api', createRainbyteWebhookRouter(mockDb as any, testEnv));
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const url = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api/webhooks/rainbyte-inquiries';
    const body = JSON.stringify(validPayload);
    const timestamp = String(Date.now());
    const send = () => fetch(url, {
      method: 'POST',
      body,
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + TEST_API_KEY,
        'X-Rainbyte-Inquiry-Id': validPayload.inquiryId,
        'X-Idempotency-Key': 'retry-test-key',
        'X-Rainbyte-Timestamp': timestamp,
        'X-Rainbyte-Signature': computeRainbyteWebhookSignature(TEST_SECRET, timestamp, body),
      },
    });
    try {
      const failure = await send();
      expect(failure.status).toBe(503);
      expect(await failure.json()).toEqual({ code: 'STORAGE_UNAVAILABLE' });
      expect(mockDb.store.size).toBe(1);
      failAttempt = false;
      const success = await send();
      expect(success.status).toBe(200);
      expect(await success.json()).toMatchObject({ success: true, duplicate: false });
    } finally {
      await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    }
  });

  it('records an explicit studio-news opt-in without changing duplicate detection', async () => {
    const send = async (body: Record<string, unknown>, key: string) => {
      const rawBody = JSON.stringify(body);
      const nowMs = Date.now();
      const timestamp = String(nowMs);
      return processRainbyteInquiryWebhook({
        db: mockDb as any,
        rawBody,
        env: testEnv,
        nowMs,
        headers: {
          authorization: `Bearer ${TEST_API_KEY}`,
          'x-rainbyte-signature': computeRainbyteWebhookSignature(TEST_SECRET, timestamp, rawBody),
          'x-rainbyte-timestamp': timestamp,
          'x-idempotency-key': key,
          'x-rainbyte-inquiry-id': String(body.inquiryId),
        },
      });
    };
    const optedIn = await send({ ...validPayload, inquiryId: 'inq_optin', marketingConsentAccepted: true,
      consentVersion: '2026-11', createdAt: '2026-12-05T08:00:00.000Z' }, 'optin-key');
    const optedInLead = mockDb.store.get(`workspaces/${TEST_WORKSPACE_ID}/leads/${optedIn.leadId}`) as Lead;
    expect(optedInLead.rawPayloadMetadata?.marketingConsent).toEqual({
      granted: true, consentVersion: '2026-11', recordedAt: '2026-12-05T08:00:00.000Z',
    });

    const notGiven = await send({ ...validPayload, inquiryId: 'inq_no_optin', marketingConsentAccepted: false }, 'no-optin-key');
    const notGivenLead = mockDb.store.get(`workspaces/${TEST_WORKSPACE_ID}/leads/${notGiven.leadId}`) as Lead;
    expect(notGivenLead.rawPayloadMetadata?.marketingConsent).toBeUndefined();

    // A retry carrying the field for an inquiry first stored without it is still a duplicate.
    const legacy = await send({ ...validPayload, inquiryId: 'inq_legacy' }, 'legacy-key');
    const retried = await send({ ...validPayload, inquiryId: 'inq_legacy', marketingConsentAccepted: true }, 'legacy-key');
    expect(retried).toMatchObject({ success: true, duplicate: true, leadId: legacy.leadId });
  });

});

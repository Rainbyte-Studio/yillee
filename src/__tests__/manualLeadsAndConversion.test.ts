import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { describe, expect, it } from 'vitest';
import { createInvitationApiRouter } from '../../server';
import {
  findPotentialDuplicateClientsForLead,
  formatLeadSourceBadge,
  prepareLeadClientConversion,
  validateManualLeadInput,
} from '../domain/businessLogic';
import type { Client, Lead } from '../types/domain';

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    id: 'client_1',
    workspaceId: 'ws_rainbyte',
    name: 'Kallisto Architecture',
    contactName: 'Nikos Georgiou',
    email: 'nikos@kallisto.gr',
    phone: '+30 694 111 2233',
    billingAddress: 'Athens, Greece',
    taxId: 'EL123456789',
    notes: '',
    status: 'active',
    isDemo: false,
    createdBy: 'uid_owner_1',
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-01-10T10:00:00.000Z',
    ...overrides,
  };
}

function makeManualLead(overrides: Partial<Lead> = {}): Lead {
  return {
    id: 'lead_man_001',
    workspaceId: 'ws_rainbyte',
    inquiryId: 'MAN-20261111-A1B2',
    status: 'new',
    source: 'manual',
    leadChannel: 'referral',
    contactName: 'Nikos Georgiou',
    contactEmail: 'nikos@kallisto.gr',
    contactPhone: '+30 694 111 2233',
    companyName: 'Kallisto Architecture',
    projectTitle: 'Portfolio Website Redesign',
    projectBrief: 'Looking for a minimalist architecture showcase website.',
    selectedServices: ['Website Redesign', 'Hosting & Care Plan'],
    budgetRange: '€5,000 – €10,000',
    targetTimeline: '2–3 Months',
    internalNotes: 'Warm referral from existing client.',
    createdByUid: 'uid_owner_1',
    createdByName: 'Nick',
    updatedByUid: 'uid_owner_1',
    updatedByName: 'Nick',
    isDemo: false,
    createdAt: '2026-11-11T10:00:00.000Z',
    updatedAt: '2026-11-11T10:00:00.000Z',
    ...overrides,
  };
}

describe('Manual Lead Creation, Validation, Duplicate Detection & Controlled Conversion', () => {
  describe('1. Required & Optional Field Validation (validateManualLeadInput)', () => {
    it('accepts manual lead with contact name and email only (phone omitted)', () => {
      const res = validateManualLeadInput({
        contactName: '  Elena Papadopoulou  ',
        contactEmail: '  ELENA@Example.com ',
        leadChannel: 'email',
      });
      expect(res.valid).toBe(true);
      expect(res.normalized?.contactName).toBe('Elena Papadopoulou');
      expect(res.normalized?.contactEmail).toBe('elena@example.com');
      expect(res.normalized?.contactPhone).toBe('');
      expect(res.normalized?.projectBrief).toBe('');
      expect(res.normalized?.leadChannel).toBe('email');
    });

    it('accepts manual lead with contact name and phone only (email omitted)', () => {
      const res = validateManualLeadInput({
        contactName: 'Dimitris Kostas',
        contactPhone: '+30 210 555 0199',
        leadChannel: 'phone',
        selectedServices: ['E-Commerce Store', 'e-commerce store', 'SEO & Performance'],
      });
      expect(res.valid).toBe(true);
      expect(res.normalized?.contactEmail).toBe('');
      expect(res.normalized?.contactPhone).toBe('+30 210 555 0199');
      // Deduplicates case-insensitively
      expect(res.normalized?.selectedServices).toEqual(['E-Commerce Store', 'SEO & Performance']);
    });

    it('rejects manual lead missing contact name', () => {
      const res = validateManualLeadInput({
        contactName: '   ',
        contactEmail: 'valid@example.com',
      });
      expect(res.valid).toBe(false);
      expect(res.errors).toContain('Contact name is required.');
    });

    it('rejects manual lead when neither email nor phone is provided', () => {
      const res = validateManualLeadInput({
        contactName: 'Maria Ioannou',
        contactEmail: '',
        contactPhone: '   ',
      });
      expect(res.valid).toBe(false);
      expect(res.errors).toContain('At least an email address or a phone number is required.');
    });

    it('rejects malformed email or invalid leadChannel values', () => {
      const badEmail = validateManualLeadInput({
        contactName: 'Test Contact',
        contactEmail: 'not-an-email',
      });
      expect(badEmail.valid).toBe(false);
      expect(badEmail.errors).toContain('Please enter a valid email address.');

      const badChannel = validateManualLeadInput({
        contactName: 'Test Contact',
        contactEmail: 'ok@example.com',
        leadChannel: 'carrier_pigeon' as any,
      });
      expect(badChannel.valid).toBe(false);
    });
  });

  describe('2. Source Attribution Separation (Manual vs Rainbyte Webhook)', () => {
    it('distinguishes manual leads with channel metadata from Rainbyte Studio webhook leads', () => {
      const manualBadge = formatLeadSourceBadge({
        source: 'manual',
        leadChannel: 'referral',
      });
      expect(manualBadge.isManual).toBe(true);
      expect(manualBadge.isWebhook).toBe(false);
      expect(manualBadge.fullLabel).toBe('Manual · Referral');

      const webhookBadge = formatLeadSourceBadge({
        source: 'rainbyte_inquiry',
      });
      expect(webhookBadge.isManual).toBe(false);
      expect(webhookBadge.isWebhook).toBe(true);
      expect(webhookBadge.fullLabel).toBe('Rainbyte Studio Webhook');
    });
  });

  describe('3. Automatic Duplicate Client Detection (findPotentialDuplicateClientsForLead)', () => {
    const roster: Client[] = [
      makeClient({
        id: 'client_kallisto',
        name: 'Kallisto Architecture',
        contactName: 'Nikos Georgiou',
        email: 'nikos@kallisto.gr',
        phone: '+30 694 111 2233',
      }),
      makeClient({
        id: 'client_aegean',
        name: 'Aegean Villas',
        contactName: 'Sofia Marinou',
        email: 'sofia@aegeanvillas.com',
        phone: '6978889900',
      }),
    ];

    it('detects high-confidence duplicate by case-insensitive email match', () => {
      const lead = makeManualLead({
        contactName: 'N. Georgiou',
        companyName: '',
        contactEmail: 'NIKOS@KALLISTO.GR',
        contactPhone: '',
      });
      const matches = findPotentialDuplicateClientsForLead(lead, roster);
      expect(matches).toHaveLength(1);
      expect(matches[0].client.id).toBe('client_kallisto');
      expect(matches[0].confidence).toBe('high');
      expect(matches[0].matchedOn).toContain('email');
    });

    it('detects high-confidence duplicate by normalized phone digits including country prefix differences', () => {
      const lead = makeManualLead({
        contactName: 'Unknown Caller',
        companyName: '',
        contactEmail: '',
        contactPhone: '+30 (697) 888-9900',
      });
      const matches = findPotentialDuplicateClientsForLead(lead, roster);
      expect(matches).toHaveLength(1);
      expect(matches[0].client.id).toBe('client_aegean');
      expect(matches[0].confidence).toBe('high');
      expect(matches[0].matchedOn).toContain('phone');
    });

    it('detects medium-confidence duplicate by company or contact name when email/phone differ', () => {
      const lead = makeManualLead({
        contactName: 'New Contact',
        companyName: 'aegean villas',
        contactEmail: 'info@aegeanvillas.com',
        contactPhone: '',
      });
      const matches = findPotentialDuplicateClientsForLead(lead, roster);
      expect(matches).toHaveLength(1);
      expect(matches[0].client.id).toBe('client_aegean');
      expect(matches[0].confidence).toBe('medium');
      expect(matches[0].matchedOn).toContain('company_or_contact');
    });

    it('returns empty array when no existing client matches', () => {
      const lead = makeManualLead({
        contactName: 'Brand New Prospect',
        companyName: 'Olympus Robotics',
        contactEmail: 'hello@olympusrobotics.io',
        contactPhone: '+30 210 999 0000',
      });
      expect(findPotentialDuplicateClientsForLead(lead, roster)).toEqual([]);
    });
  });

  describe('4. Controlled Lead Conversion (prepareLeadClientConversion)', () => {
    it('links a lead to an existing client without creating Projects, Quotes, Services, or Charges', () => {
      const lead = makeManualLead();
      const plan = prepareLeadClientConversion({
        lead,
        mode: 'link_existing',
        existingClientId: 'client_kallisto',
        existingClientName: 'Kallisto Architecture',
        actorUid: 'uid_owner_1',
        actorName: 'Nick',
        nowISO: '2026-11-11T12:00:00.000Z',
      });

      expect(plan.valid).toBe(true);
      expect(plan.newClientDraft).toBeUndefined();
      expect(plan.targetClientId).toBe('client_kallisto');
      expect(plan.leadUpdatePatch).toEqual({
        status: 'converted',
        convertedClientId: 'client_kallisto',
        convertedClientName: 'Kallisto Architecture',
        convertedAt: '2026-11-11T12:00:00.000Z',
        convertedByUid: 'uid_owner_1',
        convertedByName: 'Nick',
        updatedByUid: 'uid_owner_1',
        updatedByName: 'Nick',
        updatedAt: '2026-11-11T12:00:00.000Z',
      });
    });

    it('converts a phone-only manual lead into a new Client record and records manual origin in client notes', () => {
      const phoneOnlyLead = makeManualLead({
        contactName: 'Kostas Nikolaou',
        companyName: 'Nikolaou Marine',
        contactEmail: '',
        contactPhone: '+30 693 444 5566',
        leadChannel: 'phone',
      });

      const plan = prepareLeadClientConversion({
        lead: phoneOnlyLead,
        mode: 'create_new',
        newClientData: {
          name: 'Nikolaou Marine',
          contactName: 'Kostas Nikolaou',
          email: '',
          phone: '+30 693 444 5566',
        },
        actorUid: 'uid_owner_1',
        actorName: 'Nick',
        nowISO: '2026-11-11T12:30:00.000Z',
      });

      expect(plan.valid).toBe(true);
      expect(plan.newClientDraft?.name).toBe('Nikolaou Marine');
      expect(plan.newClientDraft?.email).toBe('');
      expect(plan.newClientDraft?.phone).toBe('+30 693 444 5566');
      expect(plan.newClientDraft?.notes).toContain('Converted from Manual Lead (MAN-20261111-A1B2 · Phone).');
      expect(plan.leadUpdatePatch.status).toBe('converted');
      expect(plan.leadUpdatePatch.convertedClientId).toBe(plan.targetClientId);
    });

    it('blocks re-converting an already converted lead', () => {
      const convertedLead = makeManualLead({
        status: 'converted',
        convertedClientId: 'client_existing',
        convertedClientName: 'Existing Co',
        convertedAt: '2026-11-10T09:00:00.000Z',
      });

      const plan = prepareLeadClientConversion({
        lead: convertedLead,
        mode: 'create_new',
        newClientData: {
          name: 'Duplicate Co',
          contactName: 'Nikos',
          email: 'nikos@kallisto.gr',
        },
        actorUid: 'uid_owner_1',
        actorName: 'Nick',
      });

      expect(plan.valid).toBe(false);
      expect(plan.error).toContain('already converted');
    });
  });

  describe('5. Express Endpoint Auth & Authorization Guards (POST /api/workspaces/leads/create)', () => {
    it('rejects unauthenticated requests (401) and unverified email callers (403) before touching Firestore', async () => {
      const fakeDb = {} as any;
      const app = express();
      app.use(
        '/api',
        createInvitationApiRouter(fakeDb, undefined, async (token) => {
          if (token === 'unverified-token') {
            return {
              uid: 'uid_unverified',
              email: 'unverified@example.com',
              email_verified: false,
            };
          }
          throw new Error('Invalid token');
        })
      );

      const server = http.createServer(app);
      await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
      const port = (server.address() as AddressInfo).port;

      try {
        // 1. Missing Authorization header -> 401
        const unauthRes = await fetch(`http://127.0.0.1:${port}/api/workspaces/leads/create`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            workspaceId: 'ws_rainbyte',
            lead: { contactName: 'Hacker', contactEmail: 'hacker@example.com' },
          }),
        });
        expect(unauthRes.status).toBe(401);

        // 2. Unverified email caller -> 403
        const unverifiedRes = await fetch(`http://127.0.0.1:${port}/api/workspaces/leads/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer unverified-token',
          },
          body: JSON.stringify({
            workspaceId: 'ws_rainbyte',
            lead: { contactName: 'Unverified User', contactEmail: 'unverified@example.com' },
          }),
        });
        expect(unverifiedRes.status).toBe(403);
        const body = await unverifiedRes.json();
        expect(body.code).toBe('EMAIL_NOT_VERIFIED');
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    });
  });
});

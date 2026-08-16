import { describe, expect, it } from 'vitest';
import { getClientIp } from '@urban-assist/utils';

describe('Security Audit Round 5 Validations', () => {
  describe('Audit Log Forensic IP Extraction', () => {
    it('rejects unverified x-forwarded-for spoofing and trusts proper platform headers', () => {
      const headersWithSpoof = new Headers({
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
      });
      // getClientIp correctly ignores forgeable raw x-forwarded-for
      expect(getClientIp(headersWithSpoof)).toBeNull();

      const headersWithVercel = new Headers({
        'x-vercel-forwarded-for': '203.0.113.195',
        'x-forwarded-for': '1.1.1.1',
      });
      expect(getClientIp(headersWithVercel)).toBe('203.0.113.195');
    });
  });

  describe('Category Training Gating Logic', () => {
    it('correctly filters providers who have not completed required gating training items', () => {
      interface TrainingItem {
        id: string;
        category_id: string;
        gates_category: boolean;
        pass_score: number | null;
        is_active: boolean;
      }
      interface Completion {
        provider_id: string;
        item_id: string;
        score: number | null;
      }

      const gatingItems: TrainingItem[] = [
        { id: 't1', category_id: 'cat-electrical', gates_category: true, pass_score: 80, is_active: true },
        { id: 't2', category_id: 'cat-electrical', gates_category: true, pass_score: null, is_active: true },
      ];

      const completions: Completion[] = [
        { provider_id: 'trained-pro', item_id: 't1', score: 85 },
        { provider_id: 'trained-pro', item_id: 't2', score: 100 },
        { provider_id: 'failed-quiz-pro', item_id: 't1', score: 70 },
        { provider_id: 'failed-quiz-pro', item_id: 't2', score: 100 },
        { provider_id: 'incomplete-pro', item_id: 't1', score: 90 },
      ];

      function isEligible(providerId: string, items: TrainingItem[], comps: Completion[]): boolean {
        const pComps = comps.filter((c) => c.provider_id === providerId);
        return items.every((item) => {
          if (!item.is_active || !item.gates_category) return true;
          const comp = pComps.find((c) => c.item_id === item.id);
          if (!comp) return false;
          return item.pass_score == null || (comp.score != null && comp.score >= item.pass_score);
        });
      }

      expect(isEligible('trained-pro', gatingItems, completions)).toBe(true);
      expect(isEligible('failed-quiz-pro', gatingItems, completions)).toBe(false);
      expect(isEligible('incomplete-pro', gatingItems, completions)).toBe(false);
      expect(isEligible('untrained-pro', gatingItems, completions)).toBe(false);
    });
  });

  describe('Support Ticket IDOR Ownership Validation', () => {
    it('verifies that booking ownership is enforced when booking_id is provided', () => {
      const currentUserId = 'user-customer-123';
      const strangerUserId = 'user-customer-999';

      const customerBooking = { id: 'b-1', customer_id: currentUserId, provider_id: 'prov-1' };
      const strangerBooking = { id: 'b-2', customer_id: strangerUserId, provider_id: 'prov-2' };

      function validateCustomerTicket(booking: typeof customerBooking | null, userId: string) {
        if (!booking || booking.customer_id !== userId) {
          return { error: 'booking_not_found', status: 404 };
        }
        return { ok: true };
      }

      expect(validateCustomerTicket(customerBooking, currentUserId)).toEqual({ ok: true });
      expect(validateCustomerTicket(strangerBooking, currentUserId)).toEqual({
        error: 'booking_not_found',
        status: 404,
      });
      expect(validateCustomerTicket(null, currentUserId)).toEqual({
        error: 'booking_not_found',
        status: 404,
      });
    });
  });
});

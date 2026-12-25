// Stand-in for the Stripe library. No money exists here. Ids carry everything
// needed (who the customer is, when the plan began), so nothing is stored.
import '../no-network';
import { DAY } from '../persona';
import { getPersona } from '../store';

const CUSTOMER = 'cus_demo_';
const SUBSCRIPTION = 'sub_demo_';
const personOf = (customer: string) => customer.slice(CUSTOMER.length);

const here = (url: string) => {
  const { pathname, search } = new URL(url, 'https://demo.invalid');
  return pathname + search;
};

export default class Stripe {
  constructor(_key: string, _options?: unknown) {}

  customers = {
    list: async (_options?: unknown) => ({ data: [] as { id: string; metadata?: Record<string, string> }[] }),
    create: async ({ metadata }: { email?: string; metadata: Record<string, string> }) => ({
      id: `${CUSTOMER}${metadata.clerk_user_id}`, metadata,
    }),
    retrieve: async (id: string) => ({ id, metadata: { clerk_user_id: personOf(id) } }),
  };

  subscriptions = {
    retrieve: async (id: string, _options?: unknown) => {
      if (!id.startsWith(SUBSCRIPTION)) throw new Error(`No such subscription: '${id}'`);
      const { who, days } = await getPersona();
      const began = Math.floor((parseInt(id.slice(SUBSCRIPTION.length), 36) - days * DAY) / 1000);
      return {
        id, status: 'active', customer: `${CUSTOMER}demo_${who}`, created: began, billing_cycle_anchor: began,
        items: { data: [{ price: { id: 'price_demo', recurring: { interval: 'month', interval_count: 1 } } }] },
      };
    },
  };

  checkout = {
    sessions: {
      create: async (data: { customer: string; success_url: string; cancel_url: string }) => {
        const query = new URLSearchParams({ customer: data.customer, ok: here(data.success_url), cancel: here(data.cancel_url) });
        return { id: 'cs_demo', url: `/demo/checkout?${query}` };
      },
    },
  };

  billingPortal = {
    sessions: {
      create: async (data: { customer: string; return_url: string }) => ({
        url: `/demo/billing-portal?${new URLSearchParams({ customer: data.customer, back: here(data.return_url) })}`,
      }),
    },
  };

  webhooks = {
    // The demo's checkout and billing pages play Stripe's part and send the events.
    constructEvent: (body: string, signature: string, _secret: string) => {
      if (signature !== 'demo') throw new Error('Not a demo event');
      return JSON.parse(body);
    },
  };
}

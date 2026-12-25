'use client';

import { useState } from 'react';
import { DemoCard, cardButton } from './panel';
import { demoNow } from './persona';
import { stripeEvent } from './session';
import { getPersona } from './store';

function useStep() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (step: () => Promise<void>, then: string) => {
    setBusy(true);
    try {
      await step();
      window.location.assign(then);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not work');
      setBusy(false);
    }
  };
  return { busy, error, run };
}

/** Stands in for Stripe's payment page, and sends the app the same event. */
export function CheckoutCard({ customer, ok, cancel }: { customer: string; ok: string; cancel: string }) {
  const { busy, error, run } = useStep();
  const pay = async () => {
    const began = demoNow(await getPersona());
    await stripeEvent('checkout.session.completed', {
      customer,
      subscription: `sub_demo_${began.toString(36)}`,
      metadata: { clerk_user_id: customer.replace(/^cus_demo_/, '') },
    });
  };
  return (
    <DemoCard title="FounderFlow Pro, $3 a month" note="The real site shows Stripe's payment page here. No card is needed and nothing is charged.">
      <button type="button" disabled={busy} style={cardButton()} onClick={() => run(pay, ok)}>Pretend to pay $3</button>
      <a href={cancel} style={{ ...cardButton(false), textAlign: 'center', textDecoration: 'none' }}>Go back without paying</a>
      {error ? <p role="alert" style={{ margin: 0, fontSize: 13, color: '#b42318' }}>{error}</p> : null}
    </DemoCard>
  );
}

/** Stands in for Stripe's billing portal. */
export function PortalCard({ customer, back }: { customer: string; back: string }) {
  const { busy, error, run } = useStep();
  const cancel = () => stripeEvent('customer.subscription.deleted', { id: 'sub_demo', customer });
  return (
    <DemoCard title="Your billing" note="The real site shows Stripe's billing page here. This plan is made up.">
      <a href={back} style={{ ...cardButton(), textAlign: 'center', textDecoration: 'none' }}>Back to FounderFlow</a>
      <button type="button" disabled={busy} style={cardButton(false)} onClick={() => run(cancel, back)}>End the plan now</button>
      {error ? <p role="alert" style={{ margin: 0, fontSize: 13, color: '#b42318' }}>{error}</p> : null}
    </DemoCard>
  );
}

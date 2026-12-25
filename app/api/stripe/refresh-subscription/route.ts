import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { stripe } from '../../../../lib/stripe';
import { db, doc, setDoc, getDoc } from '@/lib/firebase/server';
import { subscriptionRecord } from '../../../../lib/stripe-utils';
import { blockedOnPreview } from '@/lib/preview';

export async function POST(_req: NextRequest) {
  const blocked = blockedOnPreview('Refreshing a subscription');
  if (blocked) return blocked;

  try {
    if (!stripe) {
      return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
    }

    const { userId } = await auth();
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Manual subscription refresh for user

    // Get existing subscription document
    const subscriptionDoc = await getDoc(doc(db, 'user_subscriptions', userId));
    
    if (!subscriptionDoc.exists()) {
      // No existing subscription document found
      return NextResponse.json({ error: 'No subscription found' }, { status: 404 });
    }

    const data = subscriptionDoc.data();
    const stripeSubscriptionId = data.stripeSubscriptionId;

    if (!stripeSubscriptionId) {
      // No Stripe subscription ID found
      return NextResponse.json({ error: 'No Stripe subscription ID' }, { status: 404 });
    }

    // Fetch latest subscription data from Stripe
    // Fetching subscription from Stripe
    const subscription = await stripe.subscriptions.retrieve(stripeSubscriptionId, {
      expand: ['latest_invoice', 'items.data.price']
    });

    // Latest Stripe subscription data processed

    const updatedData = subscriptionRecord(subscription);
    await setDoc(doc(db, 'user_subscriptions', userId), updatedData, { merge: true });

    return NextResponse.json({ 
      success: true, 
      subscription: {
        status: updatedData.status,
        currentPeriodEnd: updatedData.currentPeriodEnd,
        plan: updatedData.plan
      }
    });
  } catch (error) {
    console.error('❌ Error refreshing subscription:', error);
    return NextResponse.json(
      { error: 'Failed to refresh subscription' },
      { status: 500 }
    );
  }
}
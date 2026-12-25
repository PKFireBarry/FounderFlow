import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { stripe } from '../../../../lib/stripe';
import { db, doc, setDoc } from '@/lib/firebase/server';
import { subscriptionRecord } from '../../../../lib/stripe-utils';
import Stripe from 'stripe';
import { blockedOnPreview } from '@/lib/preview';

export async function POST(req: NextRequest) {
  const blocked = blockedOnPreview('The Stripe webhook');
  if (blocked) return blocked;

  // Webhook handler started
  
  if (!stripe) {
    console.error('❌ Stripe not configured');
    return NextResponse.json({ error: 'Stripe not configured' }, { status: 500 });
  }

  const body = await req.text();
  const sig = (await headers()).get('stripe-signature');

  // Webhook details processed

  if (!sig) {
    console.error('❌ No signature in webhook');
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error('❌ Webhook secret not configured');
    return NextResponse.json({ error: 'Webhook secret not configured' }, { status: 500 });
  }

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      webhookSecret
    );
    // Webhook signature verified successfully
  } catch (err) {
    console.error('❌ Webhook signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  try {
    // Processing webhook event
    
    switch (event.type) {
      case 'checkout.session.completed': {
        // Processing checkout.session.completed
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.clerk_user_id;

        // Session details processed

        if (!userId) {
          console.error('❌ No user ID in session metadata:', session.metadata);
          break;
        }

        // Get the subscription details
        if (session.subscription && typeof session.subscription === 'string') {
          // Retrieving subscription details
          const subscription = await stripe.subscriptions.retrieve(session.subscription, {
            expand: ['latest_invoice', 'items.data.price']
          });
          
          await setDoc(doc(db, 'user_subscriptions', userId), subscriptionRecord(subscription), { merge: true });
          // Successfully saved subscription to Firestore
        } else {
          // No subscription in session
        }
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const customer = await stripe.customers.retrieve(subscription.customer as string);
        
        if ('metadata' in customer) {
          const userId = customer.metadata?.clerk_user_id;
          
          if (userId) {
            await setDoc(doc(db, 'user_subscriptions', userId), subscriptionRecord(subscription), { merge: true });
          }
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const customer = await stripe.customers.retrieve(subscription.customer as string);
        
        if ('metadata' in customer) {
          const userId = customer.metadata?.clerk_user_id;
          
          if (userId) {
            // Keep the record: an account without one is taken for a new
            // sign-up and given another free trial.
            const endedAt = subscription.ended_at ? new Date(subscription.ended_at * 1000) : new Date();
            await setDoc(
              doc(db, 'user_subscriptions', userId),
              { status: 'canceled', expiresAt: endedAt, currentPeriodEnd: endedAt, updatedAt: new Date() },
              { merge: true }
            );
          }
        }
        break;
      }

      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice;
        
        if ((invoice as any).subscription) {
          const subscription = await stripe.subscriptions.retrieve((invoice as any).subscription as string);
          const customer = await stripe.customers.retrieve(subscription.customer as string);
          
          if ('metadata' in customer) {
            const userId = customer.metadata?.clerk_user_id;
            
            if (userId) {
              await setDoc(doc(db, 'user_subscriptions', userId), subscriptionRecord(subscription), { merge: true });
            }
          }
        }
        break;
      }

      case 'invoice.payment_failed': {
        // Handle failed payments - could send email notification
        // Payment failed for invoice
        break;
      }

      default:
        // Unhandled event type
    }

    // Webhook processed successfully
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('❌ Webhook error:', error);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }
}
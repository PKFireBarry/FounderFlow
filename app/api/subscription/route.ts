import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { db } from '@/lib/firebase/server';
import { doc, getDoc } from 'firebase/firestore';

// GET - Check subscription status
export async function GET() {
  try {
    const { userId } = await auth();
    
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const userDocRef = doc(db, 'user_subscriptions', userId);
    const userDoc = await getDoc(userDocRef);
    
    if (userDoc.exists()) {
      const data = userDoc.data();
      const expiresAt = data.expiresAt?.toDate() || null;
      const isPaid = expiresAt ? expiresAt > new Date() : false;
      
      return NextResponse.json({
        isPaid,
        plan: data.plan || null,
        expiresAt: expiresAt?.toISOString() || null
      });
    } else {
      return NextResponse.json({
        isPaid: false,
        plan: null,
        expiresAt: null
      });
    }
  } catch (error) {
    console.error('Error checking subscription:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

// POST and DELETE used to let any signed-in user set their own subscription
// (a "testing" helper). Removed: subscriptions are only written by the Stripe
// webhook, the trial routes and the admin grant-pro route.

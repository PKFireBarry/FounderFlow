"use client";

import { useUser } from '@clerk/nextjs';
import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from 'react';
import { clientDb, doc, getDoc } from '@/lib/firebase/user-data';

interface SubscriptionData {
  isPaid: boolean;
  plan: string | null;
  expiresAt: Date | null;
  isTrial: boolean;
  trialDaysRemaining: number | null;
  onboardingStatus: 'pending' | 'completed' | 'skipped' | 'dismissed' | null;
}

interface SubscriptionContextValue extends SubscriptionData {
  loading: boolean;
  isSignedIn: boolean | undefined;
  refresh: () => Promise<void>;
}

const defaultValue: SubscriptionContextValue = {
  isPaid: false,
  plan: null,
  expiresAt: null,
  isTrial: false,
  trialDaysRemaining: null,
  onboardingStatus: null,
  loading: true,
  isSignedIn: undefined,
  refresh: async () => {},
};

const SubscriptionContext = createContext<SubscriptionContextValue>(defaultValue);

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { user, isSignedIn } = useUser();
  const autoActivatingRef = useRef(false);
  const [subscription, setSubscription] = useState<SubscriptionData>({
    isPaid: false,
    plan: null,
    expiresAt: null,
    isTrial: false,
    trialDaysRemaining: null,
    onboardingStatus: null,
  });
  const [loading, setLoading] = useState(true);

  const checkSubscription = async () => {
    // Still finding out who this is: stay loading, so nobody is shown as free by mistake.
    if (isSignedIn === undefined) return;
    if (!isSignedIn || !user?.id) {
      setSubscription({ isPaid: false, plan: null, expiresAt: null, isTrial: false, trialDaysRemaining: null, onboardingStatus: null });
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const userDocRef = doc(clientDb, 'user_subscriptions', user.id);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const data = userDoc.data();
        const expiresAt = data.expiresAt?.toDate() || null;
        const isActive = data.status === 'active' || data.status === 'trialing';
        const isNotExpired = expiresAt ? expiresAt > new Date() : false;
        const isPaid = isActive && (isNotExpired || data.status === 'active');

        // Trial detection
        const isTrial = data.status === 'trialing' && isNotExpired;
        const trialDaysRemaining = isTrial && expiresAt
          ? Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
          : null;

        const onboardingStatus = (data.onboardingStatus as SubscriptionData['onboardingStatus']) || null;

        setSubscription({
          isPaid,
          plan: data.plan || null,
          expiresAt,
          isTrial,
          trialDaysRemaining,
          onboardingStatus,
        });
      } else {
        // No subscription document — auto-activate 7-day trial. Not on a trial
        // link's own page: that link is about to give them its longer trial.
        if (!autoActivatingRef.current && !window.location.pathname.startsWith('/trial/')) {
          autoActivatingRef.current = true;
          try {
            const resp = await fetch('/api/trial/auto-activate', { method: 'POST' });
            if (resp.ok) {
              // Re-read the newly created document
              const freshDoc = await getDoc(userDocRef);
              if (freshDoc.exists()) {
                const data = freshDoc.data();
                const expiresAt = data.expiresAt?.toDate() || null;
                const isActive = data.status === 'active' || data.status === 'trialing';
                const isNotExpired = expiresAt ? expiresAt > new Date() : false;
                const isPaid = isActive && (isNotExpired || data.status === 'active');
                const isTrial = data.status === 'trialing' && isNotExpired;
                const trialDaysRemaining = isTrial && expiresAt
                  ? Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
                  : null;

                const onboardingStatus = (data.onboardingStatus as SubscriptionData['onboardingStatus']) || null;
                setSubscription({ isPaid, plan: data.plan || null, expiresAt, isTrial, trialDaysRemaining, onboardingStatus });
                return;
              }
            }
          } catch (err) {
            console.error('Error auto-activating trial:', err);
          } finally {
            autoActivatingRef.current = false;
          }
        }
        // Fallback: no subscription
        setSubscription({ isPaid: false, plan: null, expiresAt: null, isTrial: false, trialDaysRemaining: null, onboardingStatus: null });
      }
    } catch (error) {
      console.error('Error checking subscription:', error);
      setSubscription({ isPaid: false, plan: null, expiresAt: null, isTrial: false, trialDaysRemaining: null, onboardingStatus: null });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkSubscription();
  }, [isSignedIn, user?.id]);

  const refresh = async () => {
    setLoading(true);
    try {
      // First try to refresh from Stripe
      const response = await fetch('/api/stripe/refresh-subscription', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        // Successfully refreshed subscription from Stripe
      } else {
        // Stripe refresh failed, falling back to Firestore check
      }
    } catch (error) {
      console.error('Error refreshing from Stripe:', error);
    }

    // Always check Firestore after attempting Stripe refresh
    await checkSubscription();
  };

  const value: SubscriptionContextValue = {
    ...subscription,
    loading,
    isSignedIn,
    refresh,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  return useContext(SubscriptionContext);
}

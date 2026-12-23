"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useUser } from '@clerk/nextjs';
import { collection, query, where, getDocs, doc, updateDoc, serverTimestamp, setDoc, getDoc } from 'firebase/firestore';
import { clientDb } from '../../lib/firebase/client';
import {
  INITIAL_STATE,
  OUTREACH_CHANGED,
  createFollowupStore,
  openOutreachChannel,
  type FollowupAnswer,
  type FollowupDb,
  type FollowupRecord,
  type FollowupSettings,
  type FollowupState,
} from '../../lib/followups';

const POLL_MS = 5 * 60 * 1000;
const MIN_REFRESH_GAP_MS = 15 * 1000;

function firestoreFor(userId: string): FollowupDb {
  return {
    async loadSettings() {
      const snapshot = await getDoc(doc(clientDb, 'notification_settings', userId));
      return snapshot.exists() ? (snapshot.data() as Record<string, unknown>) : null;
    },
    async saveSettings(fields) {
      await setDoc(doc(clientDb, 'notification_settings', userId), fields, { merge: true });
    },
    async loadRecords() {
      const snapshot = await getDocs(
        query(collection(clientDb, 'outreach_records'), where('ownerUserId', '==', userId))
      );
      return snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as FollowupRecord);
    },
    async updateRecord(id, fields) {
      await updateDoc(doc(clientDb, 'outreach_records', id), fields as Record<string, any>);
    },
    timestamp: () => serverTimestamp(),
  };
}

interface NotificationsValue extends FollowupState {
  answer: (id: string, answer: FollowupAnswer) => void;
  dismissAll: () => void;
  updateSettings: (settings: Partial<FollowupSettings>) => Promise<void>;
  closePopup: () => void;
  bellOpen: boolean;
  setBellOpen: (open: boolean) => void;
  hasBell: boolean;
  registerBell: () => () => void;
}

const NotificationsContext = createContext<NotificationsValue | undefined>(undefined);

const noSubscription = () => () => {};
const initialState = () => INITIAL_STATE;

// Holds the one copy of the reminders that the bell, the pop-up and the settings
// form share. The rules for what is due are in lib/followups.ts.
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const userId = user?.id;
  const [bellOpen, setBellOpen] = useState(false);
  const [bells, setBells] = useState(0);

  const session = useMemo(() => {
    if (!userId) return null;
    let announce = () => {};
    const store = createFollowupStore({ db: firestoreFor(userId), onSaved: () => announce() });
    return {
      store,
      start() {
        let lastRefresh = 0;
        const refresh = () => {
          lastRefresh = Date.now();
          void store.refresh();
        };
        const channel = openOutreachChannel(refresh);
        announce = channel.announce;

        const refreshIfVisible = () => {
          if (document.visibilityState === 'visible' && Date.now() - lastRefresh > MIN_REFRESH_GAP_MS) refresh();
        };
        const changedHere = () => {
          refresh();
          channel.announce();
        };
        refresh();
        const interval = setInterval(refreshIfVisible, POLL_MS);
        document.addEventListener('visibilitychange', refreshIfVisible);
        window.addEventListener(OUTREACH_CHANGED, changedHere);
        return () => {
          announce = () => {};
          channel.close();
          clearInterval(interval);
          document.removeEventListener('visibilitychange', refreshIfVisible);
          window.removeEventListener(OUTREACH_CHANGED, changedHere);
        };
      },
    };
  }, [userId]);

  useEffect(() => session?.start(), [session]);

  const state = useSyncExternalStore(
    session?.store.subscribe ?? noSubscription,
    session?.store.getState ?? initialState,
    initialState
  );

  const registerBell = useCallback(() => {
    setBells((n) => n + 1);
    return () => setBells((n) => n - 1);
  }, []);

  const value = useMemo<NotificationsValue>(
    () => ({
      ...state,
      // Signed out, there is nothing to wait for.
      loading: session ? state.loading : !isLoaded,
      answer: (id, answer) => void session?.store.answer(id, answer),
      dismissAll: () => void session?.store.dismissAll(),
      updateSettings: async (settings) => {
        await session?.store.updateSettings(settings);
      },
      closePopup: () => void session?.store.closePopup(),
      bellOpen,
      setBellOpen,
      hasBell: bells > 0,
      registerBell,
    }),
    [state, session, isLoaded, bellOpen, bells, registerBell]
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) throw new Error('useNotifications must be used within a NotificationProvider');
  return value;
}

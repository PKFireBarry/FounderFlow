"use client";

import type { ReactNode } from 'react';
import { NotificationsProvider } from '../hooks/useNotifications';
import NewNotificationsModal from './NewNotificationsModal';

export default function NotificationProvider({ children }: { children: ReactNode }) {
  return (
    <NotificationsProvider>
      {children}
      <NewNotificationsModal />
    </NotificationsProvider>
  );
}

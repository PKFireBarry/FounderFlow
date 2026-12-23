import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { isPreviewDeployment, testLoginSecret } from '@/lib/preview';
import TestLoginForm from './TestLoginForm';

// Rendered per request, so the preview check uses the running deployment's
// environment. On the live site this page is a 404.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Test login',
  robots: { index: false, follow: false },
};

export default function TestLoginPage() {
  if (!isPreviewDeployment()) notFound();
  return <TestLoginForm configured={testLoginSecret() !== null} />;
}

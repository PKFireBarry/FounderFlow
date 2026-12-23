'use client';

import { useEffect, useState } from 'react';
import { useClerk, useSignIn, useUser } from '@clerk/nextjs';

export default function TestLoginForm({ configured }: { configured: boolean }) {
  const { isLoaded, signIn, setActive } = useSignIn();
  const { isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // A bookmark like /test-login#<secret> fills the box. The part after # is
  // never sent to the server, so it stays out of request logs.
  useEffect(() => {
    setKey(decodeURIComponent(window.location.hash.slice(1)));
  }, []);

  const logIn = async (plan: 'free' | 'pro') => {
    if (!isLoaded) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/test-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, plan }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Test login failed (${res.status})`);

      const attempt = await signIn.create({ strategy: 'ticket', ticket: data.ticket });
      if (attempt.status !== 'complete') throw new Error(`Sign-in stopped at: ${attempt.status}`);
      await setActive({ session: attempt.createdSessionId });
      window.location.assign('/opportunities');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test login failed');
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-2xl font-semibold mb-2">Test login</h1>
      <p className="text-sm text-neutral-400 mb-6">
        Preview deployments only. Signs in a test account. Previews still use the live database.
      </p>

      {!configured ? (
        <p className="text-sm">
          Not set up yet. Add TEST_LOGIN_SECRET (24 characters or more) in Vercel for Preview only, then redeploy.
        </p>
      ) : isSignedIn ? (
        <div className="text-sm space-y-3">
          <p>You are signed in as {user?.primaryEmailAddress?.emailAddress ?? 'someone'}.</p>
          <p className="text-neutral-400">
            Open this page in a private window instead. Signing out here also signs you out of the live site in
            this browser.
          </p>
          <button className="rounded-md border border-white/20 px-4 py-2" onClick={() => signOut({ redirectUrl: '/test-login' })}>
            Sign out
          </button>
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); logIn('free'); }}>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Test login secret"
            autoComplete="off"
            className="w-full rounded-md border border-white/20 bg-transparent px-3 py-2"
          />
          <div className="flex gap-3">
            <button type="submit" disabled={busy || !key} className="rounded-md border border-white/20 px-4 py-2 disabled:opacity-50">
              Log in as free
            </button>
            <button type="button" disabled={busy || !key} onClick={() => logIn('pro')} className="rounded-md border border-white/20 px-4 py-2 disabled:opacity-50">
              Log in as Pro
            </button>
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </form>
      )}
    </main>
  );
}

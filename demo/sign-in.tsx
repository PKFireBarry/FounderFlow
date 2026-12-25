'use client';

import { useState } from 'react';
import { DemoCard, cardButton } from './panel';
import { USERS } from './persona';
import { become } from './session';

// The app's afterSignUpUrl, which is where Clerk sends a new account.
const AFTER_SIGN_UP = '/opportunities?welcome=1';

/** Stands in for Clerk's sign-in and sign-up forms. */
export function SignInCard({ mode, to, afterSignUp = AFTER_SIGN_UP }: { mode: 'sign-in' | 'sign-up'; to?: string; afterSignUp?: string }) {
  const [current, setMode] = useState(mode);
  if (current === 'sign-up') {
    return (
      <DemoCard title="Create your account" note="The real site shows its sign-up form here. The demo makes a brand-new made-up account.">
        <button type="button" style={cardButton()} onClick={() => become('new', afterSignUp)}>
          Sign up as {USERS.new.email}
        </button>
        <button type="button" style={cardButton(false)} onClick={() => setMode('sign-in')}>I already have an account</button>
      </DemoCard>
    );
  }
  return (
    <DemoCard title="Sign in" note="The real site shows its sign-in form here. Pick a made-up account.">
      <button type="button" style={cardButton()} onClick={() => become('free', to)}>Free account</button>
      <button type="button" style={cardButton()} onClick={() => become('pro', to)}>Pro account</button>
      <button type="button" style={cardButton(false)} onClick={() => setMode('sign-up')}>Sign up instead</button>
    </DemoCard>
  );
}

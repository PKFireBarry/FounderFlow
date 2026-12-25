'use client';
// Stand-in for @clerk/nextjs. "Signing in" just picks a made-up person.
import {
  cloneElement, createContext, isValidElement, useContext, useEffect, useMemo, useState,
  type MouseEvent, type ReactElement, type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { DemoBar } from '../demo-bar';
import { userFor, type Persona } from '../persona';
import { become } from '../session';
import { SignInCard } from '../sign-in';
import { getPersona } from '../store';

type Dialog = { mode: 'sign-in' | 'sign-up'; to?: string; afterSignUp?: string } | null;

const PersonaContext = createContext<Persona | null>(null);
const DialogContext = createContext<(dialog: Dialog) => void>(() => {});

// The app renders <html> inside this provider, so what the demo adds goes
// straight into <body>.
const OnPage = ({ children }: { children: ReactNode }) => createPortal(children, document.body);

export function ClerkProvider({ children }: { children: ReactNode }) {
  const [persona, setPersona] = useState<Persona | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Like the real one, who is signed in is only known once the page is running.
  useEffect(() => {
    getPersona().then(setPersona);
  }, []);
  return (
    <PersonaContext.Provider value={persona}>
      <DialogContext.Provider value={setDialog}>
        {children}
      </DialogContext.Provider>
      {persona ? <OnPage><DemoBar persona={persona} /></OnPage> : null}
      {dialog ? (
        <OnPage>
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => { if (e.target === e.currentTarget) setDialog(null); }}
            style={{ position: 'fixed', inset: 0, zIndex: 2147482000, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,.6)' }}
          >
            <SignInCard {...dialog} />
          </div>
        </OnPage>
      ) : null}
    </PersonaContext.Provider>
  );
}

export function useUser() {
  const persona = useContext(PersonaContext);
  const user = useMemo(() => (persona ? userFor(persona) : null), [persona]);
  return { isLoaded: persona !== null, isSignedIn: persona ? !!user : undefined, user };
}

const signOut = async () => become('visitor');

export function useAuth() {
  const { isLoaded, isSignedIn, user } = useUser();
  return { isLoaded, isSignedIn, userId: user?.id ?? null, signOut, getToken: async () => null };
}

export function useClerk() {
  const open = useContext(DialogContext);
  return { signOut, openSignIn: () => open({ mode: 'sign-in' }), openSignUp: () => open({ mode: 'sign-up' }) };
}

/** Only the preview's test login uses this, and the demo switches that off. */
export const useSignIn = () => ({ isLoaded: false, signIn: undefined, setActive: undefined });

type ButtonProps = { children?: ReactNode; mode?: 'modal' | 'redirect'; forceRedirectUrl?: string; signUpForceRedirectUrl?: string };

function Opens({ children, label, dialog }: { children?: ReactNode; label: string; dialog: NonNullable<Dialog> }) {
  const open = useContext(DialogContext);
  if (!isValidElement(children)) return <button type="button" onClick={() => open(dialog)}>{children ?? label}</button>;
  const child = children as ReactElement<{ onClick?: (e: MouseEvent) => void }>;
  return cloneElement(child, {
    onClick: (e: MouseEvent) => {
      child.props.onClick?.(e);
      open(dialog);
    },
  });
}

export const SignUpButton = ({ children, forceRedirectUrl }: ButtonProps) => (
  <Opens label="Sign up" dialog={{ mode: 'sign-up', afterSignUp: forceRedirectUrl }}>{children}</Opens>
);
export const SignInButton = ({ children, forceRedirectUrl, signUpForceRedirectUrl }: ButtonProps) => (
  <Opens label="Sign in" dialog={{ mode: 'sign-in', to: forceRedirectUrl, afterSignUp: signUpForceRedirectUrl }}>{children}</Opens>
);

export function UserButton(_props: Record<string, unknown>) {
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <span
        role="button"
        tabIndex={0}
        aria-label="Open account menu"
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => { if (e.key === 'Enter') setOpen(!open); }}
        style={{ display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 999, background: '#6a5acd', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
      >
        {user.firstName[0]}
      </span>
      {open ? (
        <span style={{ position: 'absolute', right: 0, top: 38, zIndex: 60, display: 'grid', gap: 8, width: 200, padding: 14, borderRadius: 12, background: '#fff', color: '#16171d', fontSize: 13, fontWeight: 500, textAlign: 'left', boxShadow: '0 12px 40px rgba(0,0,0,.5)' }}>
          <span>{user.fullName} (made up)</span>
          <span role="button" tabIndex={0} onClick={signOut} onKeyDown={(e) => { if (e.key === 'Enter') void signOut(); }} style={{ cursor: 'pointer', textDecoration: 'underline' }}>
            Sign out
          </span>
        </span>
      ) : null}
    </span>
  );
}

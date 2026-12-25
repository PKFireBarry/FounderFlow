'use client';

import type { CSSProperties, ReactNode } from 'react';

/** The plain white card the demo uses in place of Clerk's and Stripe's pages. */
export function DemoCard({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div style={{ width: 360, maxWidth: '100%', padding: 24, borderRadius: 16, background: '#fff', color: '#16171d', boxShadow: '0 20px 60px rgba(0,0,0,.5)' }}>
      {/* Not an h1: the site's own heading styles would paint it white on white. */}
      <p role="heading" aria-level={1} style={{ margin: 0, fontSize: 20, fontWeight: 700, color: '#16171d' }}>{title}</p>
      <p style={{ margin: '6px 0 18px', fontSize: 14, lineHeight: 1.45, color: '#565867' }}>{note}</p>
      <div style={{ display: 'grid', gap: 10 }}>{children}</div>
    </div>
  );
}

export const cardButton = (main = true): CSSProperties => ({
  padding: '11px 16px', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer',
  border: main ? '1px solid #2a2b36' : '1px solid #c9cad6', background: main ? '#2a2b36' : '#fff', color: main ? '#fff' : '#2a2b36',
});

export const fullPage: CSSProperties = { minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16, background: '#0c0d14' };

'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { Persona, Who } from './persona';
import { become, fullness, setWriter, skipAhead, startOver } from './session';

// Styled inline, so the demo adds nothing to the app's own stylesheets.
const pill = (on = false): CSSProperties => ({
  padding: '7px 12px', borderRadius: 999, fontSize: 13, fontWeight: 600, lineHeight: 1.2, cursor: 'pointer',
  border: `1px solid ${on ? '#fff' : 'rgba(255,255,255,.28)'}`, background: on ? '#fff' : 'transparent', color: on ? '#111' : '#f3f3f6',
});
const label: CSSProperties = { margin: '0 0 6px', fontSize: 12, fontWeight: 600, color: '#b9bac6' };
const row: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6 };
const hint: CSSProperties = { margin: '6px 0 0', fontSize: 12, lineHeight: 1.4, color: '#b9bac6' };

const PEOPLE: [Who, string][] = [['visitor', 'Signed out'], ['new', 'New sign-up'], ['free', 'Free'], ['pro', 'Pro']];
const SKIPS: [number, string][] = [[1, '1 day'], [3, '3 days'], [7, '1 week'], [30, '1 month']];
const PLACES: [string, string][] = [
  ['/', 'Homepage'], ['/opportunities', 'Directory'], ['/companies', 'Companies'],
  ['/dashboard', 'Dashboard'], ['/outreach', 'Outreach board'], ['/billing', 'Billing'],
];

const SKIP_HINT: Record<Who, string> = {
  visitor: 'A day brings back the 3 free previews.',
  new: 'A week ends the free trial.',
  free: 'A day brings back the 3 reveals.',
  pro: 'More follow-up reminders come due as time passes.',
};

/** The demo's own control: pick who you are, skip time, start over. */
export function DemoBar({ persona }: { persona: Persona }) {
  const [open, setOpen] = useState(false);
  const [writer, showWriter] = useState(persona.writer);
  const [busy, setBusy] = useState(false);
  const [nearlyFull, setNearlyFull] = useState(false);
  useEffect(() => {
    if (open) fullness().then((f) => setNearlyFull(f > 0.8));
  }, [open]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : 'That did not work');
      setBusy(false);
    }
  };
  const who = PEOPLE.find(([w]) => w === persona.who)![1];

  return (
    <div
      data-demo-bar
      style={{
        position: 'fixed', left: 12, bottom: 12, zIndex: 2147483000, display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
        gap: 8, maxWidth: 'calc(100vw - 24px)', pointerEvents: 'none', fontFamily: 'inherit',
      }}
    >
      {open ? (
        <div
          role="dialog"
          aria-label="Demo controls"
          aria-busy={busy}
          style={{
            pointerEvents: 'auto', width: 330, maxWidth: '100%', maxHeight: '72vh', overflowY: 'auto', display: 'grid', gap: 14, padding: 16,
            borderRadius: 16, border: '1px solid rgba(255,255,255,.22)', background: '#111218', color: '#f3f3f6', boxShadow: '0 20px 50px rgba(0,0,0,.6)',
          }}
        >
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.4 }}>Everything here is made up. Nothing is sent or charged.</p>
          <div>
            <p style={label}>Who are you?</p>
            <div style={row}>
              {PEOPLE.map(([value, text]) => (
                <button key={value} type="button" disabled={busy} aria-pressed={persona.who === value} style={pill(persona.who === value)} onClick={() => run(() => become(value))}>
                  {text}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p style={label}>Go to</p>
            <div style={row}>
              {PLACES.map(([href, text]) => (
                <a key={href} href={href} style={{ ...pill(), textDecoration: 'none' }}>{text}</a>
              ))}
            </div>
          </div>
          <div>
            <p style={label}>Skip ahead{persona.days ? ` (${persona.days} day${persona.days === 1 ? '' : 's'} so far)` : ''}</p>
            <div style={row}>
              {SKIPS.map(([days, text]) => (
                <button key={days} type="button" disabled={busy} style={pill()} onClick={() => run(() => skipAhead(days))}>{text}</button>
              ))}
            </div>
            <p style={hint}>{SKIP_HINT[persona.who]}</p>
          </div>
          <div>
            <p style={label}>AI writer</p>
            <div style={row}>
              {(['up', 'down'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={writer === value}
                  style={pill(writer === value)}
                  onClick={() => { showWriter(value); void setWriter(value); }}
                >
                  {value === 'up' ? 'Working' : 'Down'}
                </button>
              ))}
            </div>
          </div>
          {nearlyFull ? <p style={{ ...hint, margin: 0, color: '#ffd479' }}>The demo is nearly full. Start over to keep saving.</p> : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => run(startOver)}
            style={{ justifySelf: 'start', padding: 0, border: 0, background: 'none', color: '#ff9d9d', fontSize: 13, fontWeight: 600, textDecoration: 'underline', cursor: 'pointer' }}
          >
            Start the demo over
          </button>
        </div>
      ) : null}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        style={{
          pointerEvents: 'auto', padding: '9px 16px', borderRadius: 999, border: '2px solid #fff', background: '#000', color: '#fff',
          fontSize: 13, fontWeight: 700, lineHeight: 1.2, cursor: 'pointer', boxShadow: '0 8px 24px rgba(0,0,0,.5)',
        }}
      >
        Demo: {who}
      </button>
    </div>
  );
}

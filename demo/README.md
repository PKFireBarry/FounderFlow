# Preview demo

A copy of the real app where every outside service is swapped for a fake at
build time (see `next.config.ts`): sign-in, database, payments, the AI writer
and analytics. All listings and people are made up, and what a visitor changes
lives in their own cookies for a week.

It is built only for the preview of the `preview/directory` branch (or locally
with `DEMO_MODE=1`), never when `VERCEL_ENV` is `production` or the branch is
`main`. If a demo build is ever reached through the live domain, it answers 503.

Check: `node --test tests/demo.test.mjs` (Node 22.18 or newer, nothing to install).

## The Demo button (bottom left)

- **Who are you?** Signed out, New sign-up, Free or Pro. Each keeps its own data.
- **Skip ahead** moves the clock forward, so trials end, daily reveals come back
  and follow-up reminders come due.
- **AI writer** switches the made-up writer between working and down.
- **Start the demo over** forgets every change.

## How it works

- `persona.ts` who the visitor is and how many days they have skipped (one cookie)
- `store.ts` starting records (`seed.ts`, `listings.ts`) plus the visitor's changes
- `fakes/` stand-ins for `@clerk/nextjs`, `firebase-admin`, `stripe`, `next/cache`...
- `no-network.ts` answers or refuses every outside request the server tries to make
- `app/demo/*.demo.tsx` stand-ins for Clerk's and Stripe's own pages

Dates in saved records are stored in demo time (real time plus the days skipped)
and shifted back when read, so skipping ahead ages everything at once.

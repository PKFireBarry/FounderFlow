// Preview deployments use the same Firebase, Clerk and Stripe accounts as the
// live site. This file holds the two things that follow from that: destructive
// actions are switched off on previews, and there is a test account that can
// only be signed into from a preview.
//
// Everything keys off VERCEL_ENV, which Vercel sets to "production" on the
// live site and "preview" on branch deployments. Anything else (including
// unset) is not a preview, so the test login stays off.

type Env = Record<string, string | undefined>;

export const TEST_ACCOUNT_EXTERNAL_ID = 'founderflow-preview-test';
export const TEST_ACCOUNT_EMAIL = 'preview-tester@founderflow.space';
export const MIN_TEST_SECRET_LENGTH = 24;

export function isPreviewDeployment(env: Env = process.env): boolean {
  return env.VERCEL_ENV === 'preview';
}

/** The test login secret, or null when the test login must not work. */
export function testLoginSecret(env: Env = process.env): string | null {
  if (!isPreviewDeployment(env)) return null;
  const secret = env.TEST_LOGIN_SECRET?.trim();
  return secret && secret.length >= MIN_TEST_SECRET_LENGTH ? secret : null;
}

/** A 403 to return from a route that must not run on a preview, else null. */
export function blockedOnPreview(action: string, env: Env = process.env): Response | null {
  if (!isPreviewDeployment(env)) return null;
  const error = `${action} is switched off on preview deployments so real data stays safe.`;
  return Response.json({ success: false, error }, { status: 403 });
}

type ClerkUserTags = {
  externalId?: string | null;
  privateMetadata?: Record<string, unknown> | null;
} | null | undefined;

// Both tags can only be set from the server with the Clerk secret key.
export function isTestAccount(user: ClerkUserTags): boolean {
  return user?.externalId === TEST_ACCOUNT_EXTERNAL_ID && user.privateMetadata?.testAccount === true;
}

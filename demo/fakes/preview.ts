// Stand-in for lib/preview.ts. Normal previews share the live site's accounts,
// so they block risky actions and have a test login. The demo has nothing real
// to protect, so its buttons all work, and the test login is off.
export const TEST_ACCOUNT_EXTERNAL_ID = 'demo-none';
export const TEST_ACCOUNT_EMAIL = 'nobody@demo.example';
export const MIN_TEST_SECRET_LENGTH = 6;
export const isPreviewDeployment = () => false;
export const testLoginSecret = (): string | null => null;
export const blockedOnPreview = (_action: string): Response | null => null;
export const isTestAccount = (_user: unknown) => false;

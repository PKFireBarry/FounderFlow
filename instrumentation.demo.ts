// Part of a demo build only (see pageExtensions in next.config.ts and
// demo/README.md): blocks outside requests before the server handles anything.
export async function register() {
  await import('./demo/no-network');
}

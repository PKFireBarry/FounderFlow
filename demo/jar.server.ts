// Loaded when first used: this file also sits in bundles that never read or
// write (the proxy, and the server render of browser components).
const cookies = async () => (await import('next/headers')).cookies();

export async function readCookies(): Promise<Record<string, string>> {
  const jar = await cookies();
  return Object.fromEntries(jar.getAll().map((c) => [c.name, c.value]));
}

export async function writeCookie(name: string, value: string | null) {
  const jar = await cookies();
  if (value === null) jar.delete(name);
  else jar.set(name, value, { path: '/', sameSite: 'lax', maxAge: 604800 });
}

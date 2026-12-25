// next.config.ts points this at jar.browser.ts or jar.server.ts in a demo build.
declare module '@demo/jar' {
  export function readCookies(): Promise<Record<string, string>>;
  export function writeCookie(name: string, value: string | null): Promise<void>;
}

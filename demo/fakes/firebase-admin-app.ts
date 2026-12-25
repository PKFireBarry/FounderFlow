export type App = { name: string };
const apps: App[] = [];
export const cert = (_account: unknown) => ({});
export const getApps = () => apps;
export const getApp = () => apps[0];
export function initializeApp(_options?: unknown): App {
  apps.push({ name: 'demo' });
  return apps[0];
}

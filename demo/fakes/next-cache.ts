// Stand-in for next/cache. The real cache outlives a deployment and is shared
// between previews, so the demo could be handed real listings, or leave its
// made-up ones behind for a build that uses the real database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const unstable_cache = <T extends (...args: any[]) => Promise<any>>(fn: T, _keys?: string[], _options?: unknown): T => fn;
export const revalidateTag = () => {};
export const revalidatePath = () => {};

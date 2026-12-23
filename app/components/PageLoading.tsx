import Navigation from './Navigation';

// Shown while the account is still loading, so signed-in users don't see the sign-in screen first.
export default function PageLoading() {
  return (
    <div className="min-h-screen">
      <Navigation />
      <div className="flex items-center justify-center min-h-[calc(100vh-4rem)]" role="status">
        <div className="h-8 w-8 rounded-full border-2 border-white/15 border-t-[var(--lavender-web)] animate-spin" />
        <span className="sr-only">Loading</span>
      </div>
    </div>
  );
}

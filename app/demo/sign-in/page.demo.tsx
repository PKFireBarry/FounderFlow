import { fullPage } from '@/demo/panel';
import { SignInCard } from '@/demo/sign-in';

// Where the demo sends a signed-out visitor who opens a members' page.
export default async function DemoSignIn({ searchParams }: { searchParams: Promise<{ to?: string }> }) {
  const { to } = await searchParams;
  const safe = to?.startsWith('/') && !to.startsWith('//') ? to : undefined;
  return <main style={fullPage}><SignInCard mode="sign-in" to={safe} /></main>;
}

import { fullPage } from '@/demo/panel';
import { PortalCard } from '@/demo/stripe-pages';

const local = (path: string | undefined) => (path?.startsWith('/') && !path.startsWith('//') ? path : '/billing');

export default async function DemoBillingPortal({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { customer, back } = await searchParams;
  return <main style={fullPage}><PortalCard customer={customer ?? ''} back={local(back)} /></main>;
}

import { fullPage } from '@/demo/panel';
import { CheckoutCard } from '@/demo/stripe-pages';

const local = (path: string | undefined) => (path?.startsWith('/') && !path.startsWith('//') ? path : '/billing');

export default async function DemoCheckout({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { customer, ok, cancel } = await searchParams;
  return <main style={fullPage}><CheckoutCard customer={customer ?? ''} ok={local(ok)} cancel={local(cancel)} /></main>;
}

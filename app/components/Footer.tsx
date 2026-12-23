import Image from 'next/image';

export default function Footer() {
  return (
    <footer className="mx-auto w-full max-w-7xl px-4 pb-10 pointer-events-auto">
      <div className="rounded-2xl px-4 py-4 sm:px-6 sm:py-5 glass-card">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between text-[13px] text-neutral-400">
          <div className="flex items-center gap-2">
            <div className="h-7 w-7 shrink-0 rounded-full ring-2 ring-white/30 overflow-hidden bg-white/10">
              <Image src="/favicon.png" alt="Founder Flow Logo" width={28} height={28} className="w-full h-full object-cover" />
            </div>
            <span>&copy; {new Date().getFullYear()} Founder Flow</span>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-1 sm:flex sm:flex-wrap sm:items-center">
            <a href="/companies" className="py-1 hover:text-neutral-200 transition-colors">Companies</a>
            <a href="/companies/hiring-for" className="py-1 hover:text-neutral-200 transition-colors">Browse by role</a>
            <a href="/about" className="py-1 hover:text-neutral-200 transition-colors">About</a>
            <a href="/blog" className="py-1 hover:text-neutral-200 transition-colors">Blog</a>
            <a href="/terms" className="py-1 hover:text-neutral-200 transition-colors">Terms</a>
            <a href="/privacy" className="py-1 hover:text-neutral-200 transition-colors">Privacy</a>
            <a href="/data-removal" className="py-1 hover:text-neutral-200 transition-colors">Data Removal</a>
            <a href="mailto:info@founderflow.space" className="py-1 hover:text-neutral-200 transition-colors">Contact</a>
          </nav>
        </div>
      </div>
    </footer>
  );
}

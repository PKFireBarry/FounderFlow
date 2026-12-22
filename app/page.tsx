'use client';

import Navigation from './components/Navigation';
import StructuredData from './components/StructuredData';
import Footer from './components/Footer';
import Benefits from './components/landing/Benefits';
import FAQ from './components/landing/FAQ';
import HeroSection from './components/home/HeroSection';
import StartupMarquee from './components/home/StartupMarquee';
import PricingSection from './components/home/PricingSection';
import KanbanDemo from './components/home/KanbanDemo';
import FinalCta from './components/home/FinalCta';
import { useFounderCounts } from './components/home/useFounderCounts';

export default function Home() {
  const { totalFounderCount, companyCount } = useFounderCounts();

  return (
    <div className="min-h-screen relative overflow-hidden bg-[#0a0b12] dark">
      <StructuredData />
      {/* Background grid: static CSS, hidden on small screens */}
      <div className="hero-grid hidden lg:block absolute inset-0 z-0 opacity-60" aria-hidden="true" />

      {/* Main content */}
      <div className="relative z-10 pointer-events-none">
        <div className="pointer-events-auto">
          <Navigation />
        </div>

        <main className="pointer-events-auto">
          <HeroSection totalFounderCount={totalFounderCount} />
          <StartupMarquee companyCount={companyCount} />
          <div className="section-divider" />
          <Benefits />
          <div className="section-divider" />
          <PricingSection />
          <div className="section-divider" />
          <KanbanDemo />
          <div className="section-divider" />
          <FAQ founderCount={totalFounderCount} />
          <FinalCta totalFounderCount={totalFounderCount} />
        </main>

        <Footer />
      </div>
    </div>
  );
}

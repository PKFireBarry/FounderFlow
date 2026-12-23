"use client";

import { UserButton, useUser, SignInButton } from '@clerk/nextjs';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import type { CSSProperties } from 'react';
import NotificationBell from './NotificationBell';

export default function Navigation() {
  const { isSignedIn, user } = useUser();
  const pathname = usePathname();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handler = () => setMobileMenuOpen(true);
    window.addEventListener('onboarding:open-mobile-nav', handler);
    return () => window.removeEventListener('onboarding:open-mobile-nav', handler);
  }, []);

  return (
    <nav className="navbar">
      <div className="mx-auto max-w-7xl px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          {/* Logo/Brand - Enhanced with Display Font */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="h-8 w-8 sm:h-10 sm:w-10 shrink-0 rounded-full ring-2 ring-white/30 overflow-hidden bg-white/10">
              <Image
                src="/favicon.png"
                alt="Founder Flow Logo"
                width={40}
                height={40}
                priority
                className="w-full h-full object-cover"
              />
            </div>
            <Link href="/" className="text-sm sm:text-base font-display font-normal text-white hover:opacity-80 transition-opacity">
              Founder Flow
            </Link>
          </div>

          {/* Navigation Links */}
          <div className={`hidden items-center gap-1 ${isSignedIn ? 'lg:flex' : 'md:flex'}`}>
            {/* Directory is visible to all users */}
            <Link
              href="/opportunities"
              className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/opportunities' ? '[aria-current="page"]' : ''
                }`}
              {...(pathname === '/opportunities' ? { 'aria-current': 'page' } : {})}
            >
              Directory
            </Link>
            <Link
              href="/companies"
              className="nav-link rounded-lg px-3 py-1.5 text-sm"
              {...(pathname?.startsWith('/companies') ? { 'aria-current': 'page' } : {})}
            >
              Companies
            </Link>
            <Link
              href="/blog"
              className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/blog' ? '[aria-current="page"]' : ''
                }`}
              {...(pathname === '/blog' ? { 'aria-current': 'page' } : {})}
            >
              Blog
            </Link>
            <Link
              href="/about"
              className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/about' ? '[aria-current="page"]' : ''
                }`}
              {...(pathname === '/about' ? { 'aria-current': 'page' } : {})}
            >
              About
            </Link>
            {isSignedIn && (
              <>
                <Link
                  href="/dashboard"
                  data-tour="tour-nav-dashboard"
                  className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/dashboard' ? '[aria-current="page"]' : ''
                    }`}
                  {...(pathname === '/dashboard' ? { 'aria-current': 'page' } : {})}
                >
                  Dashboard
                </Link>
                <Link
                  href="/outreach"
                  data-tour="tour-nav-outreach"
                  className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/outreach' ? '[aria-current="page"]' : ''
                    }`}
                  {...(pathname === '/outreach' ? { 'aria-current': 'page' } : {})}
                >
                  Outreach Board
                </Link>
                <Link
                  href="/billing"
                  className={`nav-link rounded-lg px-3 py-1.5 text-sm ${pathname === '/billing' ? '[aria-current="page"]' : ''
                    }`}
                  {...(pathname === '/billing' ? { 'aria-current': 'page' } : {})}
                >
                  Billing
                </Link>
              </>
            )}
          </div>

          {/* Hamburger button - mobile only */}
          <button
            className={`flex items-center justify-center w-8 h-8 rounded-md hover:bg-white/10 transition-colors ${isSignedIn ? 'lg:hidden' : 'md:hidden'}`}
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? (
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>

          {/* Auth Section */}
          <div className="flex items-center gap-2">
            {isSignedIn && <NotificationBell />}
            {isSignedIn ? (
              <div className="relative">
                <button
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="flex items-center gap-2 rounded-xl px-1.5 py-1 sm:px-2 sm:py-1.5 panel hover:bg-white/5 transition-colors"
                >
                  <div className="h-7 w-7 shrink-0 rounded-full ring-2" style={{ "--tw-ring-color": "rgba(225,226,239,.30)", background: "conic-gradient(from 180deg at 50% 50%, var(--oxford-blue) 0%, var(--wisteria) 30%, var(--lavender-web) 70%, var(--oxford-blue) 100%)", display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,.95)", fontWeight: "800", fontSize: "10px" } as CSSProperties}>
                    <UserButton
                      appearance={{
                        elements: {
                          userButtonTrigger: "w-full justify-start rounded-lg px-3 py-2 text-sm text-white hover:bg-white/5 transition-colors flex items-center gap-2",
                          userButtonAvatarBox: "w-4 h-4 rounded-sm",
                          userButtonAvatarImage: "w-4 h-4 rounded-sm"
                        }
                      }}
                      userProfileMode="modal"
                      afterSignOutUrl="/"
                    />
                  </div>
                  <div className="hidden sm:flex lg:hidden xl:flex flex-col items-start">
                    <span className="text-sm font-medium text-white">
                      {user?.firstName || 'User'} {user?.lastName || ''}
                    </span>
                    <span className="text-xs text-neutral-400">
                      {user?.primaryEmailAddress?.emailAddress || 'No email'}
                    </span>
                  </div>

                </button>

                {/* Backdrop to close dropdown */}
                {isDropdownOpen && (
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setIsDropdownOpen(false)}
                  />
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-xl px-2 py-1.5 panel">
                <SignInButton mode="modal">
                  <button className="btn btn-primary btn-sm ripple-effect">
                    Sign In
                  </button>
                </SignInButton>
              </div>
            )}
          </div>
        </div>

        {/* Mobile nav links - collapsible */}
        {mobileMenuOpen && (
          <>
            <div
              className={`fixed inset-0 z-40 ${isSignedIn ? 'lg:hidden' : 'md:hidden'}`}
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className={`relative z-50 mt-2 flex flex-col gap-0.5 ${isSignedIn ? 'lg:hidden' : 'md:hidden'}`}>
              <Link
                href="/opportunities"
                className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/opportunities' ? '[aria-current="page"]' : ''}`}
                {...(pathname === '/opportunities' ? { 'aria-current': 'page' } : {})}
                onClick={() => setMobileMenuOpen(false)}
              >
                Browse Directory
              </Link>
              <Link
                href="/companies"
                className="nav-link rounded-lg px-3 py-2 text-sm"
                {...(pathname?.startsWith('/companies') ? { 'aria-current': 'page' } : {})}
                onClick={() => setMobileMenuOpen(false)}
              >
                Companies
              </Link>
              <Link
                href="/blog"
                className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/blog' ? '[aria-current="page"]' : ''}`}
                {...(pathname === '/blog' ? { 'aria-current': 'page' } : {})}
                onClick={() => setMobileMenuOpen(false)}
              >
                Blog
              </Link>
              <Link
                href="/about"
                className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/about' ? '[aria-current="page"]' : ''}`}
                {...(pathname === '/about' ? { 'aria-current': 'page' } : {})}
                onClick={() => setMobileMenuOpen(false)}
              >
                About
              </Link>
              {isSignedIn && (
                <>
                  <Link
                    href="/dashboard"
                    data-tour="tour-nav-dashboard"
                    className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/dashboard' ? '[aria-current="page"]' : ''}`}
                    {...(pathname === '/dashboard' ? { 'aria-current': 'page' } : {})}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Dashboard
                  </Link>
                  <Link
                    href="/outreach"
                    data-tour="tour-nav-outreach"
                    className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/outreach' ? '[aria-current="page"]' : ''}`}
                    {...(pathname === '/outreach' ? { 'aria-current': 'page' } : {})}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Outreach Board
                  </Link>
                  <Link
                    href="/billing"
                    className={`nav-link rounded-lg px-3 py-2 text-sm ${pathname === '/billing' ? '[aria-current="page"]' : ''}`}
                    {...(pathname === '/billing' ? { 'aria-current': 'page' } : {})}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Billing
                  </Link>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </nav>
  );
}

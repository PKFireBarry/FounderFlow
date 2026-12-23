"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignInButton, useUser } from "@clerk/nextjs";
import ContactInfoGate from "../../components/ContactInfoGate";
import PaywallModal from "../../components/PaywallModal";
import { useSubscription } from "../../hooks/useSubscription";
import { deriveCompanySlug } from "../../../lib/company-slug";
import { isValidActionableUrl, isValidApplyUrl } from "../../../lib/url-validation";
import { isLockedContact } from "../../../lib/contact-sentinels";
import { ApplyIcon, BookmarkIcon, CareersIcon, ChatIcon, LinkedInIcon, LockIcon, MailIcon } from "./Icons";
import { contactName, domainOf, externalHref, faviconOf, initialsOf, savePayload, type Founder } from "./founder";

interface SidePanelProps {
  founder: Founder;
  isSaved: boolean;
  anonFreePreview: boolean;
  onClose: () => void;
  onSave: (payload: any) => void;
  onOutreach: () => void;
  onSaveState?: () => void;
}

const CTA = "w-full rounded-xl px-4 py-3 text-sm font-semibold transition-all flex items-center justify-center gap-2";
const CTA_STYLE = { background: "linear-gradient(90deg, var(--wisteria), var(--lavender-web))", color: "#0f1018" };

function ContactLink({ href, icon, label, detail }: { href: string; icon: React.ReactNode; label: string; detail: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="glass-card p-4 transition-all group block" style={{ borderLeft: "2px solid var(--wisteria)", backdropFilter: "none" }}>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-[var(--lavender-web)]" style={{ background: "linear-gradient(135deg, rgba(180,151,214,0.15), rgba(180,151,214,0.05))", border: "1px solid rgba(180,151,214,0.3)" }}>
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-white">{label}</div>
          <div className="text-xs text-neutral-400 truncate">{detail}</div>
        </div>
        <span aria-hidden="true" className="text-neutral-500 group-hover:text-[var(--lavender-web)]">›</span>
      </div>
    </a>
  );
}

function LockedLink({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-[var(--wisteria)]/30 bg-[var(--wisteria)]/10 p-4 text-left w-full cursor-pointer hover:bg-[var(--wisteria)]/20">
      <LockIcon className="w-5 h-5 text-[var(--wisteria)]" />
      <div>
        <div className="text-sm font-semibold text-[var(--wisteria)]">{label}</div>
        <div className="text-xs text-neutral-400">{hint}</div>
      </div>
    </div>
  );
}

// The details for one listing, docked beside the list on wide screens.
export default function SidePanel({ founder, isSaved, anonFreePreview, onClose, onSave, onOutreach, onSaveState }: SidePanelProps) {
  const { isSignedIn } = useUser();
  const { isPaid } = useSubscription();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const { company, companyInfo, role, lookingForTags, restCount, companyUrl, rolesUrl, apply_url, linkedinUrl, emailHref, published, isStale } = founder;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const name = contactName(founder);
  const companyName = company ?? "Stealth Company";
  const favicon = faviconOf(founder);
  const slug = deriveCompanySlug({ company: company ?? undefined, company_url: companyUrl ?? undefined });
  const email = emailHref && emailHref.includes("@") ? emailHref : null;
  const hasLinkedIn = !!linkedinUrl && isValidActionableUrl(linkedinUrl);
  const hasApply = !!apply_url && isValidApplyUrl(apply_url);
  const hasCareers = !!rolesUrl && isValidActionableUrl(rolesUrl);
  const websiteDomain = companyUrl && isValidActionableUrl(companyUrl) ? domainOf(companyUrl) : null;
  const hasAnyContact = hasLinkedIn || !!email || hasApply || hasCareers || !!websiteDomain;

  const locked = (label: string) =>
    isSignedIn ? (
      <button type="button" className="w-full" onClick={() => setShowUpgrade(true)}>
        <LockedLink label={label} hint="Upgrade to view" />
      </button>
    ) : (
      <SignInButton mode="modal" forceRedirectUrl="/opportunities?welcome=1">
        <button type="button" className="w-full">
          <LockedLink label={label} hint="Sign up free to view" />
        </button>
      </SignInButton>
    );

  return (
    <aside className="flex flex-col h-full min-h-0 rounded-xl overflow-hidden" style={{ background: "rgba(14,15,24,.92)", border: "1px solid rgba(180,151,214,.15)" }} aria-label={`${companyName} details`}>
      <div className="h-[2px] w-full flex-shrink-0" style={{ background: "linear-gradient(90deg, var(--wisteria), var(--lavender-web), var(--wisteria))" }} />

      <div className="flex items-center gap-4 p-5 border-b border-white/6 flex-shrink-0">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl overflow-hidden flex-shrink-0" style={{ background: "linear-gradient(135deg, rgba(180,151,214,0.1), rgba(5,32,74,0.15))", border: "1px solid rgba(180,151,214,0.2)" }}>
          {favicon && (
            <img
              key={favicon}
              src={favicon}
              alt=""
              className="w-8 h-8 rounded-lg"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                if (next) next.style.display = "block";
              }}
            />
          )}
          <span key={founder.id} className={`font-bold text-lg text-[var(--lavender-web)] ${favicon ? "hidden" : "block"}`}>{initialsOf(founder)}</span>
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="text-lg font-semibold text-white truncate">{companyName}</h2>
          {name && <div className="text-sm text-neutral-400 truncate">{name}</div>}
          {slug && (
            <Link href={`/companies/${slug}`} onClick={() => onSaveState?.()} className="block text-[11px] text-white/40 hover:text-white/70 truncate">
              View all roles at {companyName} →
            </Link>
          )}
        </div>
        <button type="button" onClick={onClose} className="focus-ring w-8 h-8 flex items-center justify-center rounded-lg text-neutral-500 hover:text-white hover:bg-white/10 flex-shrink-0" aria-label="Close details">
          ×
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-sm font-medium" style={{ color: "var(--lavender-web)" }}>{role ?? "Founder"}</span>
            {published !== "N/A" && (
              <>
                <span className="text-neutral-600">·</span>
                <span className={`text-xs ${isStale ? "text-amber-500" : "text-neutral-500"}`}>{published}</span>
              </>
            )}
            {isStale && (
              <span className="rounded-full px-1.5 py-0.5 text-[9px] font-medium whitespace-nowrap" style={{ background: "rgba(234,179,8,.15)", color: "#eab308", border: "1px solid rgba(234,179,8,.3)" }} title="This listing is over 30 days old and may no longer be open, but the contact is still worth reaching out to.">
                May be outdated
              </span>
            )}
          </div>
          {companyInfo && <p className="text-sm text-neutral-400 leading-relaxed">{companyInfo}</p>}
        </div>

        {!isSignedIn ? (
          <SignInButton mode="modal" forceRedirectUrl="/opportunities?welcome=1">
            <button type="button" className={CTA} style={CTA_STYLE}><ChatIcon className="w-4 h-4" />Sign up free to generate outreach</button>
          </SignInButton>
        ) : (
          <>
            <button type="button" onClick={isPaid ? onOutreach : () => setShowUpgrade(true)} className={CTA} style={CTA_STYLE}>
              <ChatIcon className="w-4 h-4" />
              Generate Outreach
            </button>
            <button
              type="button"
              onClick={() => onSave(savePayload(founder))}
              className={CTA}
              style={{ background: isSaved ? "rgba(180,151,214,.15)" : "rgba(255,255,255,.06)", border: `1px solid ${isSaved ? "rgba(180,151,214,.3)" : "rgba(255,255,255,.1)"}`, color: isSaved ? "var(--wisteria)" : "#fff" }}
            >
              <BookmarkIcon className="w-4 h-4" filled={isSaved} />
              {isSaved ? "Saved" : "Save Contact"}
            </button>
          </>
        )}

        {hasAnyContact && (
          <section>
            <h3 className="text-base font-semibold text-white mb-3">Contact</h3>
            <div className="grid gap-2.5">
              {hasLinkedIn && (
                <ContactInfoGate feature="LinkedIn Profiles" bypassGate={anonFreePreview && !isLockedContact(linkedinUrl)} fallback={locked("LinkedIn Profile")}>
                  <ContactLink href={linkedinUrl!} icon={<LinkedInIcon className="h-5 w-5" />} label="LinkedIn Profile" detail="Connect professionally" />
                </ContactInfoGate>
              )}
              {email && (
                <ContactInfoGate feature="Email Addresses" bypassGate={anonFreePreview && !isLockedContact(null, email)} fallback={locked("Email Address")}>
                  <ContactLink href={email} icon={<MailIcon className="h-5 w-5" />} label="Email Address" detail={email.replace("mailto:", "")} />
                </ContactInfoGate>
              )}
              {hasApply && <ContactLink href={externalHref(apply_url!)} icon={<ApplyIcon className="h-5 w-5" />} label="Apply Now" detail={domainOf(apply_url) ?? "Direct application"} />}
              {hasCareers && <ContactLink href={externalHref(rolesUrl!)} icon={<CareersIcon className="h-5 w-5" />} label="Careers Page" detail={domainOf(rolesUrl) ?? ""} />}
              {websiteDomain && (
                <ContactLink
                  href={externalHref(companyUrl!)}
                  icon={<img src={`https://icons.duckduckgo.com/ip3/${websiteDomain}.ico`} alt="" className="h-5 w-5 rounded-sm" onError={(e) => { e.currentTarget.src = "/globe.svg"; }} />}
                  label="Company Website"
                  detail={websiteDomain}
                />
              )}
            </div>
          </section>
        )}

        {lookingForTags.length > 0 && (
          <section>
            <h3 className="text-base font-semibold text-white mb-3">Looking For</h3>
            <div className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-white/[.02] p-4">
              {lookingForTags.map((tag, i) => (
                <span key={i} className="rounded-full px-3 py-1 text-sm font-medium" style={{ background: "rgba(180,151,214,0.1)", border: "1px solid rgba(180,151,214,0.2)", color: "var(--lavender-web)" }}>{tag}</span>
              ))}
              {restCount > 0 && <span className="rounded-full px-3 py-1 text-sm text-neutral-500 bg-white/5">+{restCount} more</span>}
            </div>
          </section>
        )}
      </div>

      <PaywallModal isOpen={showUpgrade} onClose={() => setShowUpgrade(false)} feature="Pro Features" description="Upgrade to access LinkedIn profiles, email addresses, and AI-powered outreach generation." />
    </aside>
  );
}

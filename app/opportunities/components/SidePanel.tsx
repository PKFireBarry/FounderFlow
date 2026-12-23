"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignUpButton, useUser } from "@clerk/nextjs";
import ContactInfoGate from "../../components/ContactInfoGate";
import PaywallModal from "../../components/PaywallModal";
import { useSubscription } from "../../hooks/useSubscription";
import { deriveCompanySlug } from "../../../lib/company-slug";
import { isValidActionableUrl, isValidApplyUrl } from "../../../lib/url-validation";
import { isLockedContact } from "../../../lib/contact-sentinels";
import { ApplyIcon, BookmarkIcon, CareersIcon, ChatIcon, LinkedInIcon, LockIcon, MailIcon } from "./Icons";
import { contactName, domainOf, externalHref, faviconOf, formatResetIn, initialsOf, savePayload, type Founder, type FreeReveal } from "./founder";

interface SidePanelProps {
  founder: Founder;
  isSaved: boolean;
  anonFreePreview: boolean;
  onClose: () => void;
  onSave: (payload: any) => void;
  onOutreach: () => void;
  onSaveState?: () => void;
  // Free accounts looking at a locked listing: their daily reveal allowance.
  freeReveal?: FreeReveal | null;
}

const CTA = "flex-1 min-w-[180px] rounded-xl px-4 py-3 [@container(max-height:520px)]:py-2 text-sm font-semibold transition-all flex items-center justify-center gap-2";
const CTA_STYLE = { background: "linear-gradient(90deg, var(--wisteria), var(--lavender-web))", color: "#0f1018" };

// Contact tiles stretch to share the panel's spare height, so type and icons scale with it (cqh).
const TILE = "glass-card flex h-full min-h-[68px] w-full flex-row items-center gap-3 p-3 [@container(max-height:520px)]:min-h-[50px] [@container(max-height:520px)]:p-2 text-left transition-all [@container(min-height:780px)]:flex-col [@container(min-height:780px)]:justify-center [@container(min-height:780px)]:text-center";
const ICON_BOX = "flex flex-shrink-0 items-center justify-center rounded-xl w-[clamp(40px,6cqh,64px)] h-[clamp(40px,6cqh,64px)] [@container(max-height:520px)]:w-8 [@container(max-height:520px)]:h-8 [&>svg]:w-1/2 [&>svg]:h-1/2 [&>img]:w-1/2 [&>img]:h-1/2";

function ContactLink({ href, icon, label, detail }: { href: string; icon: React.ReactNode; label: string; detail: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={`${TILE} group hover:bg-white/[.07]`} style={{ borderTop: "2px solid var(--wisteria)", backdropFilter: "none" }}>
      <div className={`${ICON_BOX} text-[var(--lavender-web)]`} style={{ background: "linear-gradient(135deg, rgba(180,151,214,0.15), rgba(180,151,214,0.05))", border: "1px solid rgba(180,151,214,0.3)" }}>
        {icon}
      </div>
      <div className="min-w-0 flex-1 [@container(min-height:780px)]:w-full [@container(min-height:780px)]:flex-none">
        <div className="font-semibold text-white text-[clamp(14px,1.8cqh,18px)]">{label}</div>
        <div className="truncate text-neutral-400 text-[clamp(12px,1.5cqh,15px)]" title={detail}>{detail}</div>
      </div>
    </a>
  );
}

function LockedLink({ label, hint }: { label: string; hint: string }) {
  return (
    <div className="flex h-full min-h-[68px] w-full cursor-pointer flex-row items-center gap-3 rounded-xl border border-[var(--wisteria)]/30 bg-[var(--wisteria)]/10 p-3 [@container(max-height:520px)]:min-h-[50px] [@container(max-height:520px)]:p-2 text-left hover:bg-[var(--wisteria)]/20 [@container(min-height:780px)]:flex-col [@container(min-height:780px)]:justify-center [@container(min-height:780px)]:text-center">
      <LockIcon className="flex-shrink-0 w-[clamp(20px,3cqh,32px)] h-[clamp(20px,3cqh,32px)] text-[var(--wisteria)]" />
      <div>
        <div className="font-semibold text-[var(--wisteria)] text-[clamp(14px,1.8cqh,18px)]">{label}</div>
        <div className="text-neutral-400 text-[clamp(12px,1.5cqh,15px)]">{hint}</div>
      </div>
    </div>
  );
}

// The details for one listing, docked beside the list on wide screens.
export default function SidePanel({ founder, isSaved, anonFreePreview, onClose, onSave, onOutreach, onSaveState, freeReveal = null }: SidePanelProps) {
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

  // What a locked contact tile says. Free accounts can spend one of their 3
  // daily reveals here; signed-out visitors see the masked teaser, if any.
  const teaser = (kind: "linkedin" | "email") => {
    const p = founder.contactPreview;
    if (!p) return "Sign up free to view";
    if (kind === "email") return p.email ? `${p.email} · Sign up free for the full address` : "Sign up free to view";
    return p.hasLinkedIn ? "Profile on file · Sign up free to open it" : "Sign up free to view";
  };
  const locked = (label: string, kind: "linkedin" | "email") => {
    if (!isSignedIn) {
      return (
        <SignUpButton mode="modal" forceRedirectUrl="/opportunities?welcome=1">
          <button type="button" className="h-full w-full">
            <LockedLink label={label} hint={teaser(kind)} />
          </button>
        </SignUpButton>
      );
    }
    if (freeReveal && freeReveal.remaining > 0) {
      return (
        <button type="button" className="h-full w-full" onClick={freeReveal.onReveal} disabled={freeReveal.busy}>
          <LockedLink
            label={freeReveal.busy ? "Revealing…" : `Reveal ${label}`}
            hint={`${freeReveal.remaining} of ${freeReveal.limit} free reveals left today · stays unlocked`}
          />
        </button>
      );
    }
    return (
      <button type="button" className="h-full w-full" onClick={() => setShowUpgrade(true)}>
        <LockedLink
          label={label}
          hint={freeReveal ? `Free reveals used · more ${formatResetIn(freeReveal.resetsAt)}, or upgrade` : "Upgrade to view"}
        />
      </button>
    );
  };

  const contacts: React.ReactNode[] = [];
  if (hasLinkedIn) contacts.push(
    <div key="linkedin" className="min-w-0">
      <ContactInfoGate feature="LinkedIn Profiles" bypassGate={anonFreePreview && !isLockedContact(linkedinUrl)} fallback={locked("LinkedIn Profile", "linkedin")}>
        <ContactLink href={linkedinUrl!} icon={<LinkedInIcon />} label="LinkedIn Profile" detail="Connect professionally" />
      </ContactInfoGate>
    </div>
  );
  if (email) contacts.push(
    <div key="email" className="min-w-0">
      <ContactInfoGate feature="Email Addresses" bypassGate={anonFreePreview && !isLockedContact(null, email)} fallback={locked("Email Address", "email")}>
        <ContactLink href={email} icon={<MailIcon />} label="Email Address" detail={email.replace("mailto:", "")} />
      </ContactInfoGate>
    </div>
  );
  if (hasApply) contacts.push(<div key="apply" className="min-w-0"><ContactLink href={externalHref(apply_url!)} icon={<ApplyIcon />} label="Apply Now" detail={domainOf(apply_url) ?? "Direct application"} /></div>);
  if (hasCareers) contacts.push(<div key="careers" className="min-w-0"><ContactLink href={externalHref(rolesUrl!)} icon={<CareersIcon />} label="Careers Page" detail={domainOf(rolesUrl) ?? ""} /></div>);
  if (websiteDomain) contacts.push(
    <div key="website" className="min-w-0">
      <ContactLink
        href={externalHref(companyUrl!)}
        icon={<img src={`https://icons.duckduckgo.com/ip3/${websiteDomain}.ico`} alt="" className="rounded-sm" onError={(e) => { e.currentTarget.src = "/globe.svg"; }} />}
        label="Company Website"
        detail={websiteDomain}
      />
    </div>
  );

  return (
    <aside className="flex flex-col h-full min-h-0 rounded-xl overflow-hidden [container-type:size]" style={{ background: "rgba(14,15,24,.92)", border: "1px solid rgba(180,151,214,.15)" }} aria-label={`${companyName} details`}>
      <div className="h-[2px] w-full flex-shrink-0" style={{ background: "linear-gradient(90deg, var(--wisteria), var(--lavender-web), var(--wisteria))" }} />

      <div className="flex items-center gap-4 p-5 [@container(max-height:520px)]:gap-3 [@container(max-height:520px)]:px-3 [@container(max-height:520px)]:py-2 border-b border-white/6 flex-shrink-0">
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

      <div className="flex min-h-0 flex-1 flex-col gap-[clamp(16px,2.4cqh,32px)] overflow-y-auto overscroll-contain p-[clamp(20px,2.4cqh,32px)] [@container(max-height:520px)]:gap-2.5 [@container(max-height:520px)]:p-3">
        <div className="flex-shrink-0">
          <div className="flex flex-wrap items-center gap-2 mb-3 [@container(max-height:520px)]:mb-1">
            <span className="font-medium text-[clamp(14px,1.8cqh,18px)]" style={{ color: "var(--lavender-web)" }}>{role ?? "Founder"}</span>
            {published !== "N/A" && (
              <>
                <span className="text-neutral-600">·</span>
                <span className={`text-[clamp(12px,1.5cqh,15px)] ${isStale ? "text-amber-500" : "text-neutral-500"}`}>{published}</span>
              </>
            )}
            {isStale && (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap" style={{ background: "rgba(234,179,8,.15)", color: "#eab308", border: "1px solid rgba(234,179,8,.3)" }} title="This listing is over 30 days old and may no longer be open, but the contact is still worth reaching out to.">
                May be outdated
              </span>
            )}
          </div>
          {companyInfo && <p className="text-neutral-300 leading-relaxed text-[clamp(14px,1.9cqh,20px)] [@container(max-height:520px)]:line-clamp-2">{companyInfo}</p>}
        </div>

        {contacts.length > 0 && (
          <section className="flex flex-[3_0_auto] flex-col">
            <h3 className="mb-3 [@container(max-height:520px)]:mb-1.5 flex-shrink-0 font-semibold text-white text-[clamp(15px,1.9cqh,19px)]">Contact</h3>
            {/* Tiles share the height; an odd one out takes the full width */}
            <div className="grid min-h-0 flex-1 auto-rows-fr grid-cols-2 gap-3 [&>*:last-child:nth-child(odd)]:col-span-2">
              {contacts}
            </div>
          </section>
        )}

        {lookingForTags.length > 0 && (
          <section className="flex flex-[1_0_auto] flex-col">
            <h3 className="mb-3 [@container(max-height:520px)]:mb-1.5 flex-shrink-0 font-semibold text-white text-[clamp(15px,1.9cqh,19px)]">Looking For</h3>
            <div className="flex flex-1 flex-wrap content-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.02] p-4">
              {lookingForTags.map((tag, i) => (
                <span key={i} className="rounded-full px-3.5 py-1.5 font-medium text-[clamp(13px,1.8cqh,18px)]" style={{ background: "rgba(180,151,214,0.1)", border: "1px solid rgba(180,151,214,0.2)", color: "var(--lavender-web)" }}>{tag}</span>
              ))}
              {restCount > 0 && <span className="rounded-full px-3.5 py-1.5 text-neutral-500 bg-white/5 text-[clamp(13px,1.8cqh,18px)]">+{restCount} more</span>}
            </div>
          </section>
        )}
      </div>

      <div className="flex flex-shrink-0 flex-wrap gap-2.5 border-t border-white/6 p-4 [@container(max-height:520px)]:p-2">
        {!isSignedIn ? (
          <SignUpButton mode="modal" forceRedirectUrl="/opportunities?welcome=1">
            <button type="button" className={CTA} style={CTA_STYLE}><ChatIcon className="w-4 h-4" />Sign up free to generate outreach</button>
          </SignUpButton>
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
      </div>

      <PaywallModal isOpen={showUpgrade} onClose={() => setShowUpgrade(false)} feature="Pro Features" description="Upgrade to access LinkedIn profiles, email addresses, and AI-powered outreach generation." />
    </aside>
  );
}

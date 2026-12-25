"use client";

import { useState } from "react";
import Link from "next/link";
import ContactInfoGate from "../../components/ContactInfoGate";
import { deriveCompanySlug } from "../../../lib/company-slug";
import { isValidActionableUrl, isValidApplyUrl } from "../../../lib/url-validation";
import { isLockedContact } from "../../../lib/contact-sentinels";
import { ApplyIcon, BookmarkIcon, CareersIcon, ChatIcon, LinkedInIcon, LockIcon, MailIcon } from "./Icons";
import { contactName, domainOf, externalHref, faviconOf, initialsOf, savePayload, type Founder } from "./founder";

interface EntryCardProps {
  founder: Founder;
  isSaved: boolean;
  isSignedIn: boolean;
  anonFreePreview: boolean;
  onSave: (payload: any) => void;
  onCardClick: () => void;
  onOutreach: () => void;
  onSaveState?: () => void;
  dataTour?: string;
  /** The dashboard draws this same card with its own pieces in these three places. */
  headerAction?: React.ReactNode;
  actions?: React.ReactNode;
  meta?: React.ReactNode;
}

const CHIP = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors";
const LABEL = "text-[9px] font-semibold text-neutral-500 uppercase tracking-wider";

// A locked chip has no link of its own: the click falls through to the card,
// which opens the details (and spends a free preview, or offers the upgrade).
function LockedChip({ label }: { label: string }) {
  return (
    <button type="button" className={CHIP} style={{ border: "1px solid rgba(180,151,214,.2)", background: "rgba(180,151,214,.06)", color: "var(--wisteria)" }}>
      <LockIcon />
      {label}
    </button>
  );
}

function Dot({ color, label }: { color: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      className={`contact-dot${open ? " is-open" : ""}`}
      aria-label={label}
      onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
      onBlur={() => setOpen(false)}
    >
      <i style={{ background: color }} />
      <span style={{ color }}>{label}</span>
    </button>
  );
}

export default function EntryCard({
  founder, isSaved, isSignedIn, anonFreePreview, onSave, onCardClick, onOutreach, onSaveState, dataTour,
  headerAction, actions, meta,
}: EntryCardProps) {
  const { company, companyInfo, role, lookingForTags, restCount, companyUrl, rolesUrl, apply_url, linkedinUrl, emailHref, published, isStale } = founder;

  const name = contactName(founder);
  const favicon = faviconOf(founder);
  const websiteDomain = domainOf(companyUrl);
  const email = emailHref && emailHref.includes("@") ? emailHref : null;
  const hasLinkedIn = !!linkedinUrl && isValidActionableUrl(linkedinUrl);
  const hasCareers = !!rolesUrl && isValidActionableUrl(rolesUrl);
  const hasApply = !!apply_url && isValidApplyUrl(apply_url);
  const hasAnyContact = hasLinkedIn || !!email || hasCareers || !!websiteDomain;
  const tags = lookingForTags.slice(0, 2);
  const moreTags = lookingForTags.length - tags.length + restCount;
  const slug = deriveCompanySlug({ company: company ?? undefined, company_url: companyUrl ?? undefined });
  const date = published !== "N/A" ? published.split(" • ")[0] : "Unknown";

  return (
    <article
      className="glass-card cursor-pointer transition-all hover-lift group relative"
      // Twenty blurred cards cost a lot on weak devices and look the same without it.
      style={{ borderColor: "rgba(180,151,214,0.12)", backdropFilter: "none" }}
      onClick={onCardClick}
      data-tour={dataTour}
    >
      <div className="p-5 min-h-[400px] h-full flex flex-col">
        <div className="flex items-start gap-3.5 h-[80px] overflow-hidden">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-xl overflow-hidden flex-shrink-0"
            style={{ background: "linear-gradient(135deg, rgba(180,151,214,0.1), rgba(5,32,74,0.15))", border: "1px solid rgba(180,151,214,0.2)" }}
          >
            {favicon && (
              <img
                src={favicon}
                alt=""
                loading="lazy"
                className="w-7 h-7 rounded-sm"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                  const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                  if (next) next.style.display = "block";
                }}
              />
            )}
            <span className={`font-semibold text-sm text-[var(--lavender-web)] ${favicon ? "hidden" : "block"}`}>
              {initialsOf(founder)}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-semibold text-white mb-1 truncate">
              {slug ? (
                <Link
                  href={`/companies/${slug}`}
                  onClick={(e) => { e.stopPropagation(); onSaveState?.(); }}
                  className="group/companylink inline-flex items-baseline gap-1 border-b border-dashed border-white/20 hover:text-[var(--wisteria)] transition-colors"
                >
                  {company ?? "Stealth Company"}
                  <span aria-hidden="true" className="text-[0.7em] opacity-50 group-hover/companylink:opacity-100">↗</span>
                </Link>
              ) : (company ?? "Stealth Company")}
            </h3>
            {companyInfo && (
              <div className="text-xs text-neutral-400 h-10 overflow-hidden leading-relaxed">
                <div className="line-clamp-2">{companyInfo}</div>
              </div>
            )}
          </div>
          {headerAction}
        </div>

        <div className="min-h-[50px] mt-3">
          {name && (
            <>
              <span className={LABEL}>Contact</span>
              <div className="text-sm font-medium text-white truncate">{name}</div>
            </>
          )}
        </div>

        <div className="min-h-[58px] mt-3">
          <span className={LABEL}>Role</span>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {(role ?? "Founder").split(",").slice(0, 2).map((r, i) => (
              <span
                key={i}
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide max-w-full truncate"
                style={{ border: "1px solid rgba(180,151,214,.25)", background: "rgba(180,151,214,.08)", color: "var(--wisteria)" }}
              >
                {r.trim()}
              </span>
            ))}
          </div>
        </div>

        <div className="min-h-[72px] mt-3">
          {hasAnyContact && (
            <>
              <div className={`${LABEL} mb-1.5`}>Contact Info</div>
              <div className="flex flex-wrap gap-1.5">
                {hasLinkedIn && (
                  <ContactInfoGate
                    feature="LinkedIn Profiles"
                    bypassGate={anonFreePreview && !isLockedContact(linkedinUrl)}
                    fallback={<LockedChip label="LinkedIn" />}
                  >
                    <a href={linkedinUrl!} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`${CHIP} hover:bg-[#0077b5]/20`} style={{ border: "1px solid rgba(0,119,181,.3)", background: "rgba(0,119,181,.08)", color: "#5bb5e8" }}>
                      <LinkedInIcon />
                      LinkedIn
                    </a>
                  </ContactInfoGate>
                )}
                {email && (
                  <ContactInfoGate
                    feature="Email Addresses"
                    bypassGate={anonFreePreview && !isLockedContact(null, email)}
                    fallback={<LockedChip label="Email" />}
                  >
                    <a href={email} onClick={(e) => e.stopPropagation()} className={`${CHIP} hover:bg-emerald-500/20`} style={{ border: "1px solid rgba(52,211,153,.3)", background: "rgba(52,211,153,.08)", color: "#6ee7b7" }}>
                      <MailIcon />
                      Email
                    </a>
                  </ContactInfoGate>
                )}
                {hasCareers && (
                  <a href={externalHref(rolesUrl!)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`${CHIP} hover:bg-[var(--wisteria)]/20`} style={{ border: "1px solid rgba(180,151,214,.25)", background: "rgba(180,151,214,.08)", color: "var(--wisteria)" }}>
                    <CareersIcon />
                    Careers
                  </a>
                )}
                {websiteDomain && (
                  <a href={externalHref(companyUrl!)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`${CHIP} text-neutral-300 hover:bg-white/10`} style={{ border: "1px solid rgba(255,255,255,.1)", background: "rgba(255,255,255,.04)" }}>
                    <img src={`https://icons.duckduckgo.com/ip3/${websiteDomain}.ico`} alt="" loading="lazy" className="h-3 w-3 rounded-sm" onError={(e) => { e.currentTarget.src = "/globe.svg"; }} />
                    Website
                  </a>
                )}
              </div>
            </>
          )}
        </div>

        <div className="min-h-[50px] mt-3">
          {tags.length > 0 && (
            <>
              <div className={`${LABEL} mb-1.5`}>Looking for</div>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag, i) => (
                  <span key={i} title={tag} className="inline-block max-w-full truncate rounded-full px-2 py-0.5 text-[10px] font-medium leading-tight" style={{ background: "rgba(225,226,239,0.08)", border: "1px solid rgba(225,226,239,0.12)", color: "var(--lavender-web)" }}>
                    {tag}
                  </span>
                ))}
                {moreTags > 0 && (
                  <span className="inline-block rounded-full px-2 py-0.5 text-[10px] font-medium leading-tight text-neutral-500 whitespace-nowrap" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
                    +{moreTags} more
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="flex-1" />

        {actions ?? ((isSignedIn || hasApply) && (
          <div className="card-actions flex justify-center gap-2 py-2">
            {isSignedIn && (
              <>
                <button
                  type="button"
                  data-tour="tour-save-button"
                  aria-pressed={isSaved}
                  onClick={(e) => { e.stopPropagation(); onSave(savePayload(founder)); }}
                  className="card-action"
                  style={{ background: isSaved ? "rgba(180,151,214,.15)" : "rgba(255,255,255,.1)", border: `1px solid ${isSaved ? "rgba(180,151,214,.3)" : "rgba(255,255,255,.15)"}`, color: isSaved ? "var(--wisteria)" : "#fff" }}
                >
                  <BookmarkIcon filled={isSaved} />
                  {isSaved ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onOutreach(); }}
                  className="card-action"
                  style={{ background: "linear-gradient(90deg, var(--wisteria), var(--lavender-web))", color: "#0f1018" }}
                >
                  <ChatIcon />
                  Outreach
                </button>
              </>
            )}
            {hasApply && (
              <a
                href={externalHref(apply_url!)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="card-action"
                style={{ background: "rgba(52,211,153,.1)", border: "1px solid rgba(52,211,153,.25)", color: "#6ee7b7" }}
              >
                <ApplyIcon className="h-3.5 w-3.5" />
                Apply
              </a>
            )}
          </div>
        ))}

        <div className="border-t border-white/6 pt-3">
          {meta}
          <div className="flex items-center justify-between text-xs text-neutral-500">
            <div className="flex flex-col" style={isStale ? { color: "#eab308" } : undefined}>
              <span className="text-[9px] font-semibold uppercase tracking-wider mb-0.5">
                {isStale ? "Published · 30+ days ago" : "Published"}
              </span>
              <span className={isStale ? "" : "text-neutral-400"}>{date}</span>
            </div>
            <div className="flex items-center">
              {hasLinkedIn && <Dot color="#0077b5" label="LinkedIn" />}
              {email && <Dot color="#34d399" label="Email" />}
              {websiteDomain && <Dot color="#a3a3a3" label="Website" />}
              {hasApply && <Dot color="#b497d6" label="Apply" />}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

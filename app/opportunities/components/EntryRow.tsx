"use client";

import { isValidActionableUrl, isValidApplyUrl } from "../../../lib/url-validation";
import { LinkedInIcon, MailIcon } from "./Icons";
import { ageLong, ageShort, contactName, externalHref, faviconOf, initialsOf, type Founder } from "./founder";

interface EntryRowProps {
  founder: Founder;
  selected: boolean;
  /** True while the side panel is open and the list has less room. */
  compact: boolean;
  onOpen: () => void;
}

function reach(f: Founder) {
  return {
    email: !!f.emailHref && f.emailHref.includes("@"),
    linkedin: !!f.linkedinUrl && isValidActionableUrl(f.linkedinUrl),
    apply: f.apply_url && isValidApplyUrl(f.apply_url) ? externalHref(f.apply_url) : null,
    site: f.companyUrl && isValidActionableUrl(f.companyUrl) ? externalHref(f.companyUrl) : null,
  };
}

function openOnKey(onOpen: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      onOpen();
    }
  };
}

export function ListHeader({ compact }: { compact: boolean }) {
  return (
    <div className="hidden md:flex items-center gap-3 px-3.5 h-10 text-[10px] font-semibold uppercase tracking-wider text-neutral-500 border-b border-white/6">
      <div className={`${compact ? "w-[170px]" : "w-[190px] xl:w-[210px]"} flex-shrink-0`}>Company</div>
      {!compact && <div className="hidden 2xl:block flex-1 min-w-0">What they do</div>}
      <div className={compact ? "flex-1 min-w-0" : "flex-1 2xl:flex-none 2xl:w-[300px] min-w-0"}>Hiring for</div>
      <div className={`${compact ? "hidden xl:block w-[130px]" : "w-[150px]"} flex-shrink-0`}>Contact</div>
      {compact ? (
        <div className="w-[44px] flex-shrink-0" />
      ) : (
        <>
          <div className="w-[44px] flex-shrink-0">Email</div>
          <div className="w-[60px] flex-shrink-0">LinkedIn</div>
          <div className="w-[64px] flex-shrink-0">Apply</div>
        </>
      )}
      <div className="w-[44px] flex-shrink-0 text-right">Posted</div>
    </div>
  );
}

export default function EntryRow({ founder, selected, compact, onOpen }: EntryRowProps) {
  const { company, companyInfo, role, lookingForTags, daysOld, isStale } = founder;
  const { email, linkedin, apply } = reach(founder);
  const name = contactName(founder);
  const favicon = faviconOf(founder);
  const hiring = lookingForTags.join(", ");
  const companyName = company ?? "Stealth Company";
  const firstRole = (role ?? "Founder").split(",")[0].trim();

  return (
    <div
      role="button"
      tabIndex={0}
      aria-current={selected || undefined}
      onClick={onOpen}
      onKeyDown={openOnKey(onOpen)}
      className={`list-row hidden md:flex items-center gap-3 px-3.5 h-[52px] cursor-pointer text-[13px] ${selected ? "is-selected" : ""}`}
    >
      <div className={`${compact ? "w-[170px]" : "w-[190px] xl:w-[210px]"} flex-shrink-0 flex items-center gap-2.5 min-w-0`}>
        <div className="flex h-7 w-7 items-center justify-center rounded-lg overflow-hidden flex-shrink-0" style={{ background: "linear-gradient(135deg, rgba(180,151,214,0.1), rgba(5,32,74,0.15))", border: "1px solid rgba(180,151,214,0.15)" }}>
          {favicon && (
            <img
              src={favicon}
              alt=""
              loading="lazy"
              className="w-4 h-4 rounded-sm"
              onError={(e) => {
                e.currentTarget.style.display = "none";
                const next = e.currentTarget.nextElementSibling as HTMLElement | null;
                if (next) next.style.display = "block";
              }}
            />
          )}
          <span className={`font-semibold text-[10px] text-[var(--lavender-web)] ${favicon ? "hidden" : "block"}`}>{initialsOf(founder)}</span>
        </div>
        <span className="truncate font-semibold text-white" title={companyName}>{companyName}</span>
      </div>
      {!compact && <div className="hidden 2xl:block flex-1 min-w-0 truncate text-neutral-400" title={companyInfo ?? ""}>{companyInfo}</div>}
      <div className={`${compact ? "flex-1" : "flex-1 2xl:flex-none 2xl:w-[300px]"} min-w-0 truncate text-neutral-200`} title={hiring}>{hiring}</div>
      <div className={`${compact ? "hidden xl:block w-[130px]" : "w-[150px]"} flex-shrink-0 min-w-0 leading-tight`}>
        {name && (
          <>
            <div className="truncate text-neutral-200">{name}</div>
            <div className="truncate text-[11px] text-neutral-500">{firstRole}</div>
          </>
        )}
      </div>
      {compact ? (
        <div className="w-[44px] flex-shrink-0 flex items-center gap-1.5">
          {email && <MailIcon className="h-4 w-4 text-green-400" />}
          {linkedin && <LinkedInIcon className="h-4 w-4 text-[#0a84d6]" />}
        </div>
      ) : (
        <>
          <div className="w-[44px] flex-shrink-0">{email && <span title="Email"><MailIcon className="h-4 w-4 text-green-400" /></span>}</div>
          <div className="w-[60px] flex-shrink-0">{linkedin && <span title="LinkedIn"><LinkedInIcon className="h-4 w-4 text-[#0a84d6]" /></span>}</div>
          <div className="w-[64px] flex-shrink-0">
            {apply && (
              <a href={apply} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="rounded-md border border-green-500/30 bg-green-500/10 px-2 py-1 text-xs font-medium text-green-400 hover:bg-green-500/20 whitespace-nowrap">
                Apply ↗
              </a>
            )}
          </div>
        </>
      )}
      <div className={`w-[44px] flex-shrink-0 text-right text-[11px] ${isStale ? "text-amber-500" : "text-neutral-500"}`}>{ageShort(daysOld)}</div>
    </div>
  );
}

export function PhoneRow({ founder, onOpen }: { founder: Founder; onOpen: () => void }) {
  const { company, role, lookingForTags, isStale } = founder;
  const { email, linkedin, apply, site } = reach(founder);
  const name = contactName(founder);
  const link = apply ?? site;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={openOnKey(onOpen)}
      className="md:hidden block cursor-pointer px-2.5 py-3 border-b border-white/10"
      style={{ borderLeft: `3px solid ${isStale ? "#525252" : "#4ade80"}` }}
    >
      <div className={`flex justify-between gap-2 text-[15px] font-semibold ${isStale ? "text-neutral-400" : "text-white"}`}>
        <span className="truncate">{company ?? "Stealth Company"}</span>
        <span className={`text-xs font-normal whitespace-nowrap ${isStale ? "text-neutral-400" : "text-green-400"}`}>{ageLong(founder)}</span>
      </div>
      {lookingForTags.length > 0 && (
        <div className={`mt-1.5 text-[13px] truncate ${isStale ? "text-neutral-400" : "text-[#cfd0de]"}`}>{lookingForTags.join(", ")}</div>
      )}
      <div className="mt-1.5 text-xs text-neutral-400 truncate">
        {name ? `Contact: ${name} · ${(role ?? "Founder").split(",")[0].trim()}` : "Name not listed"}
      </div>
      <div className="mt-2 flex items-center gap-3 text-xs text-neutral-500">
        <span className={`flex items-center gap-1.5 whitespace-nowrap ${email ? "text-green-400" : ""}`}>
          <MailIcon className="h-3.5 w-3.5" />
          {email ? "Email" : "No email"}
        </span>
        <span className={`flex items-center gap-1.5 whitespace-nowrap ${linkedin ? "text-green-400" : ""}`}>
          <LinkedInIcon className="h-3.5 w-3.5" />
          {linkedin ? "LinkedIn" : "None"}
        </span>
        <span className="flex-1" />
        {(email || linkedin) && (
          <span className="rounded-lg border border-[var(--wisteria)]/30 bg-[var(--wisteria)]/10 px-3 py-1 text-xs font-medium text-white">Contact</span>
        )}
        {link && (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`rounded-lg border px-3 py-1 text-xs font-medium whitespace-nowrap ${apply ? "border-green-500/30 bg-green-500/10 text-green-400" : "border-white/10 bg-white/5 text-neutral-200"}`}
          >
            {apply ? "Apply ↗" : "Site ↗"}
          </a>
        )}
      </div>
    </div>
  );
}

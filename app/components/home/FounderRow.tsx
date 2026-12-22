import { isValidActionableUrl } from '@/lib/url-validation';
import { getAvatarInfo, isNAValue, getCompanyDisplayName } from './helpers';
import type { Founder } from './types';

interface Props {
  founders: Founder[];
  isLoading: boolean;
  onSelect: (founder: Founder) => void;
}

// Phone and tablet version of the founder cards.
export default function FounderRow({ founders, isLoading, onSelect }: Props) {
  return (
    <div className="lg:hidden mt-10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-neutral-500 mb-4 text-center">
        This week&apos;s founders looking to fill roles
      </p>
      {!isLoading && founders.length > 0 && (
        <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory -mx-4 px-4" style={{ scrollbarWidth: 'none' }}>
          {founders.map((founder) => {
            const avatarInfo = getAvatarInfo(founder.name, founder.company, founder.company_url, founder.url);
            return (
              <div
                key={founder.id}
                className="snap-center flex-shrink-0 w-[280px] glass-card rounded-2xl p-5 cursor-pointer"
                onClick={() => onSelect(founder)}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="card-initials flex h-9 w-9 items-center justify-center rounded-lg overflow-hidden flex-shrink-0" style={{ background: 'rgba(5,32,74,.20)', color: 'var(--lavender-web)', border: '1px solid var(--oxford-blue)' }}>
                    {avatarInfo.faviconUrl ? (
                      <img src={avatarInfo.faviconUrl} alt="" className="w-7 h-7 rounded-sm" loading="lazy" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; const next = e.currentTarget.nextElementSibling as HTMLElement; if (next) next.style.display = 'block'; }} />
                    ) : null}
                    <span className={`font-semibold text-xs ${avatarInfo.faviconUrl ? 'hidden' : 'block'}`}>{avatarInfo.initials}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-white truncate">{getCompanyDisplayName(founder.company)}</h3>
                    <div className="text-xs text-neutral-400 line-clamp-2 mt-0.5">
                      {founder.company_info && typeof founder.company_info === 'string' ? (founder.company_info.length > 60 ? `${founder.company_info.substring(0, 60)}...` : founder.company_info) : 'Technology company'}
                    </div>
                  </div>
                </div>
                <div className="text-xs text-white font-medium mb-2">{(!founder.name || founder.name === 'Unknown' || founder.name === 'N/A') ? 'Unknown' : founder.name}</div>

                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ border: '1px solid rgba(180,151,214,.3)', background: 'rgba(180,151,214,.12)', color: 'var(--wisteria)' }}>
                    {founder.role && !['N/A', 'NA', 'n/a', 'na', 'Unknown', 'unknown'].includes(founder.role) ? founder.role : 'Founder'}
                  </span>

                  <div className="flex items-center gap-2">
                    {founder.linkedinurl && isValidActionableUrl(founder.linkedinurl) && !isNAValue(founder.linkedinurl) && <div className="w-1.5 h-1.5 rounded-full bg-[#0077b5]"></div>}
                    {founder.email && !isNAValue(founder.email) && <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"></div>}
                    {((founder.company_url && !isNAValue(founder.company_url) && isValidActionableUrl(founder.company_url)) || (founder.url && !isNAValue(founder.url) && isValidActionableUrl(founder.url))) && <div className="w-1.5 h-1.5 rounded-full bg-neutral-400"></div>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

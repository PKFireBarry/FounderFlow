export const getDomainFromUrl = (input?: string): string | null => {
  if (!input) return null;
  let str = input.trim();
  if (str.toLowerCase().startsWith('mailto:')) {
    const email = str.slice(7);
    const parts = email.split('@');
    return parts[1] ? parts[1].toLowerCase() : null;
  }
  if (str.includes('@') && !/^https?:\/\//i.test(str)) {
    const parts = str.split('@');
    return parts[1] ? parts[1].toLowerCase() : null;
  }
  try {
    if (!/^https?:\/\//i.test(str)) {
      str = `https://${str}`;
    }
    const u = new URL(str);
    return u.hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    const host = str.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0];
    return host ? host.toLowerCase() : null;
  }
};

export const getAvatarInfo = (name?: string, company?: string, companyUrl?: string, url?: string) => {
  const websiteUrl = companyUrl || url;
  let faviconUrl = null;
  if (websiteUrl) {
    const domain = getDomainFromUrl(websiteUrl);
    if (domain) {
      faviconUrl = `https://icons.duckduckgo.com/ip3/${domain}.ico`;
    }
  }
  let initials = 'UN';
  if (name) {
    const parts = name.split(' ');
    initials = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
  } else if (company) {
    const parts = company.split(' ');
    initials = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
  }
  return { faviconUrl, initials, displayName: name || company || 'Unknown' };
};

export const isNAValue = (value: string | undefined | null): boolean => {
  if (!value || typeof value !== 'string') return true;
  const normalized = value.trim().toLowerCase();
  return normalized === '' || normalized === 'na' || normalized === 'n/a' || normalized === 'unknown' || normalized === 'unknown company' || normalized === 'null' || normalized === 'undefined' || normalized === 'none';
};

export const getCompanyDisplayName = (company: string | undefined | null): string => {
  return isNAValue(company) ? 'Stealth Company' : company!;
};

export const formatPublishedDate = (publishedStr: string) => {
  if (!publishedStr || publishedStr === 'N/A' || publishedStr === 'Unknown') return 'Recently';
  try {
    const publishedDate = new Date(publishedStr);
    if (isNaN(publishedDate.getTime())) return 'Recently';
    const now = new Date();
    const diffDays = Math.ceil(Math.abs(now.getTime() - publishedDate.getTime()) / (1000 * 60 * 60 * 24));
    const dateStr = publishedDate.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    const timeAgo = diffDays === 1 ? '1 day ago' : diffDays < 7 ? `${diffDays} days ago` : diffDays < 30 ? `${Math.ceil(diffDays / 7)} weeks ago` : diffDays < 365 ? `${Math.ceil(diffDays / 30)} months ago` : `${Math.ceil(diffDays / 365)} years ago`;
    return `${dateStr} • ${timeAgo}`;
  } catch { return 'Recently'; }
};

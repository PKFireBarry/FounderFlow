// The two category filters on /companies. The database has no category fields, so
// both are plain word matches: role types on what each listing says it is looking
// for, company kinds on the company's own description. Text that matches nothing
// gets no category rather than a guess.

interface Category {
  id: string;
  label: string;
  words: RegExp;
}

export const ROLE_TYPES: Category[] = [
  { id: 'eng', label: 'Engineering', words: /\b(engineers?|engineering|developers?|programmers?|full[\s-]?stack|front[\s-]?end|back[\s-]?end|devops|swe|sre|cto|tech(nical)? (co[\s-]?founders?|leads?))\b/i },
  { id: 'data', label: 'Data & AI', words: /\b(data (scien|engineer|analy)\w*|machine learning|ml|ai[\s/-]+(ml|engineer|research|scien)\w*|research (engineer|scientist)s?|computer vision)\b/i },
  { id: 'product', label: 'Product', words: /\b(product (managers?|management|leads?|owners?)|(head|vp|director) of product|founding pm|pms?|cpo)\b/i },
  { id: 'design', label: 'Design', words: /\b(design(ers?)?|ux|ui)\b/i },
  { id: 'sales', label: 'Sales & partnerships', words: /\b(sales\w*|account executives?|aes?|sdrs?|bdrs?|business development|biz ?dev|gtm|go[\s-]to[\s-]market|cro|partnerships?)\b/i },
  { id: 'mkt', label: 'Marketing & growth', words: /\b(market(ing|ers?)|growth|content|social media|community|seo|cmo|copywriters?)\b/i },
  { id: 'ops', label: 'Operations', words: /\b(operations?|ops|chief of staff|(project|program|office) managers?|executive assistants?|coo|supply chain)\b/i },
  { id: 'cx', label: 'Customer success', words: /\b(customer (success|support|experience|service)|csms?|account managers?)\b/i },
  { id: 'people', label: 'People, finance & legal', words: /\b(recruit(ers?|ing|ment)|hr|human resources|people ops|finance|account(ants?|ing)|cfo|counsel|legal)\b/i },
  { id: 'cofounder', label: 'Co-founder', words: /\bco[\s-]?founders?\b/i },
];

export const COMPANY_KINDS: Category[] = [
  { id: 'ai', label: 'AI', words: /(^|[^.\w])(ai|artificial intelligence|machine learning|llms?|generative|agentic)\b/i },
  { id: 'health', label: 'Health', words: /\b(health\w*|medical|medicine|patients?|clinics?|clinical|clinicians?|hospitals?|doctors?|wellness|therap(y|ies|ists?))\b/i },
  { id: 'bio', label: 'Biotech', words: /\b(biotech\w*|biolog\w*|biopharma\w*|pharma\w*|drug discovery|life sciences?|genom\w*|therapeutics?)\b/i },
  { id: 'fin', label: 'Finance', words: /\b(fintech|financ\w*|bank(s|ing)?|payments?|lending|loans?|insur\w*|invest(ing|ments?|ors?)|accounting|payroll|trading|wealth)\b/i },
  { id: 'crypto', label: 'Crypto', words: /\b(crypto\w*|blockchains?|web3|defi|nfts?|stablecoins?|on-?chain)\b/i },
  { id: 'dev', label: 'Developer tools', words: /\b(developers?|dev ?tools?|apis?|sdks?|open[\s-]source|devops|observability|cloud infrastructure)\b/i },
  { id: 'sec', label: 'Security', words: /\b(cyber\w*|security|fraud)\b/i },
  { id: 'climate', label: 'Climate & energy', words: /\b(climate|energy|carbon|solar|batter(y|ies)|sustainab\w*|renewables?|emissions?|electric vehicles?)\b/i },
  { id: 'edu', label: 'Education', words: /\b(education\w*|edtech|students?|teachers?|schools?|tutor\w*|learners?|classrooms?|universit(y|ies))\b/i },
  { id: 'shop', label: 'Commerce & retail', words: /\b(e-?commerce|retail(ers?)?|shopping|shoppers?|marketplaces?|merchants?|fashion|apparel|beauty|shopify)\b/i },
  { id: 'hw', label: 'Robotics & hardware', words: /\b(robot\w*|hardware|drones?|aerospace|satellites?|semiconductors?|manufactur\w*|autonomous vehicles?|defense|sensors?)\b/i },
  { id: 'home', label: 'Real estate & construction', words: /\b(real[\s-]estate|proptech|construction|housing|landlords?|tenants?|renters?|mortgages?|property (manage\w*|owners?))\b/i },
  { id: 'media', label: 'Media & games', words: /\b(media|creators?|gam(es?|ing|ers?)|music|video|entertainment|podcasts?|sports?|streaming|film)\b/i },
  { id: 'food', label: 'Food & farming', words: /\b(food|restaurants?|grocer(y|ies)|meals?|agricultur\w*|agtech|farm(s|ers?|ing)?|beverages?)\b/i },
  { id: 'move', label: 'Travel & logistics', words: /\b(travel\w*|hotels?|logistics|freight|shipping|supply chains?|trucking|warehouses?|fleets?)\b/i },
  { id: 'hr', label: 'Recruiting & HR', words: /\b(recruit(ers?|ing|ment)|hr|workforce|job seekers?|talent)\b/i },
  { id: 'law', label: 'Legal', words: /\b(legal\w*|law firms?|lawyers?|attorneys?|compliance)\b/i },
  { id: 'gtm', label: 'Sales & marketing tools', words: /\b(marketing|sales (teams?|reps?|automation)|crm|advertis\w*|customer (support|service))\b/i },
];

export function matchCategories(categories: Category[], text: string): string[] {
  return categories.filter((c) => c.words.test(text)).map((c) => c.id);
}

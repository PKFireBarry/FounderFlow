// The demo's directory. Every company and person here is made up. Web and email
// addresses end in .example, which can never belong to anyone, and the LinkedIn
// addresses are not real profiles.
import { DAY } from './persona';

// name | what they do | looking for | contact | their role | e(mail) l(inkedin) a(pply) | days old
const ROWS = `
Quillhaven|Writes first drafts of grant applications for small charities (Remote)|founding engineer, full stack|Imani Brookfield|Co-founder & CEO|ela|0
Tarnwick Robotics|Warehouse robots that restock shelves overnight (Denver)|robotics engineer, mechanical engineer|Otis Farrowdale|Founder|la|0
Mossfern Health|Helps clinics call patients back after a missed visit|product designer, backend engineer|Leonie Ashgrove|Co-founder|el|1
Pebbleroute|Plans delivery routes for local flower shops|founding engineer|Caspian Holloway|Founder & CEO|e|1
Larkspindle|AI tutor that explains maths one step at a time to students|machine learning engineer, content marketer|Yara Winterbourne|CTO|l|2
Copperkite Energy|Tracks battery health for solar farms (Austin)|data scientist, software engineer|Bram Oakhollow|Founder|ela|2
Dovetail Orchard|Marketplace where farms sell surplus fruit to restaurants|growth marketer, account executive|Selma Riverstone|CEO|la|3
Hollowbrook Pay|Payroll for seasonal workers|full stack engineer, product manager|Theo Marchbank|Co-founder & CTO|el|3
Fennelworks|Meal plans for school kitchens (Chicago)|founding designer|Odette Larkfield|Founder|l|4
Brambleway Legal|Reads leases and flags unusual clauses for tenants|ai engineer, legal counsel|Rufus Pennycote|Co-founder|ela|4
Saltmarsh Studio|Podcast editing tools for creators|frontend engineer, community manager|Mireille Stonecroft|Founder|e|5
Windlass Freight|Finds empty truck space for small shippers|operations manager, sales development representative|Hugo Tanglewood|CEO|la|5
Emberlatch|Smart locks for holiday rentals|embedded engineer|Priyanka Dalemoor|Co-founder|l|6
Nettlecombe|Security checks for small open source projects|security engineer, devops engineer|Anselm Greywater|Founder & CTO|el|7
Thistledown Travel|Books quiet hotels for business travel|product manager|Beatrix Fallowfield|Founder|la|8
Ironbark Labs|Sensors that spot leaks in old buildings|hardware engineer, sales engineer|Kofi Underhill|CEO|ela|9
Juniper Tally|Bookkeeping for food trucks|founding engineer, customer success|Wren Castlemoor|Founder|e|10
Oxbow Learning|Practice exams for trade apprentices|full stack engineer|Lucien Harrowgate|Co-founder|l|11
Pinwheel Post|Weekly newsletters written by local reporters|chief of staff, content marketer|Tamsin Elderwick|Editor & founder|el|12
Grovestone|Planning permits for home builders (Seattle)|backend engineer|Silas Moorcroft|Founder|la|13
Velvet Anchor|Resale of designer furniture|product designer, growth marketer|Noor Wetherby|CEO|e|14
Kestrel Dynamics|Drone surveys for bridges and dams|computer vision engineer, robotics engineer|Edda Thornquist|CTO|ela|15
Snowmelt Water|Forecasts river levels for farmers|data engineer|Jonah Applecross|Founder|l|16
Hearthside Care|Matches families with home care workers|operations manager, recruiter|Marigold Finch-Vale|Co-founder & CEO|el|17
Lanternfish|Search for internal company documents|ai engineer, full stack engineer|Dmitri Rookwood|Founder|la|18
Barleymow|Inventory for small breweries|account executive|Agnes Millbrook|Founder|e|20
Skylark Audio|Live captions for concerts and theatre|machine learning engineer|Idris Coldwell|Co-founder|l|21
Tideglass|Insurance quotes for boat owners|full stack engineer, product manager|Freya Longacre|CEO|ela|23
Marrowfield Bio|Finds enzymes that break down packaging|research scientist|Cassius Whitlow|Founder & CSO|el|25
Rookery Games|Cosy puzzle games for train rides|game designer, frontend engineer|Philippa Dunmere|Founder|la|27
Applegarth|Hiring kits for first-time managers|founding marketer|Mateus Birchall|CEO|e|29
Cinderpath|Fitness plans for people with desk jobs|mobile engineer|Rosalind Hartnoll|Founder|l|33
Wickerbridge|Shared offices for rural towns|operations manager, community manager|Ezra Sandhurst|Co-founder|la|36
Plumbline Tools|Quotes and invoices for plumbers|full stack engineer, customer success|Ottoline Ravensworth|Founder|el|40
Featherstone Data|Cleans up survey results for researchers|data scientist, backend engineer|Callum Westerdale|CTO|l|45
Mapletide|Online courses for nurses|product manager, content marketer|Zadie Fernhollow|CEO|e|52
Stonepine|Carbon reports for mid-size factories|software engineer, account executive|Viggo Nightingale|Founder|ela|60
Rushlight|Lighting design for community theatres|co-founder|Ines Carrowmore|Founder|l|71
Greyfriar Security|Fraud alerts for online shops|devops engineer, backend engineer|Basil Thackeray-Moss|Co-founder|el|85
Honeydew Kids|Screen time that teaches spelling|product designer|Lottie Everglade|Founder & CEO|la|100
Coalbrook|Second-hand industrial equipment|sales development representative|Percy Holmfirth|Founder|e|140
Whinberry|Recipe costing for bakeries|full stack engineer|Annika Sorrel|Founder|l|210
`;

const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

export type Listing = Record<string, unknown> & { id: string; daysOld: number };

function build(): Listing[] {
  const today = Math.floor(Date.now() / DAY) * DAY + 9 * 3_600_000;
  const rows: Listing[] = ROWS.trim().split('\n').map((line, i) => {
    const [company, company_info, looking_for, name, role, has, age] = line.split('|');
    const site = `${slugOf(company)}.example`;
    const daysOld = Number(age);
    const when = today - daysOld * DAY;
    return {
      id: `demoListing${String(i + 1).padStart(3, '0')}`,
      daysOld,
      company,
      company_info,
      looking_for,
      name,
      role,
      email: has.includes('e') ? `${name.split(' ')[0].toLowerCase()}@${site}` : 'N/A',
      linkedinurl: has.includes('l') ? `https://www.linkedin.com/in/founderflow-demo-${slugOf(name)}` : 'N/A',
      company_url: `https://${site}`,
      apply_url: has.includes('a') ? `https://${site}/apply` : 'N/A',
      url: 'N/A',
      // The real directory holds both timestamps and plain text dates.
      published: i % 7 === 3 ? new Date(when).toISOString().slice(0, 10) : { __ts: when },
    };
  });

  const extra = (from: number, id: string, change: Record<string, unknown>, daysOld: number) => {
    rows.push({ ...rows[from], id, ...change, daysOld, published: { __ts: today - daysOld * DAY } });
  };
  // Companies that have posted more than once, and thin listings like the real ones.
  extra(0, 'demoListing101', { looking_for: 'growth marketer', name: 'Imani Brookfield' }, 48);
  extra(0, 'demoListing102', { looking_for: 'operations manager', name: 'Desmond Achterberg', role: 'Head of Operations', email: 'N/A', linkedinurl: 'https://www.linkedin.com/in/founderflow-demo-desmond' }, 90);
  extra(5, 'demoListing103', { looking_for: 'account executive' }, 75);
  extra(1, 'demoListing104', {
    company: 'Stealth', company_info: 'N/A', looking_for: 'founding engineer, product designer', name: 'Unknown',
    company_url: 'N/A', email: 'N/A', apply_url: 'N/A', linkedinurl: 'https://www.linkedin.com/in/founderflow-demo-stealth',
  }, 2);
  return rows;
}

export const LISTINGS = build();
export const listing = (id: string) => LISTINGS.find((l) => l.id === id);

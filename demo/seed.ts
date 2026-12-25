// What the made-up accounts start with. Dates are { __ts: demo time in ms }.
import { DAY, USERS, type Persona } from './persona';
import { listing } from './listings';
import { EMAIL_SENTINEL, LINKEDIN_SENTINEL } from '@/lib/contact-sentinels';

type Data = Record<string, unknown>;

const RESUME =
  'Made-up resume. Full-stack developer with four years building web apps in TypeScript, React and Node. ' +
  'Built a booking tool used by 40 small clinics and cut its page load time in half. ' +
  'Ran weekly calls with customers and shipped what they asked for. Looking for an early team.';

/** A saved copy of a listing, as the directory's Save button makes it. */
function saved(userId: string, jobId: string, at: number, locked: boolean): Data {
  const { daysOld: _daysOld, ...copy } = listing(jobId)!;
  if (locked) {
    if (String(copy.email).includes('@')) copy.email = EMAIL_SENTINEL;
    if (String(copy.linkedinurl).startsWith('http')) copy.linkedinurl = LINKEDIN_SENTINEL;
  }
  return { ...copy, userId, jobId, savedAt: { __ts: at } };
}

type Channel = 'email' | 'linkedin';

/** A message on the outreach board, sent `days` before the demo began. */
function message(userId: string, jobId: string, channel: Channel, stage: string, sent: number, type = 'job'): Data {
  const to = listing(jobId)!;
  const first = String(to.name).split(' ')[0];
  const wants = String(to.looking_for).split(',')[0];
  const ts = { __ts: sent };
  return {
    ownerUserId: userId,
    contactId: null,
    founderName: to.name,
    company: to.company,
    linkedinUrl: channel === 'linkedin' ? to.linkedinurl : '',
    email: channel === 'email' ? to.email : '',
    messageType: channel,
    outreachType: type,
    generatedMessage:
      channel === 'email'
        ? `Subject: ${wants} at ${to.company}\n\nHi ${first},\n\nI saw ${to.company} is looking for a ${wants}. I spent four years building web apps for small clinics, and the last one cut page load time in half.\n\nCould we talk for 15 minutes this week?\n\nThanks`
        : `Hi ${first}, saw you're looking for a ${wants} at ${to.company}. I've built web apps for small clinics for four years. Open to a quick chat?`,
    stage,
    createdAt: ts,
    updatedAt: ts,
    last_interaction_date: ts,
  };
}

const profile = (userId: string, start: number): Data => ({
  userId, resumeText: RESUME, goals: 'Join a small team early and own a product area.', updatedAt: { __ts: start - 20 * DAY },
});

export function seed({ start }: Persona): Record<string, Data> {
  const ago = (days: number) => start - days * DAY;
  const { free, pro } = USERS;
  const docs: Record<string, Data> = {
    // A trial link, to try /trial/demo-trial-link with the free account.
    'trial_tokens/demo-trial-link': { durationDays: 30, linkExpiresAt: { __ts: ago(-365) }, redeemedBy: null },

    // Free: the 7-day trial ended long ago. One contact was revealed before today.
    [`user_subscriptions/${free.id}`]: {
      status: 'trialing', plan: 'trial', expiresAt: { __ts: ago(53) }, stripeCustomerId: null,
      stripeSubscriptionId: `trial_auto_${free.id}`, grantedBy: 'auto_signup', onboardingStatus: 'completed',
    },
    [`user_profiles/${free.id}`]: profile(free.id, start),
    [`user_reveals/${free.id}`]: { unlocked: ['demoListing004'], windowIds: ['demoListing004'], windowStart: { __ts: ago(5) } },
    'saved_jobs/freeSaved1': saved(free.id, 'demoListing004', ago(5), false),
    'saved_jobs/freeSaved2': saved(free.id, 'demoListing001', ago(1), true),
    'saved_jobs/freeSaved3': saved(free.id, 'demoListing007', ago(2), true),

    // Pro: pays monthly, has reminders on, and conversations at every stage.
    [`user_subscriptions/${pro.id}`]: {
      status: 'active', plan: 'month', priceId: 'price_demo', expiresAt: { __ts: ago(-18) },
      currentPeriodStart: { __ts: ago(12) }, currentPeriodEnd: { __ts: ago(-18) },
      stripeCustomerId: `cus_demo_${pro.id}`, stripeSubscriptionId: `sub_demo_${ago(12).toString(36)}`,
      onboardingStatus: 'completed',
    },
    [`user_profiles/${pro.id}`]: profile(pro.id, start),
    [`notification_settings/${pro.id}`]: { enabled: true },
  };

  const proSaved = ['001', '003', '006', '010', '014', '016', '002', '011', '020'];
  proSaved.forEach((n, i) => {
    docs[`saved_jobs/proSaved${i + 1}`] = saved(pro.id, `demoListing${n}`, ago(i * 2 + 1), false);
  });

  const sent: [string, Channel, string, number, string?][] = [
    ['001', 'email', 'sent', 2], // not due yet
    ['003', 'email', 'sent', 9], // follow-up due
    ['006', 'email', 'sent', 40], // written to twice: one card, one reminder
    ['006', 'email', 'sent', 30], // long silence: "were you ghosted?"
    ['010', 'email', 'responded', 6],
    ['014', 'email', 'in_talks', 14, 'collaboration'],
    ['016', 'email', 'interviewing', 21],
    ['011', 'email', 'rejected', 25],
    ['002', 'linkedin', 'sent', 4], // follow-up due
    ['012', 'linkedin', 'sent', 1], // not due yet
    ['020', 'linkedin', 'connected', 11, 'friendship'],
    ['007', 'linkedin', 'responded', 5],
  ];
  sent.forEach(([n, channel, stage, days, type], i) => {
    docs[`outreach_records/proMessage${i + 1}`] = message(pro.id, `demoListing${n}`, channel, stage, ago(days), type);
  });
  return docs;
}

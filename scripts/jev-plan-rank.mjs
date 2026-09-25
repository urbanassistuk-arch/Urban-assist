// One-off planning aid: score open work items with TypeSafe System One (Jev).
// Sends work-item descriptions only - no customer data, no dietary/health text.
// Composition (tiers, weights) stays in code; the model supplies only the judgments.
const KEY = process.env.TYPESAFE_API_KEY;
if (!KEY) {
  console.error('TYPESAFE_API_KEY not set');
  process.exit(1);
}

const HARM = [
  'No customer is affected at all; this is internal engineering hygiene.',
  'A customer could see something cosmetic or stale, with no effect on their money, safety or decision.',
  'A customer could be misinformed in a way that changes a purchase decision, or shown data that is wrong.',
  'A customer could be misled about safety or vetting, have personal data exposed, or be put at physical or financial risk.',
];
const URGENCY = [
  'Nothing changes if this waits months; it can be picked up any time.',
  'It can wait weeks; it becomes only slightly more work later.',
  'Every week of delay compounds the cost or the exposure.',
  'It is actively causing harm or risk right now and every day counts.',
];
const BLAST = [
  'If mishandled, damage is confined to one screen or one test.',
  'If mishandled, one feature breaks for some users and is quickly reversible.',
  'If mishandled, work stops reaching a whole class of users, or money and records go wrong, and recovery takes deliberate effort.',
  'If mishandled, production breaks broadly, or trust and safety guarantees are silently corrupted in ways that are hard to detect and hard to undo.',
];

const items = [
  {
    id: 'copy',
    what: 'Customer-facing copy on the private-chef landing page and FAQ states that chefs have their identity seen in person from original documents, references confirmed with households, a current Food Hygiene Certificate on file checked before each season, and a criminal-records certificate verified before approval. None of this happens. Chefs are engaged on trust with no formal checks at all. The pages are live to customers now. Chefs enter private homes, sometimes around children.',
  },
  {
    id: 'deploy',
    what: 'A database row was inserted for a hidden service category, on the assumption that the deployed web app carries the code that filters hidden categories out of the customer catalogue. Nobody confirmed the deployment actually carries that code. If it does not, a category tile showing a zero price appears in the customer grid, search and sitemap. Undoing it is a single delete statement.',
  },
  {
    id: 'ci',
    what: 'The continuous integration budget is exhausted, so no automated lint, production build, accessibility or performance check has run on the last five commits merged to the main branch. Only unit tests and typechecking were run locally. This project has previously shipped breakage that only the production build step catches.',
  },
  {
    id: 'pr2',
    what: 'Build the food hygiene certificate feature: a new document type, an admin-verified expiry column, a verification function, an admin review queue so uploaded certificates do not sit unreviewed, and provider upload interface. On its own it enforces nothing; it stores and verifies.',
  },
  {
    id: 'febfix',
    what: 'A date helper computes certificate expiry in application code in a way that disagrees with the database by exactly one day for certificates issued on 29 February. The provider interface would show a certificate as current while the approval function rejects it as expired. Only leap-day issue dates are affected.',
  },
  {
    id: 'bootstrap',
    what: 'A bootstrap SQL file used to stand up fresh database projects is missing two columns that a shipped migration added. It is therefore already out of step with the real schema, and it is unclear whether the file is still maintained or effectively abandoned.',
  },
  {
    id: 'queue',
    what: 'An admin review list fetches provider records and filters them in application code with no row limit, where every comparable admin list in this codebase caps at fifty rows. It works today because there are few providers.',
  },
  {
    id: 'pr3',
    what: 'Build the chef assignment picker: a database predicate that only lets vetted chefs holding a valid criminal-records check and a valid food hygiene certificate be assigned to a chef booking, replacing a free-text name box typed by an administrator. This is the step that actually enforces vetting.',
  },
  {
    id: 'dpa',
    what: 'A feature that sends customer dietary and allergy free text to a third-party model provider is built and deployed but switched off, because that text is special-category health data under data protection law and no processor agreement exists yet. It stays off until that decision is made.',
  },
  {
    id: 'dbshole',
    what: 'The criminal-records check is only verified at the moment an administrator approves a provider. The job assignment path never re-checks it, so every provider approved before the check existed continues to receive work with no certificate on file. This affects all fourteen existing trades.',
  },
  {
    id: 'dblbook',
    what: 'Nothing prevents the ordinary job-dispatch system from offering a tradesperson a normal job during the hours they are already booked for a private chef event, because chef events are stored in a separate table the dispatcher cannot see.',
  },
];

const questions = {
  customer_harm: {
    type: 'score',
    instructions: 'How badly can the described item harm or mislead a paying customer?',
    criteria: HARM,
  },
  urgency: {
    type: 'score',
    instructions: 'How urgent is acting on this, judged by what changes if it is deferred?',
    criteria: URGENCY,
  },
  blast_radius: {
    type: 'score',
    instructions: 'If this item is handled wrongly or left broken, how far does the damage spread?',
    criteria: BLAST,
  },
  reversible: {
    type: 'noul',
    instructions:
      'Could the effects of this item be fully undone within minutes by a single well-understood action?',
    criteria: {
      true: 'Yes - one simple reversal restores the prior state.',
      false: 'No - reversal is multi-step, slow, or some damage persists once done.',
    },
  },
};

const rows = [];
for (const it of items) {
  const res = await fetch('https://api.typesafe.ai/v1/systemone', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ state: { work_item: it.what }, model: 'jev-latest', questions }),
  });
  if (!res.ok) {
    console.error(it.id, 'HTTP', res.status, (await res.text()).slice(0, 300));
    continue;
  }
  const body = await res.json();
  const a = body.answers;
  rows.push({
    id: it.id,
    harm: +a.customer_harm.score.toFixed(2),
    hConf: +a.customer_harm.confidence.toFixed(2),
    urg: +a.urgency.score.toFixed(2),
    uConf: +a.urgency.confidence.toFixed(2),
    blast: +a.blast_radius.score.toFixed(2),
    bConf: +a.blast_radius.confidence.toFixed(2),
    revers: +a.reversible.noul.toFixed(2),
    model: body.model,
  });
}

// Composition is code, not model output. A hard rule first: anything that can
// mislead a customer about safety outranks everything, whatever else it scores.
for (const r of rows) {
  r.tier = r.harm >= 2.5 ? 1 : r.harm >= 1.5 || r.urg >= 2.5 ? 2 : 3;
  r.score = +(r.harm * 1.5 + r.urg * 1.2 + r.blast).toFixed(2);
}
rows.sort((a, b) => a.tier - b.tier || b.score - a.score);

console.log('model:', rows[0]?.model, '| items:', rows.length);
console.table(rows.map(({ model, ...r }) => r));

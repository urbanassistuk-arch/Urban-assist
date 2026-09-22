// Live smoke run for chef triage (Jev). Prints raw probabilities and
// confidences against four fixture texts so the thresholds in
// packages/domain/src/chef/triage.ts can be tuned against real numbers rather
// than guessed.
//
//   node scripts/test-chef-triage.mjs
//
// Needs TYPESAFE_API_KEY set LOCALLY ONLY — never in a Vercel project, pending
// the Art. 9 processor decision (see .env.example). No key = the script says so
// and exits 0, same optional-integration shape as the rest of the repo.
import fs from 'node:fs';

function readKey() {
  if (process.env.TYPESAFE_API_KEY) return process.env.TYPESAFE_API_KEY;
  for (const p of ['apps/customer/.env.local', 'apps/customer/.env', '.env.local', '.env']) {
    try {
      const m = fs.readFileSync(p, 'utf8').match(/^TYPESAFE_API_KEY=(.*)$/m);
      if (m?.[1]) return m[1].trim().replace(/^['"]|['"]$/g, '');
    } catch {
      /* try the next file */
    }
  }
  return null;
}

const KEY = readKey();

// Counts are semantic bands, never raw integers (jev-1.13 numeric guidance).
const EVENT = {
  occasion: 'dinner_party',
  cuisines: ['Live Grill', 'South Asian Celebration'],
  venue: 'outdoor',
  party_size_band: 'large (26-60 guests)',
  dish_count_band: 'extensive (7-10 dishes)',
  crew: 'one chef plus one helper',
};

const FIXTURES = [
  {
    name: 'severe nut allergy, anaphylactic',
    dietary_text: 'severe nut allergy - anaphylactic, plus one vegan',
    notes_text: "It's my father's 70th, want it to feel special, budget is flexible.",
  },
  {
    name: 'prefer less spicy',
    dietary_text: 'prefer less spicy',
    notes_text: '',
  },
  {
    name: 'no text at all (labour must still score)',
    dietary_text: '',
    notes_text: '',
  },
  {
    name: 'kitchen + extras',
    dietary_text: '',
    notes_text:
      "hall has no oven, we'll need two servers and crockery hire",
  },
];

const QUESTIONS = {
  allergy: {
    type: 'noul',
    instructions:
      'Does the dietary or notes text describe a medical allergy or intolerance that could cause a harmful reaction if the ingredient is served?',
    criteria: {
      true: 'A medical allergy or intolerance: nuts, shellfish, gluten, lactose, anaphylaxis, coeliac and the like',
      false:
        'A taste preference ("prefer less spicy"), a religious rule, or a lifestyle diet with no medical reaction',
    },
  },
  religious_or_ethical: {
    type: 'noul',
    instructions:
      'Does the dietary or notes text state a religious or ethical requirement that constrains sourcing or preparation?',
    criteria: {
      true: 'Halal, kosher, Jain, strict vegan, or another rule that constrains what may be bought or how it may be prepared',
      false: 'No religious or ethical sourcing or preparation constraint is stated',
    },
  },
  labour_intensity: {
    type: 'score',
    instructions:
      'How much hands-on cooking labour do the described menu, cuisines and venue imply?',
    criteria: [
      'Minimal: simple plating, cold items, or a single make-ahead dish; one person can handle it alone',
      'Moderate: a few dishes cooked and served in one sitting; a single cook can manage it',
      'High: a full multi-dish menu cooked to time, or live cooking for a group; one cook would be stretched',
      'Very high: banquet-scale covers, an extensive multi-course service, or a live station run throughout the event',
    ],
  },
  budget_signal: {
    type: 'score',
    instructions: 'What does the notes text say about willingness to spend?',
    criteria: [
      'Price-conscious: the text asks to keep costs down, names a tight budget, or asks for the cheapest option',
      'Neutral: the text says nothing either way about willingness to spend',
      'Open: the text says the budget is flexible, or that quality matters more than cost',
      'Explicitly premium: the text names a large budget, marks a milestone occasion, or says money is not the constraint',
    ],
  },
  kitchen_constraint: {
    type: 'noul',
    instructions:
      'Does the notes text say the cooking space is limited, improvised, or lacking normal facilities?',
    criteria: {
      true: 'No oven, outdoor only, no power or water, a shared hall kitchen, a galley kitchen, or similar',
      false: 'A normal domestic or commercial kitchen, or nothing is said about the space',
    },
  },
  extra_service_request: {
    type: 'noul',
    instructions:
      'Does the notes text ask for something beyond cooking — serving staff, waiting, equipment hire, crockery, a cake, a live station, or cleanup beyond the kitchen?',
    criteria: {
      true: 'Serving staff, waiting, equipment hire, crockery, a cake, a live station, or cleanup beyond the kitchen is requested',
      false: 'Only cooking and serving the food itself is asked for',
    },
  },
};

function questionsFor(fixture) {
  const hasText = Boolean(fixture.dietary_text || fixture.notes_text);
  if (hasText) return QUESTIONS;
  // labour_intensity only: it reads the structured event, which is always there.
  return { labour_intensity: QUESTIONS.labour_intensity };
}

function stateFor(fixture) {
  const state = { event: EVENT };
  if (fixture.dietary_text) state.dietary_text = fixture.dietary_text;
  if (fixture.notes_text) state.notes_text = fixture.notes_text;
  return state;
}

async function main() {
  if (!KEY) {
    console.log('TYPESAFE_API_KEY is not set — smoke run skipped (this is the shipped default).');
    console.log('Set it locally only, pending the GDPR Art. 9 processor decision. See .env.example.');
    process.exit(0);
  }

  console.log('--- Chef triage live smoke (jev-latest) ---\n');

  for (const fixture of FIXTURES) {
    const state = stateFor(fixture);
    const questions = questionsFor(fixture);
    const res = await fetch('https://api.typesafe.ai/v1/systemone', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ state, model: 'jev-latest', questions }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json().catch(() => null);

    console.log(`### ${fixture.name}`);
    console.log(`    model: ${body?.model ?? '(none)'}   status: ${res.status}`);
    if (!res.ok || !body?.answers) {
      console.log(`    ERROR: ${JSON.stringify(body)}\n`);
      continue;
    }
    for (const [id, a] of Object.entries(body.answers)) {
      if (a.type === 'noul') {
        const gate = id === 'allergy' ? 0.35 : 0.5;
        console.log(
          `    ${id.padEnd(22)} noul ${a.noul.toFixed(2)}  ${a.noul >= gate ? `>= ${gate} → badge` : `< ${gate} → silent`}`,
        );
      } else if (a.type === 'score') {
        const confGate = a.confidence >= 0.5 ? 'conf ok' : 'conf 0.5 → NO CHIP';
        console.log(
          `    ${id.padEnd(22)} score ${a.score.toFixed(2)}  conf ${a.confidence.toFixed(2)}  ${confGate}`,
        );
      }
    }
    console.log('');
  }

  console.log('Compare these against the thresholds in packages/domain/src/chef/triage.ts.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

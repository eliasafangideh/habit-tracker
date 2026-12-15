// Messages for when you miss a habit: a roast first, then a push to get
// back on track. "{habit}" is replaced with the habit's name.
const ROASTS = [
  'Skipped it {when}? Your couch is very proud of you.',
  '{habit}? Never heard of it, apparently.',
  "You had one job {when}, and it was {habit}. You didn't do it.",
  'Wow. {habit} got ghosted harder than a bad first date.',
  'Your excuses for skipping it must be really creative.',
  'Somewhere, {habit} is sitting alone, waiting for you.',
  'You said {habit} was important. Your actions said otherwise.',
];

const COMEBACKS = [
  'Now get up and take the streak back. Today.',
  "One missed day is a slip. Two is a pattern. Don't let it be two.",
  "The version of you that you want to be doesn't skip twice. Go.",
  'You know what to do. Do it today and we never talk about this again.',
  'Champions miss too. They just come back faster. Come back today.',
  "What's done is done. What's next is still yours. Prove it.",
];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

// when: "yesterday" for the automatic morning check, "today" when you tap No.
export function buildToughLoveMessage(
  habitNames: string[],
  when: 'today' | 'yesterday' = 'yesterday'
): { roast: string; comeback: string } {
  // "Gym", "Gym and Reading", or "Gym, Reading and Water"
  const names =
    habitNames.length <= 1
      ? habitNames.join('')
      : `${habitNames.slice(0, -1).join(', ')} and ${habitNames[habitNames.length - 1]}`;
  return { roast: pick(ROASTS).replaceAll('{habit}', names).replaceAll('{when}', when), comeback: pick(COMEBACKS) };
}

// ---- Voice ----
// iPhones ship several built-in voices. These are male English ones, best
// first. "Enhanced"/"Premium" versions sound much more natural; you can
// download them in Settings > Accessibility > Spoken Content > Voices > English.
const MALE_VOICE_NAMES = ['Evan', 'Nathan', 'Aaron', 'Tom', 'Alex', 'Arthur', 'Daniel', 'Reed', 'Oliver', 'Rishi', 'Fred'];

type VoiceInfo = { identifier: string; name: string; language: string; quality: string };

// Picks the best confident-sounding male voice on this phone, or undefined
// (= the phone's default voice) if none is installed.
export function pickToughLoveVoice(voices: VoiceInfo[]): string | undefined {
  const english = voices.filter((v) => v.language.startsWith('en'));
  const score = (v: VoiceInfo) => {
    const rank = MALE_VOICE_NAMES.findIndex((n) => v.name.startsWith(n));
    if (rank === -1) return -1;
    const better = v.quality === 'Enhanced' || /premium|enhanced/i.test(v.identifier) ? 100 : 0;
    const american = v.language === 'en-US' ? 10 : 0;
    return better + american + (MALE_VOICE_NAMES.length - rank);
  };
  const best = english.map((v) => ({ v, s: score(v) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s)[0];
  return best?.v.identifier;
}

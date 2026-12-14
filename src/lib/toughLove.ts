// Messages for when you miss a habit: a roast first, then a push to get
// back on track. "{habit}" is replaced with the habit's name.
const ROASTS = [
  'Skipped {habit} yesterday? Your couch is very proud of you.',
  '{habit}? Never heard of it, apparently.',
  'Yesterday you had one job: {habit}. One.',
  'Wow. {habit} got ghosted harder than a bad first date.',
  'Your excuses for skipping {habit} must be really creative.',
  'Somewhere, {habit} is sitting alone, waiting for you.',
  'You said {habit} was important. Your actions said otherwise.',
];

const COMEBACKS = [
  'Now get up and take the streak back. Today.',
  "One missed day is a slip. Two is a pattern. Don't let it be two.",
  "The version of you that you want to be doesn't skip twice. Go.",
  'You know what to do. Do it today and we never talk about this again.',
  'Champions miss too. They just come back faster. Come back today.',
  "Yesterday's gone. Today's still yours. Prove it.",
];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export function buildToughLoveMessage(habitNames: string[]): { roast: string; comeback: string } {
  // "Gym", "Gym and Reading", or "Gym, Reading and Water"
  const names =
    habitNames.length <= 1
      ? habitNames.join('')
      : `${habitNames.slice(0, -1).join(', ')} and ${habitNames[habitNames.length - 1]}`;
  return { roast: pick(ROASTS).replaceAll('{habit}', names), comeback: pick(COMEBACKS) };
}

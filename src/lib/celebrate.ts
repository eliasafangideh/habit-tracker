// Messages for when you DID a habit: a congratulation, then a push to keep
// going. "{habit}" is replaced with the habit's name. (The mirror image of
// toughLove.ts.)
const CHEERS = [
  "That's what I'm talking about. {habit}: done.",
  '{habit}, handled. You said you would, and you did.',
  'Look at you. {habit} checked off like a pro.',
  "Another day, another win. You're building something real.",
  "{habit}? Done. That's the kind of person you're becoming.",
  'You showed up today. Most people never do.',
];

const PUSHES = [
  'Do it again tomorrow. That is how streaks are born.',
  "Small wins stack up. Keep stacking.",
  "Discipline today, results tomorrow. Don't stop now.",
  'You kept your word to yourself. That is real confidence.',
  'This is how champions are made: one day at a time.',
  'Proud of you. Now go win the rest of the day.',
];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

export function buildCelebrationMessage(habitName: string): { cheer: string; push: string } {
  return { cheer: pick(CHEERS).replaceAll('{habit}', habitName), push: pick(PUSHES) };
}

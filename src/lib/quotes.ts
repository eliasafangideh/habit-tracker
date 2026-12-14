// Short motivational lines used as the text of reminder notifications.
// They're kept in one list so it's easy to add your own favourites.
export const MOTIVATION_QUOTES = [
  'How bad do you want this?',
  "Discipline is doing it when you don't feel like it.",
  'Small steps every day add up to big results.',
  "You didn't come this far to only come this far.",
  'Future you is watching. Make them proud.',
  "Don't break the chain.",
  'Excuses or results. You pick.',
  'Motivation gets you started. Habit keeps you going.',
  'One more day. Then do it again.',
  'The hardest part is starting. Start now.',
  "Nobody's coming to do it for you.",
  "You said you'd do it. Prove it.",
  'Win the day.',
  "Comfort won't change you. This will.",
  'Show up, even on the bad days.',
  "Done is better than perfect. Go.",
  'Be the person who keeps their word to themselves.',
  'Every rep counts.',
  "Tired? Do it tired.",
  'Your streak is counting on you.',
];

// Picks `count` different quotes at random. (If you ask for more than
// the list has, quotes start repeating.)
export function pickQuotes(count: number): string[] {
  const shuffled = [...MOTIVATION_QUOTES];
  // Fisher-Yates shuffle: a standard way to randomly reorder a list.
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return Array.from({ length: count }, (_, i) => shuffled[i % shuffled.length]);
}

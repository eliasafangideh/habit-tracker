/// <reference types="node" />
// Tests for the streak math (src/lib/streaks.ts).
// Run with: npm test
//
// Each test builds a small made-up history and checks the answer. Dates are
// fixed (not "today") so the tests give the same result every day.
// December 2026: Dec 1 is a Tuesday, Dec 15 is a Tuesday.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestStreak, completionRate, currentStreak, dayState } from '../streaks';
import type { Habit } from '../habit';

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const MON_WED_FRI = [1, 3, 5];
const TODAY = new Date(2026, 11, 15); // Tue Dec 15 2026 (months count from 0)

function habit(days: number[], created = '2026-12-01T09:00:00'): Habit {
  return { id: 'h1', name: 'Gym', days, reminderTime: '07:00', createdAt: created };
}
// dec(3, 4, 5) -> ['2026-12-03', '2026-12-04', '2026-12-05']
const dec = (...days: number[]) => days.map((d) => `2026-12-${String(d).padStart(2, '0')}`);
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test('current streak counts consecutive done days up to today', () => {
  assert.equal(currentStreak(habit(EVERY_DAY), dec(...range(10, 15)), TODAY), 6);
});

test('today not logged yet does not break the streak', () => {
  assert.equal(currentStreak(habit(EVERY_DAY), dec(...range(10, 14)), TODAY), 5);
});

test('missing yesterday resets the current streak to 0', () => {
  assert.equal(currentStreak(habit(EVERY_DAY), dec(...range(10, 13)), TODAY), 0);
});

test('rest days are skipped and do not break the streak', () => {
  // Mon 7, Wed 9, Fri 11, Mon 14 all done; Tue 15 is a rest day.
  assert.equal(currentStreak(habit(MON_WED_FRI), dec(7, 9, 11, 14), TODAY), 4);
});

test('days before the habit existed are not counted', () => {
  assert.equal(currentStreak(habit(EVERY_DAY, '2026-12-14T09:00:00'), dec(14), TODAY), 1);
});

test('no check-ins means a streak of 0', () => {
  assert.equal(currentStreak(habit(EVERY_DAY), [], TODAY), 0);
  assert.equal(bestStreak(habit(EVERY_DAY), [], TODAY), 0);
});

test('best streak finds the longest run, even in the past', () => {
  assert.equal(bestStreak(habit(EVERY_DAY), dec(1, 2, 3, 4, 5, 6, 8, 9, 14), TODAY), 6);
});

test('best streak is never smaller than the current streak', () => {
  const done = dec(...range(1, 15));
  assert.equal(bestStreak(habit(EVERY_DAY), done, TODAY), 15);
  assert.equal(currentStreak(habit(EVERY_DAY), done, TODAY), 15);
});

test('completion rate: today only counts once it is done', () => {
  // Due Dec 1-14 (14 days, today is still open), 10 done -> 71%.
  assert.equal(completionRate(habit(EVERY_DAY), dec(...range(1, 10)), 30, TODAY), 71);
});

test('completion rate is null when nothing was due yet', () => {
  assert.equal(completionRate(habit(EVERY_DAY, '2026-12-15T08:00:00'), [], 30, TODAY), null);
});

test('calendar day states', () => {
  const h = habit(EVERY_DAY);
  const done = new Set(dec(14));
  assert.equal(dayState(h, done, new Date(2026, 11, 14), TODAY), 'done');
  assert.equal(dayState(h, done, new Date(2026, 11, 13), TODAY), 'missed');
  assert.equal(dayState(h, done, TODAY, TODAY), 'open');
  assert.equal(dayState(h, done, new Date(2026, 11, 20), TODAY), 'future');
  assert.equal(dayState(h, done, new Date(2026, 10, 20), TODAY), 'before');
  assert.equal(dayState(habit(MON_WED_FRI), done, new Date(2026, 11, 13), TODAY), 'rest'); // Sunday
});

test('streaks work across a month boundary', () => {
  const h = habit(EVERY_DAY, '2026-11-20T09:00:00');
  const done = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'];
  assert.equal(currentStreak(h, done, new Date(2026, 11, 2)), 4);
});

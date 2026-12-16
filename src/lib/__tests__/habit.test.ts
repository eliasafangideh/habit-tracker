/// <reference types="node" />
// Tests for input validation and time helpers (src/lib/habit.ts).
// The database enforces the same limits (supabase/phase2_schema.sql).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { to12Hour, to24Hour, validateHabit, NAME_MAX_LENGTH } from '../habit';

const valid = { name: 'Read 10 pages', days: [1, 3, 5], reminderTime: '07:30' };

test('a normal habit is valid', () => {
  assert.deepEqual(validateHabit(valid), {});
});

test('name must not be empty or only spaces', () => {
  assert.ok(validateHabit({ ...valid, name: '   ' }).name);
});

test('name is limited to 50 characters', () => {
  assert.deepEqual(validateHabit({ ...valid, name: 'x'.repeat(NAME_MAX_LENGTH) }), {});
  assert.ok(validateHabit({ ...valid, name: 'x'.repeat(NAME_MAX_LENGTH + 1) }).name);
});

test('days must be 0-6 and at least one', () => {
  assert.ok(validateHabit({ ...valid, days: [] }).days);
  assert.ok(validateHabit({ ...valid, days: [7] }).days);
  assert.ok(validateHabit({ ...valid, days: [-1] }).days);
  assert.ok(validateHabit({ ...valid, days: [1.5] }).days);
});

test('reminder time must be real 24-hour time', () => {
  assert.ok(validateHabit({ ...valid, reminderTime: '24:00' }).reminderTime);
  assert.ok(validateHabit({ ...valid, reminderTime: '12:60' }).reminderTime);
  assert.ok(validateHabit({ ...valid, reminderTime: 'noon' }).reminderTime);
  assert.deepEqual(validateHabit({ ...valid, reminderTime: '7:30' }), {}); // leading zero added for you
});

test('12-hour <-> 24-hour conversion', () => {
  assert.equal(to24Hour('8:30', 'PM'), '20:30');
  assert.equal(to24Hour('12:00', 'AM'), '00:00'); // midnight
  assert.equal(to24Hour('12:00', 'PM'), '12:00'); // noon
  assert.equal(to24Hour('13:00', 'PM'), null);
  assert.deepEqual(to12Hour('00:15'), { time: '12:15', period: 'AM' });
  assert.deepEqual(to12Hour('20:30'), { time: '8:30', period: 'PM' });
});

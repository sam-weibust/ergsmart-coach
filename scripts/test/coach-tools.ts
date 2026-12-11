/**
 * Headless tests for the coach tools on feature/coach-tools.
 *
 *   npm run test:coach
 *
 * Exercises the real shared logic in supabase/functions/_shared/coach/, the
 * same files the app and the edge functions load.
 */
import { localClock, timeToMinutes, formatMinutes, addDays } from '../../supabase/functions/_shared/coach/time.ts';
import {
  findNoShows, expectedAthletes, practiceStartMinutes, isNoShowWindow, practiceHasStarted, noShowMessage,
} from '../../supabase/functions/_shared/coach/noShow.ts';

let passed = 0;
const failures: string[] = [];
function check(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`  PASS  ${name}`); }
  catch (e: any) { failures.push(`${name}: ${e?.message ?? e}`); console.log(`  FAIL  ${name}\n        ${e?.message ?? e}`); }
}
function eq(actual: unknown, expected: unknown, msg = '') {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg} expected ${b}, got ${a}`);
}
function ok(v: unknown, msg = 'expected truthy') { if (!v) throw new Error(msg); }

// ── time ────────────────────────────────────────────────────────────────────
console.log('\ntime');
check('localClock reads the team zone, not UTC', () => {
  // 2026-12-11 02:30 UTC is 21:30 on Dec 10 in New York
  const c = localClock(new Date('2026-12-11T02:30:00Z'), 'America/New_York');
  eq(c.date, '2026-12-10'); eq(c.minutes, 21 * 60 + 30); eq(c.weekday, 4);
});
check('localClock falls back to New York for a bad zone', () => {
  eq(localClock(new Date('2026-07-01T10:00:00Z'), 'Not/AZone').minutes, 6 * 60);
});
check('timeToMinutes handles HH:MM and HH:MM:SS, rejects junk', () => {
  eq(timeToMinutes('06:30'), 390); eq(timeToMinutes('17:05:00'), 1025);
  eq(timeToMinutes('25:00'), null); eq(timeToMinutes(''), null); eq(timeToMinutes(null), null);
});
check('formatMinutes and addDays', () => {
  eq(formatMinutes(390), '6:30 AM'); eq(formatMinutes(0), '12:00 AM'); eq(formatMinutes(13 * 60 + 5), '1:05 PM');
  eq(addDays('2026-12-31', 1), '2027-01-01'); eq(addDays('2026-03-08', -7), '2026-03-01');
});

// ── no-show alert ──────────────────────────────────────────────────────────
console.log('\nno-show alert');
const roster = [
  { user_id: 'a', name: 'Avery' }, { user_id: 'b', name: 'Blake' },
  { user_id: 'c', name: 'Casey' }, { user_id: 'd', name: 'Drew' },
  { user_id: 'coach', name: 'Coach K', role: 'coach' },
];
check('everyone on the roster is expected when no lineup is published', () => {
  eq(expectedAthletes(roster, []).map((m) => m.user_id), ['a', 'b', 'c', 'd']);
  eq(expectedAthletes(roster, [{ seats: [{ user_id: 'a' }], published_at: null }]).length, 4);
});
check('a published lineup narrows who is expected', () => {
  const lineups = [{ published_at: 'x', seats: [{ seat_number: 1, user_id: 'a' }, { seat_number: 2, user_id: 'c' }, { seat_number: 3 }] }];
  eq(expectedAthletes(roster, lineups).map((m) => m.user_id), ['a', 'c']);
});
check('checked-in, RSVP no, excused and planned absences are not no-shows', () => {
  const r = findNoShows({
    roster,
    checkIns: [{ user_id: 'a', status: 'present' }, { user_id: 'b', status: 'excused' }],
    rsvps: [{ user_id: 'c', status: 'no' }, { user_id: 'd', status: 'yes' }],
    excusedUserIds: [],
  });
  eq(r.noShows.map((m) => m.user_id), ['d']);
  eq(r.excused.map((m) => m.user_id), ['b', 'c']);
  eq(r.checkedIn.map((m) => m.user_id), ['a']);
});
check('a planned absence excuses the athlete', () => {
  const r = findNoShows({ roster, checkIns: [], excusedUserIds: ['b'] });
  eq(r.noShows.map((m) => m.user_id), ['a', 'c', 'd']);
  eq(r.excused.map((m) => m.user_id), ['b']);
});
check('showing up beats an earlier "can\'t make it"', () => {
  const r = findNoShows({ roster, checkIns: [{ user_id: 'c', status: 'present' }], rsvps: [{ user_id: 'c', status: 'no' }] });
  ok(!r.noShows.some((m) => m.user_id === 'c') && !r.excused.some((m) => m.user_id === 'c'));
});
check('coaches are never no-shows', () => {
  ok(!findNoShows({ roster }).noShows.some((m) => m.user_id === 'coach'));
});
check('practice start is the earliest published lineup', () => {
  const lineups = [
    { published_at: 'x', practice_start_time: '06:30:00' },
    { published_at: 'x', practice_start_time: '05:45:00' },
    { published_at: null, practice_start_time: '05:00:00' },
  ];
  eq(practiceStartMinutes(lineups, timeToMinutes), 345);
  eq(practiceStartMinutes([], timeToMinutes), null);
});
check('alert window opens 5 minutes after start and closes after 45', () => {
  ok(!isNoShowWindow(390, 394)); ok(isNoShowWindow(390, 395)); ok(isNoShowWindow(390, 435)); ok(!isNoShowWindow(390, 436));
  ok(!isNoShowWindow(null, 500));
  ok(practiceHasStarted(390, 600)); ok(!practiceHasStarted(390, 380));
});
check('alert text lists names and counts the rest', () => {
  const one = noShowMessage([{ user_id: 'a', name: 'Avery' }], 'Varsity');
  eq(one.title, "Varsity: 1 athlete hasn't checked in"); eq(one.body, 'Avery. Tap to message them.');
  const two = noShowMessage([{ user_id: 'a', name: 'Avery' }, { user_id: 'b', name: 'Blake' }], 'V');
  eq(two.body, 'Avery and Blake. Tap to message them.');
  const many = noShowMessage(roster.slice(0, 4).concat([{ user_id: 'e', name: 'Emery' }, { user_id: 'f', name: 'Finn' }]), 'V');
  eq(many.body, 'Avery, Blake, Casey, Drew and 2 more. Tap to message them.');
});

// ── summary ─────────────────────────────────────────────────────────────────
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log(failures.map((f) => `  - ${f}`).join('\n')); process.exit(1); }

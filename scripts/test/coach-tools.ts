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
  findNoShows, usesBoathouseCheckIn, expectedAthletes, practiceStartMinutes, isNoShowWindow, practiceHasStarted, noShowMessage,
} from '../../supabase/functions/_shared/coach/noShow.ts';
import {
  buildTeamCalendar, escapeText, foldLine, zonedToUtc, safeRRule, practicesFromLineups, isFeedToken, feedUrls,
} from '../../supabase/functions/_shared/coach/ics.ts';
import {
  buildWeeklySummary, mondayOf, ergGains, weeklySummaryMessage, formatSplit, practiceDays,
} from '../../supabase/functions/_shared/coach/weeklySummary.ts';
import {
  excusedOn, awayLabels, excusedChecker, validateAbsence, formatRange, reasonLabel,
} from '../../supabase/functions/_shared/coach/absences.ts';
import {
  parseSpeedCoachCsv, parseCsvLine, parseDuration, parseStartTime, splitsFromStrokes, pieceTypeFor, guessLineup,
} from '../../supabase/functions/_shared/coach/speedcoach.ts';
import {
  isSendTime, weekAround, weekPracticeCount, practiceLabel,
} from '../../supabase/functions/_shared/coach/parentEmail.ts';
import {
  forecastUrl, geocodeUrl, parsePlaces, validLatLon, parseForecast, practiceWindow, evaluateConditions, hourLabel, limitsFrom,
  DEFAULT_LIMITS,
} from '../../supabase/functions/_shared/coach/conditions.ts';
import {
  seatOf, seatLabel, subCandidates, swapMessage,
} from '../../supabase/functions/_shared/coach/seatSwap.ts';
import {
  parseParentOverview, dayLabel, byDay, cleanParentCode, parentCodeMessage, parentInviteNote, timeLabel, seatText,
} from '../../supabase/functions/_shared/coach/parentView.ts';
import {
  parseMakeups, shortDay, makeupCounts, makeupMessage, attendanceMessage, cleanPoll, tallyPoll, pollIsOpen, voteMessage,
  hasRacePlan, raceIsSoon, racePlanMessage, seatsWithCox, RACE_PLAN_PARTS,
} from '../../supabase/functions/_shared/coach/teamTools.ts';
import {
  resolvePlan, teamSizeFor, ANNUAL_MONTHS as SERVER_ANNUAL_MONTHS,
} from '../../supabase/functions/_shared/plans.ts';
import { TEAM_TIERS, annualPrice, ANNUAL_MONTHS } from '../../src/lib/pricing.ts';
import {
  checkInTiles, filterTiles, countIn, cleanCode, secondsLeft, resultMessage, initialsOf, displayName,
} from '../../src/lib/checkin.ts';
import { localToday } from '../../src/lib/dates.ts';
import {
  readLineupResponse, buildLineupPrompt, LINEUP_SCHEMA, rowerCountFor, hasCoxFor,
} from '../../supabase/functions/_shared/coach/lineupSuggestion.ts';
import { serverMessage } from '../../src/lib/fnError.ts';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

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

// ── team calendar subscription ─────────────────────────────────────────────
console.log('\nteam calendar');
check('zonedToUtc handles standard and daylight time', () => {
  eq(zonedToUtc('2026-12-12', 6 * 60, 'America/New_York').toISOString(), '2026-12-12T11:00:00.000Z');
  eq(zonedToUtc('2026-06-12', 6 * 60, 'America/New_York').toISOString(), '2026-06-12T10:00:00.000Z');
  eq(zonedToUtc('2026-06-12', 6 * 60, 'America/Los_Angeles').toISOString(), '2026-06-12T13:00:00.000Z');
});
check('text is escaped and long lines are folded at 75 octets', () => {
  eq(escapeText('Head, of; the\\Charles\nDay 2'), 'Head\\, of\; the\\\\Charles\\nDay 2');
  const folded = foldLine('DESCRIPTION:' + 'é'.repeat(80));
  ok(folded.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), 'line over 75 octets');
  eq(folded.replace(/\r\n /g, ''), 'DESCRIPTION:' + 'é'.repeat(80));
});
check('only simple recurrence rules pass through', () => {
  eq(safeRRule('FREQ=WEEKLY'), 'FREQ=WEEKLY'); eq(safeRRule('freq=weekly;byday=mo,we'), 'FREQ=WEEKLY;BYDAY=MO,WE');
  eq(safeRRule('FREQ=WEEKLY\r\nATTENDEE:x'), null); eq(safeRRule(null), null);
});
check('one practice per date, earliest start, boats listed', () => {
  const p = practicesFromLineups([
    { practice_date: '2026-12-14', practice_start_time: '06:30:00', published_at: 'x', name: 'Varsity', boat_class: '8+' },
    { practice_date: '2026-12-14', practice_start_time: '06:00:00', published_at: 'x', name: 'JV', boat_class: '4+' },
    { practice_date: '2026-12-15', practice_start_time: null, published_at: 'x', name: 'Varsity', boat_class: '8+' },
    { practice_date: '2026-12-16', practice_start_time: '06:00:00', published_at: null, name: 'Draft' },
  ]);
  eq(p, [
    { date: '2026-12-14', startMinutes: 360, boats: ['Varsity 8+', 'JV 4+'] },
    { date: '2026-12-15', startMinutes: null, boats: ['Varsity 8+'] },
  ]);
});
check('feed holds practices and events, not coaches-only ones', () => {
  const ics = buildTeamCalendar({
    teamId: 't1', teamName: 'Marblehead Varsity', timeZone: 'America/New_York', now: new Date('2026-12-11T12:00:00Z'),
    lineups: [{ practice_date: '2026-12-14', practice_start_time: '06:00:00', published_at: 'x', name: 'Varsity', boat_class: '8+' }],
    events: [
      { id: 'e1', title: 'Head of the Charles', event_type: 'regatta', date: '2027-10-17', location: 'Boston, MA' },
      { id: 'e2', title: 'Lift', event_type: 'strength', date: '2026-12-15', start_time: '15:00:00', end_time: '16:00:00', is_recurring: true, recurrence_rule: 'FREQ=WEEKLY' },
      { id: 'e3', title: 'Coaches meeting', date: '2026-12-15', visible_to: { type: 'coaches_only' } },
    ],
  });
  ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  ok(ics.includes('X-WR-CALNAME:Marblehead Varsity (CrewSync)'));
  ok(ics.includes('UID:practice-t1-2026-12-14@crewsync'));
  ok(ics.includes('DTSTART:20261214T110000Z') && ics.includes('DTEND:20261214T123000Z'), 'practice is 6:00 to 7:30 local');
  ok(ics.includes('DTSTART;VALUE=DATE:20271017') && ics.includes('DTEND;VALUE=DATE:20271018'), 'all-day regatta');
  ok(ics.includes('LOCATION:Boston\\, MA'));
  ok(ics.includes('RRULE:FREQ=WEEKLY'));
  ok(!ics.includes('Coaches meeting'), 'coaches-only event leaked');
  eq((ics.match(/BEGIN:VEVENT/g) || []).length, 3);
});
check('feed tokens and links', () => {
  const t = 'a'.repeat(64);
  ok(isFeedToken(t)); ok(!isFeedToken('a'.repeat(63))); ok(!isFeedToken('../etc')); ok(!isFeedToken(null));
  const u = feedUrls('https://x.supabase.co/', t);
  eq(u.https, `https://x.supabase.co/functions/v1/team-calendar-feed?token=${t}`);
  eq(u.webcal, `webcal://x.supabase.co/functions/v1/team-calendar-feed?token=${t}`);
});

// ── weekly coach summary ───────────────────────────────────────────────────
console.log('\nweekly summary');
check('mondayOf', () => {
  eq(mondayOf('2026-12-13'), '2026-12-07'); // Sunday
  eq(mondayOf('2026-12-07'), '2026-12-07'); eq(mondayOf('2026-12-10'), '2026-12-07');
});
const wkRoster = [
  { user_id: 'a', name: 'Avery' }, { user_id: 'b', name: 'Blake' }, { user_id: 'c', name: 'Casey' },
  { user_id: 'k', name: 'Coach', role: 'coach' },
];
const wkLineups = ['2026-12-07', '2026-12-08', '2026-12-09'].map((d, i) => ({
  id: `l${i}`, practice_date: d, published_at: 'x', seats: [{ user_id: 'a' }, { user_id: 'b' }, { user_id: 'c' }],
}));
const present = (u: string, d: string) => ({ user_id: u, date: d, status: 'present' });
check('practice days come from published lineups and check-ins in range', () => {
  eq(practiceDays({ weekStart: '2026-12-07', lineups: wkLineups, checkIns: [present('a', '2026-12-12'), present('a', '2026-12-20')] }),
    ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-12']);
});
check('attendance rate, misses and excused days', () => {
  const s = buildWeeklySummary({
    weekStart: '2026-12-07', roster: wkRoster, lineups: wkLineups,
    checkIns: [present('a', '2026-12-07'), present('a', '2026-12-08'), present('a', '2026-12-09'), present('b', '2026-12-07'), present('c', '2026-12-08')],
    isExcused: (u, d) => u === 'c' && d === '2026-12-09',
  });
  eq(s.practiceDates.length, 3);
  // expected: a 3, b 3, c 2 (one excused) = 8; attended 5
  eq(Math.round((s.attendanceRate ?? 0) * 1000), 625);
  eq(s.missedTwoPlus.map((x) => [x.user_id, x.missed, x.expected]), [['b', 2, 3]]);
  const c = s.athletes.find((x) => x.user_id === 'c')!;
  eq([c.attended, c.excused, c.missed], [1, 1, 1]);
});
check('"through" stops the count at today', () => {
  const s = buildWeeklySummary({ weekStart: '2026-12-07', through: '2026-12-08', roster: wkRoster, lineups: wkLineups, checkIns: [] });
  eq(s.practiceDates, ['2026-12-07', '2026-12-08']);
});
check('erg gains need an earlier best to beat', () => {
  const names = new Map([['a', 'Avery'], ['b', 'Blake'], ['c', 'Casey']]);
  const g = ergGains([
    { user_id: 'a', test_type: '2k', recorded_at: '2026-11-01', avg_split_seconds: 110 },
    { user_id: 'a', test_type: '2k', recorded_at: '2026-12-09', avg_split_seconds: 108.5 },
    { user_id: 'b', test_type: '2k', recorded_at: '2026-12-09', avg_split_seconds: 105 },        // first ever: not a gain
    { user_id: 'c', test_type: '6k', recorded_at: '2026-10-01', time_seconds: 1500, total_meters: 6000 }, // 2:05.0
    { user_id: 'c', test_type: '6k', recorded_at: '2026-12-10', time_seconds: 1530, total_meters: 6000 }, // slower
    { user_id: 'c', test_type: '60min', recorded_at: '2026-10-01', total_meters: 14000 },
    { user_id: 'c', test_type: '60min', recorded_at: '2026-12-11', total_meters: 14250 },
  ], '2026-12-07', '2026-12-13', names);
  eq(g.map((x) => [x.user_id, x.test_type, x.improvement, x.unit]), [['c', '60min', 250, 'm'], ['a', '2k', 1.5, 'sec/500m']]);
  eq(formatSplit(108.5), '1:48.5'); eq(formatSplit(65), '1:05.0');
});
check('recap text', () => {
  const s = buildWeeklySummary({
    weekStart: '2026-12-07', roster: wkRoster, lineups: wkLineups,
    checkIns: [present('a', '2026-12-07'), present('a', '2026-12-08'), present('a', '2026-12-09')],
    ergScores: [
      { user_id: 'a', test_type: '2k', recorded_at: '2026-11-01', avg_split_seconds: 110 },
      { user_id: 'a', test_type: '2k', recorded_at: '2026-12-09', avg_split_seconds: 108 },
    ],
  });
  const m = weeklySummaryMessage(s, 'Varsity');
  eq(m.title, 'Varsity: week of Dec 7');
  eq(m.body, '3 practices, 33% attendance. 1 new erg best. Missed 2 or more: Blake, Casey.');
  eq(weeklySummaryMessage(buildWeeklySummary({ weekStart: '2026-12-07', roster: wkRoster, lineups: [], checkIns: [] }), 'V').body,
    'No practices were logged this week.');
});

// ── planned absences ───────────────────────────────────────────────────────
console.log('\nplanned absences');
const absences = [
  { user_id: 'a', start_date: '2026-12-14', end_date: '2026-12-16', reason: 'college_visit' },
  { user_id: 'b', start_date: '2026-12-15', end_date: '2026-12-15', reason: 'exam' },
  { user_id: 'c', start_date: '2026-12-20', end_date: '2026-12-22', reason: null },
];
check('who is away on a date, with labels', () => {
  eq([...excusedOn(absences, '2026-12-15')].sort(), ['a', 'b']);
  eq([...excusedOn(absences, '2026-12-17')], []);
  eq([...awayLabels(absences, '2026-12-14')], [['a', 'College visit']]);
  eq(reasonLabel(null), 'Away'); eq(reasonLabel('exam'), 'Exam or school');
  const x = excusedChecker(absences); ok(x('c', '2026-12-22')); ok(!x('c', '2026-12-23'));
});
check('validation catches bad entries', () => {
  const today = '2026-12-11';
  eq(validateAbsence({ start_date: '2026-12-14', end_date: '2026-12-16', reason: 'exam' }, today), null);
  eq(validateAbsence({ start_date: '2026-12-16', end_date: '2026-12-14' }, today), "The last day can't be before the first day.");
  eq(validateAbsence({ start_date: '2026-12-01', end_date: '2026-12-02' }, today), 'Those days have already passed.');
  ok(validateAbsence({ start_date: '2026-12-12', end_date: '2027-03-01' }, today)?.startsWith('Keep it to 60 days'));
  eq(validateAbsence({ start_date: '', end_date: '' }, today), "Pick the first and last day you'll miss.");
  eq(validateAbsence({ start_date: '2026-12-12', end_date: '2026-12-12', reason: 'vacation' }, today), 'Pick a reason from the list.');
});
check('date ranges read naturally', () => {
  eq(formatRange('2026-12-14', '2026-12-14'), 'Dec 14');
  eq(formatRange('2026-12-14', '2026-12-16'), 'Dec 14 to 16');
  eq(formatRange('2026-12-30', '2027-01-02'), 'Dec 30 to Jan 2');
});
check('planned absences count as excused in the weekly summary', () => {
  const s = buildWeeklySummary({
    weekStart: '2026-12-14', roster: [{ user_id: 'a', name: 'Avery' }],
    lineups: ['2026-12-14', '2026-12-15', '2026-12-16'].map((d) => ({ practice_date: d, published_at: 'x', seats: [{ user_id: 'a' }] })),
    checkIns: [], isExcused: excusedChecker(absences),
  });
  eq(s.missedTwoPlus, []); eq(s.athletes[0].excused, 3); eq(s.attendanceRate, null);
});

// ── SpeedCoach import ──────────────────────────────────────────────────────
console.log('\nSpeedCoach import');
check('CSV cells, durations and start times', () => {
  eq(parseCsvLine('a,"b,c",,"d ""e"""'), ['a', 'b,c', '', 'd "e"']);
  eq(parseDuration('01:00.0'), 60); eq(parseDuration('00:02:37.2'), 157.2); eq(parseDuration('43:05.0'), 2585);
  eq(parseDuration('---'), null);
  eq(parseStartTime('11/14/16 07:38am'), { date: '2016-11-14', minutes: 458 });
  eq(parseStartTime('10/22/2017 07:11PM'), { date: '2017-10-22', minutes: 19 * 60 + 11 });
  eq(parseStartTime('12/01/26 12:05am'), { date: '2026-12-01', minutes: 5 });
  eq(parseStartTime('11/05/16 10:02'), { date: '2016-11-05', minutes: 602 });
  eq(parseStartTime('garbage'), { date: null, minutes: null });
});
check('an interval session becomes pieces with 500 m splits', () => {
  const r = parseSpeedCoachCsv(readFileSync(join(__dirname, 'fixtures/speedcoach-intervals.csv'), 'utf8'));
  ok(r.ok, (r as any).error);
  if (!r.ok) return;
  const s = r.session;
  eq([s.name, s.type, s.date, s.startMinutes, s.speedInput], ['2x1000M', 'Interval', '2026-12-09', 372, 'gps']);
  eq(s.pieces.map((p) => p.index), [1, 3], 'the 60 m paddle is skipped');
  eq(s.pieces[0], {
    index: 1, distance_m: 1000, time_s: 210, split_s: 105, stroke_rate: 32, strokes: 112,
    splits: [{ interval: 500, split_seconds: 100 }, { interval: 1000, split_seconds: 110 }],
  });
});
check('kilometer units and impeller speed input', () => {
  const csv = [
    'Session Information:,,,', 'Name:,Dist-2KM,,', 'Start Time:,07/28/26 06:27pm,,', 'Speed Input:,Impeller,,', ',,,',
    'Interval Summaries:,,,', ',,,',
    'Interval,Total Distance (GPS),Total Distance (IMP),Total Elapsed Time,Avg Stroke Rate',
    '(Interval),(Kilometers),(Kilometers),(HH:MM:SS.tenths),(SPM)',
    '1,1.950,2.000,00:07:20.0,24', ',,,',
  ].join('\r\n');
  const r = parseSpeedCoachCsv(csv);
  ok(r.ok); if (!r.ok) return;
  eq(r.session.speedInput, 'impeller');
  eq(r.session.pieces[0].distance_m, 2000);
  eq(r.session.pieces[0].split_s, 110);
  eq(r.session.pieces[0].splits.length, 4, 'splits fall back to even pacing with no stroke data');
});
check('files that are not SpeedCoach exports are refused with a reason', () => {
  const r = parseSpeedCoachCsv('Date,Distance,Time\n2026-12-01,2000,7:00');
  ok(!r.ok && r.error.includes("doesn't look like a SpeedCoach export"));
});
check('a short last bit is paced per 500 m', () => {
  eq(splitsFromStrokes([], 1200, 240), [
    { interval: 500, split_seconds: 100 }, { interval: 1000, split_seconds: 100 }, { interval: 1200, split_seconds: 100 },
  ]);
  eq(splitsFromStrokes([], 1050, 210).length, 2, 'under 100 m left over is dropped');
});
check('piece types', () => {
  eq(pieceTypeFor(2004, 400), '2k'); eq(pieceTypeFor(1001, 192), '1000m'); eq(pieceTypeFor(9213, 2585), 'steady state');
  eq(pieceTypeFor(750, 150), '750m'); eq(pieceTypeFor(3000, 1300), 'steady state');
});
check('the session is matched to the lineup nearest its start time', () => {
  const L = [{ id: 'am', practice_start_time: '06:00:00' }, { id: 'pm', practice_start_time: '15:30:00' }];
  eq(guessLineup(L, 6 * 60 + 12, timeToMinutes)?.id, 'am');
  eq(guessLineup(L, 15 * 60, timeToMinutes)?.id, 'pm');
  eq(guessLineup(L, null, timeToMinutes), null);
  eq(guessLineup(L, 23 * 60, timeToMinutes)?.id ?? null, null, 'too far from any start');
  eq(guessLineup([{ id: 'only' }], null, timeToMinutes)?.id, 'only');
});

// ── Parent emails ───────────────────────────────────────────────────────────
console.log('\nParent emails');
check('a team sends only at its own day and hour', () => {
  ok(isSendTime({ send_day: 'Sunday', send_hour: 18 }, { weekday: 'Sunday', hour: 18 }));
  ok(!isSendTime({ send_day: 'Sunday', send_hour: 18 }, { weekday: 'Sunday', hour: 17 }));
  ok(!isSendTime({ send_day: 'Monday', send_hour: 18 }, { weekday: 'Sunday', hour: 18 }));
  ok(isSendTime({}, { weekday: 'Sunday', hour: 18 }), 'unset falls back to Sunday 6 PM');
  ok(isSendTime({ send_day: 'Funday', send_hour: 99 }, { weekday: 'Sunday', hour: 18 }), 'bad values fall back too');
  ok(isSendTime({ send_day: 'Friday', send_hour: 0 }, { weekday: 'Friday', hour: 0 }), 'midnight is a real hour');
});
check('the week runs Monday to Sunday', () => {
  eq(weekAround('2026-12-13', 'Sunday'), { start: '2026-12-07', end: '2026-12-13' });
  eq(weekAround('2026-12-07', 'Monday'), { start: '2026-12-07', end: '2026-12-13' });
  eq(weekAround('2026-12-31', 'Thursday'), { start: '2026-12-28', end: '2027-01-03' });
});
check('practices count team practice days, not just the athlete\'s own check-ins', () => {
  const lineups = [
    { practice_date: '2026-12-07', published_at: 'x' },
    { practice_date: '2026-12-09', published_at: 'x' },
    { practice_date: '2026-12-10', published_at: null },
  ];
  const checkIns = [
    { user_id: 'a', date: '2026-12-07', status: 'present' },
    { user_id: 'b', date: '2026-12-09', status: 'present' },
    { user_id: 'b', date: '2026-12-11', status: 'present' },
  ];
  const base = { weekStart: '2026-12-07', through: '2026-12-13', lineups, checkIns };
  eq(weekPracticeCount({ ...base, athleteId: 'a' }), { attended: 1, total: 3, excused: 0 });
  eq(weekPracticeCount({ ...base, athleteId: 'b' }), { attended: 2, total: 3, excused: 0 });
  eq(weekPracticeCount({ ...base, athleteId: 'a', excusedDates: new Set(['2026-12-09']) }),
    { attended: 1, total: 2, excused: 1 }, 'a day they said they\'d miss is not held against them');
  eq(weekPracticeCount({ ...base, athleteId: 'a', through: '2026-12-08' }),
    { attended: 1, total: 1, excused: 0 }, 'practices later in the week are not counted yet');
});
check('the practices box never shows 0/0', () => {
  eq(practiceLabel({ attended: 0, total: 0 }), 'No practices');
  eq(practiceLabel({ attended: 3, total: 4 }), '3/4');
});

// ── Plan prices ─────────────────────────────────────────────────────────────
console.log('\nPlan prices');
check('server prices match the prices shown on the site', () => {
  const ids: Record<string, string> = { '30': '30', '75': '75', '150': '150', '150plus': '150plus' };
  for (const tier of TEAM_TIERS) {
    const size = ids[tier.id];
    eq(resolvePlan('team', size, 'month').amount, tier.monthly * 100, `monthly ${tier.id}`);
    eq(resolvePlan('team', size, 'year').amount, annualPrice(tier) * 100, `yearly ${tier.id}`);
  }
  eq(SERVER_ANNUAL_MONTHS, ANNUAL_MONTHS);
});
check('a team plan needs a known size and interval', () => {
  const throws = (f: () => unknown) => { try { f(); return false; } catch { return true; } };
  ok(throws(() => resolvePlan('team', null)));
  ok(throws(() => resolvePlan('team', '40')));
  ok(throws(() => resolvePlan('team', '30', 'week')));
  ok(throws(() => resolvePlan('pro', null)), 'the old individual plans are gone');
  ok(throws(() => resolvePlan('elite_team', '30')));
  eq(resolvePlan('team', '30').interval, 'month', 'monthly unless asked');
  ok(resolvePlan('team', '150plus').isTeam);
});
check('roster size picks the smallest plan that fits', () => {
  eq([1, 30, 31, 75, 76, 150, 151, 400].map(teamSizeFor), ['30', '30', '75', '75', '150', '150', '150plus', '150plus']);
});

// ── In-app notifications ────────────────────────────────────────────────────
console.log('\nIn-app notifications');
check('the app never writes another user\'s notification directly', () => {
  const root = join(__dirname, '../../src');
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(name) || p.includes('integrations/supabase')) continue;
      const text = readFileSync(p, 'utf8').replace(/\s+/g, '');
      if (/from\(["']notifications["']\)\.(insert|upsert)/.test(text)) offenders.push(p.slice(root.length + 1));
    }
  };
  walk(root);
  eq(offenders, [], 'use notifyUser() from src/lib/notify.ts');
});
check('the notify_user migration only allows known kinds and drops the open insert policy', () => {
  const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261213000001_notify_user_rpc.sql'), 'utf8');
  ok(sql.includes('DROP POLICY IF EXISTS "Authenticated users can insert notifications"'));
  ok(/WITH CHECK \(auth\.uid\(\) = user_id\)/.test(sql));
  for (const kind of ['friend_request', 'friend_accepted', 'workout_share', 'practice_results', 'coach_follow']) {
    ok(sql.includes(`WHEN '${kind}'`), kind);
  }
  ok(/ELSE\s+RETURN false;/.test(sql), 'unknown kinds are refused');
  ok(sql.includes('REVOKE ALL ON FUNCTION public.notify_user(uuid, text, uuid) FROM public, anon'));
});

// ── Edge cases across the coach tools ──────────────────────────────────────
console.log('\nedge cases');
check('the team clock is right on the morning clocks spring forward', () => {
  // 2026-03-08 07:30 UTC is 3:30 AM daylight time in New York
  eq(localClock(new Date('2026-03-08T07:30:00Z'), 'America/New_York').minutes, 3 * 60 + 30);
  eq(localClock(new Date('2026-11-01T05:30:00Z'), 'America/New_York').minutes, 60 + 30, 'and when they fall back');
});
check('a team with nobody on the roster has no no-shows', () => {
  const r = findNoShows({ roster: [] });
  eq([r.noShows.length, r.excused.length, r.checkedIn.length], [0, 0, 0]);
});
check('an empty team still gets a valid calendar', () => {
  const ics = buildTeamCalendar({ teamName: 'Empty', timeZone: 'America/New_York', now: new Date('2026-12-11T12:00:00Z'), lineups: [], events: [] });
  ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  eq((ics.match(/BEGIN:VEVENT/g) || []).length, 0);
});
check('a calendar with a bad time zone falls back instead of breaking', () => {
  const ics = buildTeamCalendar({
    teamName: 'T', timeZone: 'Mars/Olympus', now: new Date('2026-12-11T12:00:00Z'),
    lineups: [{ practice_date: '2026-12-14', published_at: 'x', practice_start_time: '06:00' }], events: [],
  });
  ok(ics.includes('DTSTART:20261214T110000Z'), 'treated as New York time');
});
check('an event that runs past midnight ends the next day', () => {
  const ics = buildTeamCalendar({
    teamName: 'T', timeZone: 'America/New_York', now: new Date('2026-12-11T12:00:00Z'), lineups: [],
    events: [{ id: 'e1', title: 'Overnight erg-a-thon', date: '2026-12-19', start_time: '20:00', end_time: '02:00' }],
  });
  ok(ics.includes('DTSTART:20261220T010000Z') && ics.includes('DTEND:20261220T070000Z'));
});
check('a coach-only roster gives no attendance rate, not 0%', () => {
  const s = buildWeeklySummary({ weekStart: '2026-12-07', roster: [{ user_id: 'k', name: 'Coach', role: 'coach' }], lineups: wkLineups, checkIns: [] });
  eq(s.attendanceRate, null); eq(s.missedTwoPlus, []);
});
check('an absence counts on its first and last day only', () => {
  const x = excusedChecker([{ user_id: 'a', start_date: '2026-12-14', end_date: '2026-12-16', reason: 'exam' }]);
  eq(['2026-12-13', '2026-12-14', '2026-12-16', '2026-12-17'].map((d) => x('a', d)), [false, true, true, false]);
  ok(!x('b', '2026-12-15'), 'only for that athlete');
  eq(validateAbsence({ start_date: '2026-12-11', end_date: '2026-12-11', reason: 'other' }, '2026-12-11'), null, 'today is allowed');
});
check('SpeedCoach files saved by Excel (with a byte order mark) still import', () => {
  const text = readFileSync(join(__dirname, 'fixtures/speedcoach-intervals.csv'), 'utf8');
  const r = parseSpeedCoachCsv('﻿' + text);
  ok(r.ok, (r as any).error);
});
check('empty and cut-off SpeedCoach files are refused, not crashed on', () => {
  for (const t of ['', '\n\n', 'Session Information:,,,\nName:,x,,']) {
    const r = parseSpeedCoachCsv(t);
    ok(!r.ok, `accepted ${JSON.stringify(t)}`);
  }
  const head = readFileSync(join(__dirname, 'fixtures/speedcoach-intervals.csv'), 'utf8').split(/\r?\n/);
  const cut = head.slice(0, head.findIndex((l) => l.startsWith('Interval Summaries')) + 4).join('\n');
  const r = parseSpeedCoachCsv(cut);
  ok(!r.ok || r.session.pieces.length === 0, 'a file with no piece rows imports nothing');
});
check('a parent email for a week with no practices says so', () => {
  const c = weekPracticeCount({ athleteId: 'a', weekStart: '2026-12-21', through: '2026-12-27', lineups: [], checkIns: [] });
  eq(c, { attended: 0, total: 0, excused: 0 }); eq(practiceLabel(c), 'No practices');
});

// ── Boathouse check-in ──────────────────────────────────────────────────────
console.log('\nboathouse check-in');
const bhMembers = [
  { user_id: 'a', profile: { full_name: 'Avery Stone', role: 'athlete' } },
  { user_id: 'b', profile: { full_name: 'blake moss', role: 'athlete' } },
  { user_id: 'c', profile: { full_name: 'Casey Lee', role: 'coxswain' } },
  { user_id: 'd', profile: { username: 'drew', role: 'athlete' } },
  { user_id: 'e', profile: { full_name: 'Eli Park', role: 'athlete' } },
  { user_id: 'k', profile: { full_name: 'Coach Kim', role: 'coach' } },
  { user_id: 'a', profile: { full_name: 'Avery Stone', role: 'athlete' } },
];
check('the screen shows athletes and coxes once each, coaches left out, by name', () => {
  const t = checkInTiles(bhMembers, []);
  eq(t.map((x) => x.name), ['Avery Stone', 'blake moss', 'Casey Lee', 'drew', 'Eli Park']);
  eq(t.map((x) => x.initials), ['AS', 'BM', 'CL', 'D', 'EP']);
  eq(initialsOf('  '), '?');
  eq(displayName({ user_id: 'x', profile: null }), 'Unnamed');
});
check('only an arrival counts as in; "I\'ll be there" is coming', () => {
  const t = checkInTiles(bhMembers, [
    { user_id: 'a', status: 'present', arrived_at: '2026-12-11T10:58:00Z' },
    { user_id: 'b', status: 'present', arrived_at: null },
    { user_id: 'c', status: 'absent' },
    { user_id: 'e', status: 'absent', arrived_at: '2026-12-11T11:02:00Z' },
  ], new Map([['d', 'College visit'], ['e', 'Exam or school']]));
  const by = Object.fromEntries(t.map((x) => [x.user_id, [x.state, x.note ?? '']]));
  eq(by, {
    a: ['in', ''], b: ['coming', "Said they're coming"], c: ['cant', "Said they can't make it"],
    d: ['away', 'College visit'], e: ['in', ''],
  });
  eq(countIn(t), { in: 2, total: 3 }, 'away and can\'t-make-it are not expected, unless they showed up');
});
check('finding your name', () => {
  const t = checkInTiles(bhMembers, []);
  eq(filterTiles(t, 'mo').map((x) => x.user_id), ['b'], 'matches the last name');
  eq(filterTiles(t, 'AV').map((x) => x.user_id), ['a'], 'ignores case');
  eq(filterTiles(t, '  ').length, 5);
  eq(filterTiles(t, 'zz'), []);
});
check('codes, countdown and messages', () => {
  eq(cleanCode(' 48 21 '), '4821'); eq(cleanCode('482'), null); eq(cleanCode('48210'), null); eq(cleanCode(''), null);
  const now = new Date('2026-12-11T11:00:00Z');
  eq(secondsLeft('2026-12-11T11:01:30Z', now), 90); eq(secondsLeft('2026-12-11T10:59:00Z', now), 0);
  eq(secondsLeft(null, now), 0); eq(secondsLeft('soon', now), 0);
  eq(resultMessage('checked_in', 'Avery'), { text: 'Avery is checked in.', ok: true });
  ok(!resultMessage('wrong_code').ok && !resultMessage('too_many_tries').ok && !resultMessage(undefined).ok);
  eq(resultMessage('already').text, 'You were already checked in.');
});
check('once anyone checks in at the boathouse, the no-show alert goes by arrivals', () => {
  const roster = [{ user_id: 'a', name: 'Avery' }, { user_id: 'b', name: 'Blake' }, { user_id: 'c', name: 'Casey' }];
  const replies = [{ user_id: 'a', status: 'present' }, { user_id: 'b', status: 'present' }];
  eq(findNoShows({ roster, checkIns: replies }).noShows.map((m) => m.user_id), ['c'], 'without the screen, a reply counts');
  const withScreen = [{ user_id: 'a', status: 'present', arrived_at: 'x' }, { user_id: 'b', status: 'present' }];
  ok(usesBoathouseCheckIn(withScreen) && !usesBoathouseCheckIn(replies));
  eq(findNoShows({ roster, checkIns: withScreen }).noShows.map((m) => m.user_id), ['b', 'c'], 'saying yes but not arriving is a no-show');
});
check('team dates are local, not UTC', () => {
  // 8:30 PM in New York on Dec 11 is already Dec 12 in UTC
  const d = new Date(2026, 11, 11, 20, 30);
  eq(localToday(d), '2026-12-11');
  eq(localToday(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
});
check('the app writes nothing to attendance on anyone else\'s behalf', () => {
  const root = join(__dirname, '../../src');
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(name)) continue;
      const text = readFileSync(p, 'utf8').replace(/\s+/g, '');
      if (/arrived_at:/.test(text) && /from\(["']attendance["']\)\.(insert|upsert|update)/.test(text)) hits.push(p);
    }
  };
  walk(root);
  eq(hits, [], 'arrivals are written only by the database functions');
});

// ── Go or no-go conditions ──────────────────────────────────────────────────
console.log('\ngo or no-go conditions');
const fxHours = (rows: [string, number | null, number | null, number | null, number | null][]) => ({
  hourly: {
    time: rows.map((r) => r[0]),
    wind_speed_10m: rows.map((r) => r[1]),
    wind_gusts_10m: rows.map((r) => r[2]),
    weather_code: rows.map((r) => r[3]),
    temperature_2m: rows.map((r) => r[4]),
    precipitation_probability: rows.map(() => 10),
  },
});
const calm = fxHours([
  ['2026-12-11T04:00', 3, 6, 0, 38], ['2026-12-11T05:00', 4, 7, 1, 39], ['2026-12-11T06:00', 5, 9, 2, 40],
  ['2026-12-11T07:00', 6, 10, 3, 41], ['2026-12-11T08:00', 7, 11, 3, 42], ['2026-12-11T09:00', 30, 45, 95, 44],
]);
check('the forecast address asks for mph and °F in the boathouse\'s own time', () => {
  const u = new URL(forecastUrl(42.50011, -70.85781));
  eq(u.host, 'api.open-meteo.com');
  eq([u.searchParams.get('latitude'), u.searchParams.get('longitude')], ['42.5001', '-70.8578']);
  eq([u.searchParams.get('wind_speed_unit'), u.searchParams.get('temperature_unit'), u.searchParams.get('timezone')], ['mph', 'fahrenheit', 'auto']);
  ok(new URL(geocodeUrl('  Marblehead ' + 'x'.repeat(200))).searchParams.get('name')!.length <= 80, 'place searches are cut short');
});
check('place search results become "Town, State, Country" and junk is skipped', () => {
  eq(parsePlaces({ results: [
    { name: 'Marblehead', admin1: 'Massachusetts', country: 'United States', latitude: 42.5, longitude: -70.86 },
    { name: 'Nowhere', latitude: 200, longitude: 0 },
    { name: 'Singapore', admin1: 'Singapore', country: 'Singapore', latitude: 1.29, longitude: 103.85 },
  ] }), [
    { name: 'Marblehead, Massachusetts, United States', latitude: 42.5, longitude: -70.86 },
    { name: 'Singapore', latitude: 1.29, longitude: 103.85 },
  ]);
  eq(parsePlaces(null), []);
  eq(parsePlaces({ results: 'nope' }), []);
  eq([validLatLon(0, 0), validLatLon(91, 0), validLatLon(NaN, 0), validLatLon('1', 2)], [true, false, false, false]);
});
check('the forecast is read hour by hour; bad values become blanks', () => {
  const h = parseForecast(fxHours([['2026-12-11T06:00', 5, null, 2, 40], ['bad', 1, 1, 1, 1]]));
  eq(h, [{ time: '2026-12-11T06:00', wind: 5, gust: null, code: 2, temp: 40, rain: 10 }]);
  eq(parseForecast({}), []);
  eq(parseForecast('<html>'), []);
});
check('the practice window starts an hour early and runs the practice length', () => {
  eq(practiceWindow('2026-12-11', 6 * 60, 4 * 60 + 30, 2), { from: '2026-12-11T05:00', to: '2026-12-11T08:00', label: 'practice at 6:00 AM' });
  eq(practiceWindow('2026-12-11', 15 * 60 + 30, 0, 1.5).from, '2026-12-11T14:00');
  eq(practiceWindow('2026-12-11', 23 * 60, 0, 2).to, '2026-12-12T01:00', 'a late practice runs past midnight');
  eq(practiceWindow('2026-12-11', null, 13 * 60 + 20, 2), { from: '2026-12-11T13:00', to: '2026-12-11T15:20', label: 'the next few hours' });
});
check('calm water in the practice window is a go; a storm after practice does not count', () => {
  const r = evaluateConditions({ hours: parseForecast(calm), window: practiceWindow('2026-12-11', 6 * 60, 0, 2), limits: null });
  eq(r.status, 'go');
  eq([r.peakWind, r.peakGust, r.airTemp, r.hours.length], [7, 11, 39, 4]);
  eq(r.reasons, []);
});
check('wind over the limit is a no-go, close to it is caution, worst reason first', () => {
  const win = practiceWindow('2026-12-11', 6 * 60, 0, 2);
  const hours = parseForecast(calm);
  const caution = evaluateConditions({ hours, window: win, limits: { max_wind_mph: 8, max_gust_mph: 40 } });
  eq(caution.status, 'caution');
  eq(caution.reasons[0].text, 'Wind up to 7 mph, close to your 8 mph limit.');
  const nogo = evaluateConditions({ hours, window: win, limits: { max_wind_mph: 8, max_gust_mph: 10 } });
  eq(nogo.status, 'no_go');
  eq(nogo.reasons.map((r) => r.level), ['no_go', 'caution']);
  eq(nogo.reasons[0].text, 'Gusts up to 11 mph, over your 10 mph limit.');
});
check('thunder in the window is a no-go unless the coach turned that off', () => {
  const hours = parseForecast(calm);
  const win = practiceWindow('2026-12-11', 8 * 60, 0, 2);
  const r = evaluateConditions({ hours, window: win, limits: { max_wind_mph: 60, max_gust_mph: 80 } });
  eq(r.status, 'no_go');
  ok(r.reasons.some((x) => x.text === 'Thunderstorms forecast around 9 AM.'));
  eq(evaluateConditions({ hours, window: win, limits: { max_wind_mph: 60, max_gust_mph: 80, stop_for_lightning: false } }).status, 'go');
});
check('the water minimum: cold water is a no-go, no reading is caution, no minimum ignores it', () => {
  const hours = parseForecast(calm);
  const win = practiceWindow('2026-12-11', 6 * 60, 0, 2);
  const lim = { min_water_temp_f: 50 };
  eq(evaluateConditions({ hours, window: win, limits: lim, waterTempF: 44 }).reasons[0].text, 'Water is 44°F, under your 50°F minimum.');
  eq(evaluateConditions({ hours, window: win, limits: lim, waterTempF: 44 }).status, 'no_go');
  eq(evaluateConditions({ hours, window: win, limits: lim, waterTempF: null }).status, 'caution');
  eq(evaluateConditions({ hours, window: win, limits: lim, waterTempF: 55 }).status, 'go');
  eq(evaluateConditions({ hours, window: win, limits: null, waterTempF: 33 }).status, 'go');
});
check('no forecast for the window says so instead of guessing', () => {
  const r = evaluateConditions({ hours: parseForecast(calm), window: practiceWindow('2026-12-13', 6 * 60, 0, 2), limits: null });
  eq(r.status, 'unknown');
  eq(evaluateConditions({ hours: [], window: practiceWindow('2026-12-11', 6 * 60, 0, 2), limits: null }).status, 'unknown');
});
check('hours read as a clock and saved limits are cleaned up', () => {
  eq(['2026-12-11T00:00', '2026-12-11T09:00', '2026-12-11T12:00', '2026-12-11T15:00'].map(hourLabel), ['12 AM', '9 AM', '12 PM', '3 PM']);
  eq(limitsFrom(null), DEFAULT_LIMITS);
  eq(limitsFrom({ max_wind_mph: '12', max_gust_mph: -4, min_water_temp_f: '50', stop_for_lightning: false, practice_hours: 99 }),
    { max_wind_mph: 12, max_gust_mph: 25, min_water_temp_f: 50, stop_for_lightning: false, practice_hours: 2 });
});

// ── Seat swap ───────────────────────────────────────────────────────────────
console.log('\nseat swap');
const swMembers = [
  { user_id: 'ada', name: 'Ada', role: 'athlete' },
  { user_id: 'ben', name: 'Ben', role: 'athlete' },
  { user_id: 'cox', name: 'Cox Lee', role: 'coxswain' },
  { user_id: 'dev', name: 'Dev', role: 'athlete' },
  { user_id: 'eve', name: 'Eve', role: 'athlete' },
  { user_id: 'fay', name: 'Fay', role: 'athlete' },
  { user_id: 'gus', name: 'Gus', role: 'athlete' },
  { user_id: 'kim', name: 'Coach Kim', role: 'coach' },
  { user_id: 'dev', name: 'Dev', role: 'athlete' },
];
const swLineups = [
  { id: 'l1', seats: [{ seat_number: 1, user_id: 'ada', name: 'Ada' }, { seat_number: 2, user_id: 'ben', name: 'Ben' }] },
  { id: 'l2', seats: [{ seat_number: 1, user_id: 'gus', name: 'Gus' }, 'junk', { seat_number: 'x', user_id: 'q' }] },
  { id: 'l3', seats: null },
];
check('finds the seat a person holds, and names seats plainly', () => {
  eq([seatOf(swLineups[0].seats, 'ben'), seatOf(swLineups[0].seats, 'gus'), seatOf(null, 'ada')], [2, null, null]);
  eq([seatLabel(0), seatLabel(4)], ['cox seat', '4 seat']);
});
check('subs are teammates not in a boat, best first: here, then coming, then unknown', () => {
  const c = subCandidates({
    members: swMembers, lineups: swLineups, seatNumber: 1, requesterId: 'ada',
    attendance: [
      { user_id: 'fay', status: 'present', arrived_at: '2026-12-11T10:00:00Z' },
      { user_id: 'dev', status: 'present', arrived_at: null },
      { user_id: 'eve', status: 'absent', arrived_at: null },
    ],
  });
  eq(c.map((x) => [x.user_id, x.why]), [['fay', 'At the boathouse'], ['dev', "Said they're coming"], ['cox', "Hasn't said, coxes"]]);
});
check('away athletes are left out; a cox seat offers coxes first', () => {
  const c = subCandidates({ members: swMembers, lineups: swLineups, seatNumber: 0, requesterId: 'ada', awayIds: ['eve'] });
  eq(c.map((x) => x.user_id), ['cox', 'dev', 'fay']);
  eq(c[1].why, "Hasn't said, rows");
});
check('every swap answer has a plain message', () => {
  for (const code of ['requested', 'already', 'cancelled', 'filled', 'not_in_lineup', 'not_published', 'past', 'not_open', 'seat_changed', 'sub_not_on_team', 'sub_busy']) {
    ok(swapMessage(code).text.length > 10, code);
  }
  eq(swapMessage('filled').ok, true);
  eq(swapMessage('sub_busy').ok, false);
  eq(swapMessage(undefined).text, "That didn't go through. Try again.");
});

// ── Parent view ─────────────────────────────────────────────────────────────
console.log('\nparent view');
const pvJson = [{
  link_id: 'l1', athlete_name: 'Dev Rao', team_name: 'Team T', today: '2026-12-11',
  practices: [
    { date: '2026-12-12', start_time: '06:00:00', boat: 'Varsity 4+', boat_class: '4+', seat: 2 },
    { date: '2026-12-11', start_time: '15:30:00', boat: 'Single', seat: 0 },
    { date: 'garbage', start_time: '06:00:00' },
  ],
  events: [{ title: 'Erg test', type: 'erg_testing', date: '2026-12-12', start_time: '05:30:00', end_time: '07:00:00', location: 'Boathouse' }],
  races: [{ name: 'Head of the Charles', date: '2026-12-21', boat_class: '4+', seat: 4 }],
  regattas: [{ name: 'Snow Row', date: '2026-12-21', end_date: '2026-12-22', location: 'Hull, MA' }],
}, { athlete_name: 'no link id' }, 'junk'];
check('the parent overview becomes one list in date and time order', () => {
  const [a, ...rest] = parseParentOverview(pvJson);
  eq(rest, [], 'rows without a link are dropped');
  eq([a.athlete_name, a.team_name, a.today], ['Dev Rao', 'Team T', '2026-12-11']);
  eq(a.items.map((i) => [i.date, i.time, i.title, i.detail]), [
    ['2026-12-11', '3:30 PM', 'Practice', 'Single, Coxing'],
    ['2026-12-12', '5:30 AM', 'Erg test', 'until 7:00 AM, Boathouse'],
    ['2026-12-12', '6:00 AM', 'Practice', 'Varsity 4+, 2 seat'],
    ['2026-12-21', null, 'Snow Row', 'Hull, MA, through 2026-12-22'],
    ['2026-12-21', null, 'Head of the Charles', '4+, 4 seat'],
  ]);
  eq(parseParentOverview(null), []);
  eq(parseParentOverview({ not: 'a list' }), []);
});
check('days read as Today, Tomorrow or a short date', () => {
  eq([dayLabel('2026-12-11', '2026-12-11'), dayLabel('2026-12-12', '2026-12-11'), dayLabel('2026-12-14', '2026-12-11'),
    dayLabel('2027-01-01', '2026-12-31')], ['Today', 'Tomorrow', 'Mon, Dec 14', 'Tomorrow']);
  eq(byDay(parseParentOverview(pvJson)[0].items).map((d) => [d.date, d.items.length]),
    [['2026-12-11', 1], ['2026-12-12', 2], ['2026-12-21', 2]]);
  eq([timeLabel('18:05:00'), timeLabel(null), timeLabel('nope'), seatText(0), seatText(3), seatText('3')],
    ['6:05 PM', null, null, 'Coxing', '3 seat', null]);
});
check('parent codes are cleaned up as typed, and every answer has a message', () => {
  eq([cleanParentCode(' ab3d-ef7h '), cleanParentCode('ABCD EF0H'), cleanParentCode('ABC'), cleanParentCode('')],
    ['AB3DEF7H', null, null, null], 'letters O and I and digits 0 and 1 are never in a code');
  for (const c of ['linked', 'wrong_code', 'expired', 'used', 'own_athlete', 'too_many_tries']) ok(parentCodeMessage(c).text.length > 5, c);
  eq(parentCodeMessage('linked').ok, true);
  eq(parentInviteNote('Maria Rao', 'Dev Rao', 'AB3DEF7H', 'https://example.test/parent', 'Dec 25'),
    "Hi Maria, you can follow Dev Rao's practices and races on CrewSync. Sign in or create an account at https://example.test/parent, then enter this code: AB3DEF7H. It works once and expires Dec 25.");
});

console.log('\nmake-ups, captains, polls and race plans');
check('make-ups are cleaned up, owed first, newest first', () => {
  const list = parseMakeups([
    { user_id: 'a', name: 'Ada', missed_date: '2026-12-08', title: 'Practice workout', detail: '3 x 2k', status: 'done', note: 'home erg' },
    { user_id: 'b', name: 'Ben', missed_date: '2026-12-07', title: '60 min', detail: null, status: 'owed' },
    { user_id: 'c', name: 'Cy', missed_date: '2026-12-09', title: null, status: 'owed' },
    { user_id: 'd', missed_date: 'nope', status: 'owed' }, null, 'junk',
  ]);
  eq(list.map((m) => m.name), ['Cy', 'Ben', 'Ada']);
  eq(list[0].title, 'Practice workout');
  eq(makeupCounts(list), '2 owed, 1 done');
  eq(makeupCounts([]), 'Nobody owes a make-up');
  eq(shortDay('2026-12-09'), 'Wed, Dec 9');
  eq(parseMakeups({}), []);
  for (const r of ['done', 'excused', 'cleared', 'not_owed', null]) ok(makeupMessage(r).text.length > 5, String(r));
  eq(makeupMessage('done').ok, true);
});
check('captain attendance answers read plainly', () => {
  eq(attendanceMessage('marked', 'Ada', 'present'), { text: 'Ada marked here.', ok: true });
  eq(attendanceMessage('marked', 'Ada', 'absent').text, 'Ada marked not here.');
  eq(attendanceMessage('not_on_team', 'Ada', 'present').ok, false);
});
check('a poll needs a question and 2 to 6 different answers', () => {
  eq(cleanPoll(' Saturday? ', [' 7 AM ', '8 AM', '', '7 am']), { question: 'Saturday?', options: ['7 AM', '8 AM'] });
  ok('error' in cleanPoll('', ['a', 'b']));
  ok('error' in cleanPoll('Q', ['a', 'A']));
  ok('error' in cleanPoll('Q', ['1', '2', '3', '4', '5', '6', '7']));
});
check('poll counts use one vote each, and list who has not answered', () => {
  const roster = [{ user_id: 'a', name: 'Ada' }, { user_id: 'b', name: 'Ben' }, { user_id: 'c', name: 'Cy' }];
  const t = tallyPoll(['7', '8'], [{ user_id: 'a', choice: 1 }, { user_id: 'a', choice: 0 }, { user_id: 'b', choice: 1 }, { user_id: 'x', choice: 9 }], roster, 'a');
  eq(t, { counts: [0, 2], total: 2, waiting: ['Cy'], mine: 1 });
  eq(tallyPoll(null, [], roster, null).counts, []);
  const now = new Date('2026-12-11T12:00:00Z');
  eq([pollIsOpen(null, now), pollIsOpen('2026-12-11T11:59:00Z', now), pollIsOpen('2026-12-12T00:00:00Z', now)], [true, false, true]);
  for (const r of ['voted', 'closed', 'bad_choice', 'not_on_team', undefined]) ok(voteMessage(r).text.length > 5, String(r));
});
check('race plans show on race day and the day before', () => {
  eq([raceIsSoon('2026-12-11', '2026-12-11'), raceIsSoon('2026-12-12', '2026-12-11'), raceIsSoon('2026-12-13', '2026-12-11'),
    raceIsSoon('2027-01-01', '2026-12-31'), raceIsSoon(null, '2026-12-11')], ['today', 'tomorrow', null, 'tomorrow', null]);
  eq([hasRacePlan(null), hasRacePlan({ moves: '  ' }), hasRacePlan({ sprint_plan: 'Go at 500' })], [false, false, true]);
  eq(RACE_PLAN_PARTS.length, 5);
  for (const r of ['saved', 'not_allowed', 'no_lineup', null]) ok(racePlanMessage(r).text.length > 5, String(r));
});
check('a saved race lineup keeps the cox as seat 0', () => {
  const seats = [{ seat_number: 1, user_id: 'a' }, { seat_number: 2, user_id: 'b' }];
  eq(seatsWithCox(seats, { user_id: 'c', name: 'Cox Lee' }).map((s) => s.seat_number), [0, 1, 2]);
  eq(seatsWithCox(seats, { user_id: 'c' })[0], { seat_number: 0, user_id: 'c', name: 'Cox' });
  eq(seatsWithCox([{ seat_number: 0, user_id: 'old' }, ...seats], { user_id: 'c', name: 'C' }).filter((s) => s.seat_number === 0).length, 1);
  eq(seatsWithCox(seats, null), seats);
  eq(seatsWithCox(null, null), []);
});


// ── AI lineup suggestion ────────────────────────────────────────────────────
console.log('\nAI lineup suggestion');
const POOL = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'x'];
const reply = (text: string, stop = 'end_turn') => ({ stop_reason: stop, content: [{ type: 'text', text }] });
check('the Dec 11 failure: broken JSON gives a try-again message, not a crash', () => {
  // The shape the old prose prompt invited; JSON.parse threw on it live.
  const broken = '{\n  "seats": [{"seat_number": 1, "user_id": "a", "name": "A", "rationale": "r"}],\n  "cox": {"user_id": "x", "name": "X", "rationale": "r"} or null if no cox,\n  "balance_score": 80\n}';
  const r = readLineupResponse(reply(broken), { boatClass: '8+', athleteIds: POOL });
  eq(r.ok, false); ok(!r.ok && r.reason === 'unreadable');
  ok(!r.ok && /try again/i.test(r.message) && !/SyntaxError|position/.test(r.message), 'plain message');
});
check('a cut-off or refused reply is not shown', () => {
  eq((readLineupResponse(reply('{"seats": [', 'max_tokens'), { boatClass: '4+', athleteIds: POOL }) as any).reason, 'cut_off');
  eq((readLineupResponse(reply('', 'refusal'), { boatClass: '4+', athleteIds: POOL }) as any).reason, 'refused');
  eq((readLineupResponse({}, { boatClass: '4+', athleteIds: POOL }) as any).reason, 'unreadable');
});
check('a good 8+ reply keeps 8 rowing seats and the cox apart', () => {
  const seats = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id, i) => ({ seat_number: i + 1, user_id: id, name: id.toUpperCase(), rationale: 'r' }));
  const body = { seats, cox: { user_id: 'x', name: 'X', rationale: 'r' }, balance_score: 140, balance_notes: 'n', overall_rationale: 'o' };
  const r = readLineupResponse(reply(JSON.stringify(body)), { boatClass: '8+', athleteIds: POOL });
  ok(r.ok);
  if (r.ok) {
    eq(r.suggestion.seats.map((s) => s.seat_number), [1, 2, 3, 4, 5, 6, 7, 8]);
    eq(r.suggestion.cox?.user_id, 'x');
    eq(r.suggestion.balance_score, 100, 'clamped');
  }
});
check('unknown athletes, repeats and impossible seats are dropped', () => {
  const body = { seats: [
    { seat_number: 1, user_id: 'a', name: 'A', rationale: '' },
    { seat_number: 2, user_id: 'a', name: 'A', rationale: '' },        // repeat athlete
    { seat_number: 3, user_id: 'zz', name: 'Ghost', rationale: '' },   // not on the team
    { seat_number: 9, user_id: 'b', name: 'B', rationale: '' },        // an 8+ has no seat 9
    { seat_number: 4, user_id: 'x', name: 'X', rationale: '' },        // already the cox
  ], cox: { user_id: 'x', name: 'X', rationale: '' }, balance_score: 50, balance_notes: '', overall_rationale: '' };
  const r = readLineupResponse(reply(JSON.stringify(body)), { boatClass: '8+', athleteIds: POOL });
  ok(r.ok);
  if (r.ok) eq(r.suggestion.seats.map((s) => [s.seat_number, s.user_id]), [[1, 'a']]);
  const none = readLineupResponse(reply(JSON.stringify({ ...body, seats: [] })), { boatClass: '8+', athleteIds: POOL });
  eq((none as any).reason, 'empty');
});
check('boats without a cox get none, matching the app', () => {
  eq([rowerCountFor('8+'), rowerCountFor('4+'), rowerCountFor('4-'), rowerCountFor('2x'), rowerCountFor('2-'), rowerCountFor('1x')], [8, 4, 4, 2, 2, 1]);
  eq([hasCoxFor('8+'), hasCoxFor('4-'), hasCoxFor('2-'), hasCoxFor('1x')], [true, false, true, false]);
  const body = { seats: [{ seat_number: 1, user_id: 'a', name: 'A', rationale: '' }], cox: { user_id: 'b', name: 'B', rationale: '' }, balance_score: 1, balance_notes: '', overall_rationale: '' };
  const r = readLineupResponse(reply(JSON.stringify(body)), { boatClass: '1x', athleteIds: POOL });
  ok(r.ok && r.suggestion.cox === null);
});
check('the prompt numbers rowing seats from 1 and keeps the cox out of them', () => {
  const p = buildLineupPrompt('8+', [], [{ id: 'a' }]);
  ok(p.includes('numbered 1 to 8') && p.includes('not one of the rowing seats'));
  ok(!p.includes('seat 1 is coxswain'));
  ok(buildLineupPrompt('4-', [], []).includes('set "cox" to null'));
});
check('the output schema meets the structured-output rules', () => {
  const walk = (s: any): void => {
    if (s?.type === 'object') { eq(s.additionalProperties, false, 'additionalProperties'); eq([...s.required].sort(), Object.keys(s.properties).sort(), 'required'); Object.values(s.properties).forEach(walk); }
    if (s?.items) walk(s.items);
    if (s?.anyOf) s.anyOf.forEach(walk);
    for (const bad of ['minimum', 'maximum', 'minLength', 'maxLength']) ok(!(s && bad in s), bad);
  };
  walk(LINEUP_SCHEMA);
});

// ── summary ─────────────────────────────────────────────────────────────────
async function asyncChecks() {
  // serverMessage reads the { error } body a function sends with a non-2xx status.
  const withBody = (body: unknown) => ({ message: 'Edge Function returned a non-2xx status code',
    context: { clone: () => ({ json: async () => body }) } });
  const results = [
    await serverMessage(withBody({ error: "The AI couldn't put a lineup together this time. Please try again." })),
    await serverMessage(withBody({ nope: 1 })),
    await serverMessage({ message: 'network down' }),
    await serverMessage({ message: 'x', context: { clone: () => ({ json: async () => { throw new Error('not json'); } }) } }),
  ];
  check('a function error shows the server\'s own message', () => {
    eq(results, ["The AI couldn't put a lineup together this time. Please try again.",
      'Edge Function returned a non-2xx status code', 'network down', 'x']);
  });
}

asyncChecks().then(() => {
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log(failures.map((f) => `  - ${f}`).join('\n')); process.exit(1); }
});

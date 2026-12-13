import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectChannels, extractSections, fieldForLabel, outlineFor, parseDate, scoreBrief, storageToLines } from '../src/core/brief.ts';
import { addWorkingDays, buildPlan, campaignName, DEFAULT_LEADS, stepsFor, validateLeads, workingDaysBetween } from '../src/core/plan.ts';
import { sampleBrief } from '../src/core/sample.ts';
import { channelOf, planProgress } from '../src/core/progress.ts';

const today = '2026-12-14'; // a Monday

test('labels map to fields, longest synonym first', () => {
  assert.equal(fieldForLabel('Launch date'), 'launch');
  assert.equal(fieldForLabel('Target audience'), 'audience');
  assert.equal(fieldForLabel('Success metric'), 'metric');
  assert.equal(fieldForLabel('KPIs'), 'metric');
  assert.equal(fieldForLabel('Key message'), 'message');
  assert.equal(fieldForLabel('Background'), undefined);
  assert.equal(fieldForLabel('This is a long sentence that happens to mention the budget somewhere'), undefined);
});

test('storage format becomes headings, table rows and text', () => {
  const lines = storageToLines('<h2>Goal &amp; aim</h2><p>Sell&nbsp;40</p><table><tr><th>Owner</th><td><ac:link><ri:user ri:account-id="x" /></ac:link></td></tr></table>');
  assert.deepEqual(lines, ['# Goal & aim', 'Sell 40', 'Owner | @person']);
});

test('sections come from headings, colons and tables', () => {
  const s = extractSections(['# Goal', 'Sell 40 passes', 'more text', 'Budget: $500', 'Owner | Maya', '# Notes', 'ignored', 'Audience:', 'Past customers in town']);
  assert.equal(s.goal, 'Sell 40 passes; more text');
  assert.equal(s.budget, '$500');
  assert.equal(s.owner, 'Maya');
  assert.equal(s.audience, 'Past customers in town');
});

test('dates in common formats, next occurrence when no year', () => {
  assert.equal(parseDate('Goes live 2027-03-14', today), '2027-03-14');
  assert.equal(parseDate('March 14, 2027', today), '2027-03-14');
  assert.equal(parseDate('Mar 3rd', today), '2027-03-03');
  assert.equal(parseDate('14 March', today), '2027-03-14');
  assert.equal(parseDate('12/20', today), '2026-12-20');
  assert.equal(parseDate('2/30/2027', today), undefined);
  assert.equal(parseDate('next spring', today), undefined);
  assert.equal(parseDate('first 3/1/2027 then April 2, 2027', today), '2027-03-01');
});

test('channel detection', () => {
  assert.deepEqual(detectChannels('Email newsletter, Instagram, flyers'), ['email', 'social', 'print']);
  assert.deepEqual(detectChannels('Open house and a text to regulars'), ['event']);
  assert.deepEqual(detectChannels('SMS blast'), ['sms']);
  assert.deepEqual(detectChannels('word of mouth'), []);
});

test('the sample brief is caught on audience, goal, budget and metric', () => {
  const r = scoreBrief(sampleBrief('2027-03-15'), today);
  const by = Object.fromEntries(r.fields.map((f) => [f.key, f.state]));
  assert.deepEqual(by, { goal: 'weak', audience: 'weak', message: 'good', channels: 'good', launch: 'good', budget: 'missing', owner: 'good', metric: 'weak' });
  assert.equal(r.launchDate, '2027-03-15');
  assert.deepEqual(r.channels, ['email', 'social', 'print']);
  assert.equal(r.score, 8 + 8 + 10 + 15 + 15 + 0 + 10 + 5);
  assert.equal(r.verdict, 'almost');
  assert.equal(r.next, 'Fill in the budget. It still says "TBD".');
});

test('an empty page scores zero and asks for the goal first', () => {
  const r = scoreBrief('', today);
  assert.equal(r.score, 0);
  assert.equal(r.verdict, 'not-ready');
  assert.match(r.next!, /^Add the goal/);
  assert.ok(r.fields.every((f) => f.state === 'missing' && f.note));
});

test('a complete brief is ready', () => {
  const html = '<h2>Goal</h2><p>40 bookings by May 31</p><h2>Audience</h2><p>Past customers within 10 miles</p><h2>Offer</h2><p>Free chain clean with every tune-up</p><p>Channels: email and Instagram</p><p>Launch: April 1, 2027</p><p>Budget: $300</p><p>Owner: Maya</p><p>KPI: 40 bookings</p>';
  const r = scoreBrief(html, today);
  assert.equal(r.score, 100);
  assert.equal(r.verdict, 'ready');
  assert.equal(r.next, undefined);
});

test('placeholders and past dates are not answers', () => {
  const r = scoreBrief('<p>Owner: TBD</p><p>Launch date: 2026-01-05</p>', today);
  const owner = r.fields.find((f) => f.key === 'owner')!;
  const launch = r.fields.find((f) => f.key === 'launch')!;
  assert.equal(owner.state, 'missing');
  assert.match(owner.note!, /TBD/);
  assert.equal(launch.state, 'weak');
  assert.match(launch.note!, /already passed/);
});

test('added outline prompts do not count as answers', () => {
  const r = scoreBrief(outlineFor(['goal', 'budget']), today);
  assert.equal(r.score, 0);
  assert.match(outlineFor(['audience']), /<h2>Audience<\/h2><p><em>Fill in: Who exactly/);
});

test('working days skip weekends', () => {
  assert.equal(addWorkingDays('2026-12-14', -1), '2026-12-11'); // Mon back to Fri
  assert.equal(addWorkingDays('2026-12-11', 1), '2026-12-14');
  assert.equal(addWorkingDays('2026-12-14', -10), '2026-11-30');
  assert.equal(workingDaysBetween('2026-12-14', '2026-12-21'), 5);
  assert.equal(workingDaysBetween('2026-12-21', '2026-12-14'), -5);
});

test('plan works back from launch and flags late tasks', () => {
  const p = buildPlan('2027-03-15', ['email', 'print'], today);
  assert.equal(p.tasks.length, 4 + 3 + 3);
  assert.equal(p.tasks[0].summary, 'Sign off the brief');
  assert.equal(p.tasks[0].due, addWorkingDays('2027-03-15', -22));
  assert.equal(p.tasks.at(-1)!.summary, 'Report results against the goal');
  assert.equal(p.lateCount, 0);
  for (let i = 1; i < p.tasks.length; i++) assert.ok(p.tasks[i - 1].due <= p.tasks[i].due);

  const tight = buildPlan('2026-12-21', ['print'], today);
  assert.ok(tight.lateCount > 0);
  assert.match(tight.summary, /overdue/);
  assert.match(buildPlan('2026-12-01', [], today).summary, /passed/);
  assert.equal(buildPlan('2027-03-15', [], today).tasks.filter((t) => t.channel).length, 4 + 3); // email and social by default
});

test('campaign names drop the word brief', () => {
  assert.equal(campaignName('Spring tune-up promo brief'), 'Spring tune-up promo');
  assert.equal(campaignName('Holiday sale - campaign brief'), 'Holiday sale');
  assert.equal(campaignName('Brief'), 'Brief');
  assert.equal(campaignName('Open house'), 'Open house');
});

test('table cells wrapped in <p>, as the Confluence editor saves them, stay one row', () => {
  assert.deepEqual(storageToLines('<table><tbody><tr><th><p><strong>Owner</strong></p></th><td><p>Maya</p></td></tr></tbody></table>'), ['Owner | Maya']);
  const r = scoreBrief('<table><tbody><tr><th><p>Budget</p></th><td><p>$500</p></td></tr><tr><th><p>Owner</p></th><td><p /></td></tr></tbody></table>', today);
  assert.equal(r.fields.find((f) => f.key === 'budget')!.state, 'good');
  assert.equal(r.fields.find((f) => f.key === 'owner')!.present, true, 'an empty value cell still has its label');
});

test('a column header row is not read as a label and value', () => {
  const s = extractSections(storageToLines('<table><tr><th>Channel</th><th>Date</th><th>Owner</th></tr><tr><td>Email</td><td>3/1</td><td>Maya</td></tr></table>'));
  assert.equal(s.channels, undefined);
});

test('task lists, template placeholders and status lozenges', () => {
  const task = '<h2>Goal</h2><ac:task-list><ac:task><ac:task-id>1</ac:task-id><ac:task-status>incomplete</ac:task-status><ac:task-body>Raise awareness</ac:task-body></ac:task></ac:task-list>';
  assert.deepEqual(storageToLines(task), ['# Goal', 'Raise awareness']);
  assert.equal(scoreBrief(task, today).fields[0].state, 'weak', 'the task id is not a number in the goal');
  assert.deepEqual(storageToLines('<h2>Goal</h2><p><ac:placeholder>Type the goal here</ac:placeholder></p>'), ['# Goal']);
  const status = '<p>Budget: <ac:structured-macro ac:name="status"><ac:parameter ac:name="title">TBD</ac:parameter><ac:parameter ac:name="colour">Yellow</ac:parameter></ac:structured-macro></p>';
  assert.match(scoreBrief(status, today).fields.find((f) => f.key === 'budget')!.note!, /Marked "TBD"/);
});

test('bracketed placeholders are not answers', () => {
  assert.equal(scoreBrief('<p>Owner: [TBD]</p>', today).fields.find((f) => f.key === 'owner')!.state, 'missing');
});

test('words that only look like fields or months are not', () => {
  for (const l of ['Who we are', 'Why now', 'Date created', 'Spring promo launch', 'Lead time', 'Pre-launch checklist']) assert.equal(fieldForLabel(l), undefined, l);
  assert.equal(fieldForLabel('Who'), 'audience');
  assert.equal(fieldForLabel("Who it's for"), 'audience');
  assert.equal(fieldForLabel('Campaign launch'), 'launch');
  assert.equal(fieldForLabel('Key dates'), 'launch');
  assert.equal(scoreBrief('<h1>Spring promo launch</h1><p>We want 40 bookings by 5/31.</p>', today).launchDate, undefined);
  assert.equal(parseDate('after the marketing 2 review, April 3', today), '2027-04-03');
  assert.equal(parseDate('we may 5x it', today), undefined);
  assert.equal(parseDate('Launch 14 Mar.', today), '2027-03-14');
});

test('a goal needs a target, not just a date, quarter or year', () => {
  const goal = (g: string) => scoreBrief(`<p>Goal: ${g}</p>`, today).fields.find((f) => f.key === 'goal')!.state;
  assert.equal(goal('40 bookings by May 31'), 'good');
  assert.equal(goal('Grow sign-ups 20%'), 'good');
  assert.equal(goal('Q2 push'), 'weak');
  assert.equal(goal('Busy calendar by May 31, 2027'), 'weak');
  assert.equal(goal('Fill the calendar before 3/15'), 'weak');
  assert.equal(goal('FY27 brand refresh'), 'weak');
  // Counts that only look like years or months are still targets.
  assert.equal(goal('Sell 2000 tickets by June 1'), 'good');
  assert.equal(goal('50 marketing qualified leads'), 'good');
  assert.equal(goal('25 decision makers at the expo'), 'good');
  assert.equal(goal('5k visits'), 'good');
  assert.equal(goal('$2,000 in sales'), 'good');
  assert.equal(goal('Busy March 2027'), 'weak');
  assert.equal(goal('Spring push Q2 2027'), 'weak');
  assert.equal(goal('Brand refresh 2027'), 'weak');
});

test('lead times: validation and stretched steps keep their order', () => {
  assert.deepEqual(validateLeads({ print: '30', email: 10, sms: '' }), { leads: { print: 30 } }, 'defaults are not stored');
  assert.match(validateLeads({ ads: 1 }).error!, /Paid ads: use a whole number/);
  assert.match(validateLeads({ web: 2.5 }).error!, /whole number/);
  assert.equal(DEFAULT_LEADS.print, 20);
  assert.deepEqual(stepsFor('print', 30).map((s) => s[1]), [30, 23, 20]);
  const short = stepsFor('email', 3).map((s) => s[1]);
  assert.equal(short[0], 3);
  for (let i = 1; i < short.length; i++) assert.ok(short[i] >= 1 && short[i] <= short[i - 1]);
  const p = buildPlan('2027-03-15', ['print'], today, { print: 30 });
  assert.equal(p.tasks[0].summary, 'Sign off the brief');
  assert.equal(p.tasks[0].due, addWorkingDays('2027-03-15', -32));
});

test('slip check: on track, at risk, behind, done', () => {
  const t = (key: string, due: string, done = false, summary = `X: step (Print)`) => ({ key, summary, due, done, status: done ? 'Done' : 'To Do' });
  assert.equal(channelOf('Spring promo: Design the print piece (Print)'), 'Print');
  const ok = planProgress([t('M-1', '2026-12-10', true), t('M-2', '2026-12-16'), t('M-3', '2027-01-20')], today, '2027-02-01');
  assert.equal(ok.state, 'on-track');
  assert.equal(ok.dueSoon.length, 1);
  assert.match(ok.summary, /1 of 3 done, nothing overdue\. 1 due in the next three working days\./);
  const risk = planProgress([t('M-1', '2026-12-10'), t('M-2', '2027-01-20')], today, '2027-02-01');
  assert.equal(risk.state, 'at-risk');
  assert.match(risk.summary, /1 of 2 open tasks are overdue \(Print\)\. The first is M-1, due 2026-12-10, unassigned\./);
  assert.equal(planProgress([t('A', '2026-12-01'), t('B', '2026-12-02'), t('C', '2026-12-03')], today).state, 'behind');
  assert.equal(planProgress([t('A', '2027-01-01')], today, '2026-12-01').state, 'behind', 'launch date passed with work open');
  assert.equal(planProgress([t('A', '2026-12-01', true)], today).state, 'done');
  assert.match(planProgress([], today).summary, /no tasks in Jira/);
});

test('the launch date is shown to people as a date, not an ISO string', async () => {
  const { niceDate } = await import('../src/core/brief.ts');
  assert.equal(niceDate('2027-03-15'), 'Mon, Mar 15, 2027');
  assert.equal(niceDate('next spring'), 'next spring');
  assert.equal(niceDate('2027-02-30'), '2027-02-30', 'impossible dates are shown as written, never rolled over');
  assert.equal(niceDate('2027-13-45'), '2027-13-45');
});

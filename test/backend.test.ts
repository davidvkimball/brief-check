// Integration test: bundle the real Forge backend with esbuild, swap the Forge
// SDK for fakes, and drive the handlers against an in-memory Confluence and Jira.
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { sampleBrief } from '../src/core/sample.ts';

const root = new URL('..', import.meta.url).pathname;
const out = `${root}.test-out/backend.cjs`;
mkdirSync(`${root}.test-out`, { recursive: true });

const day = 86_400_000;
const inDays = (n: number) => new Date(Date.now() + n * day).toISOString().slice(0, 10);

interface Page { id: string; title: string; spaceId: string; version: number; body: string; parentId?: string }
let pages: Map<string, Page>;
let blogs: Map<string, Page>;
let issues: { key: string; fields: any }[];
let hideDueDate: boolean;
let conflict: boolean;
let duringBulk: (() => void) | undefined;
let nextId: number;

const g = globalThis as Record<string, unknown>;
g.__fake = {
  calls: [] as string[],
  confluence: (path: string, init?: { method?: string; body?: string }) => {
    const blog = /^\/wiki\/api\/v2\/blogposts\/(\d+)/.exec(path);
    if (blog) {
      const p = blogs.get(blog[1]);
      if (!p) return { status: 404, body: {} };
      if (init?.method === 'PUT') {
        p.body = JSON.parse(init.body!).body.value;
        p.version++;
        return { status: 200, body: {} };
      }
      return { status: 200, body: { id: p.id, title: p.title, spaceId: p.spaceId, version: { number: p.version }, body: { storage: { value: p.body } }, _links: { base: 'https://acme.atlassian.net/wiki', webui: `/spaces/MKT/blog/${p.id}` } } };
    }
    const one = /^\/wiki\/api\/v2\/pages\/(\d+)/.exec(path);
    if (one && (init?.method ?? 'GET') === 'GET') {
      const p = pages.get(one[1]);
      if (!p) return { status: 404, body: {} };
      return { status: 200, body: { id: p.id, title: p.title, spaceId: p.spaceId, version: { number: p.version }, body: { storage: { value: p.body } }, _links: { base: 'https://acme.atlassian.net/wiki', webui: `/spaces/MKT/pages/${p.id}` } } };
    }
    if (one && init?.method === 'PUT') {
      const p = pages.get(one[1])!;
      const b = JSON.parse(init.body!);
      if (conflict || b.version.number !== p.version + 1) return { status: 409, body: {} };
      p.body = b.body.value;
      p.version = b.version.number;
      return { status: 200, body: {} };
    }
    if (path === '/wiki/api/v2/pages' && init?.method === 'POST') {
      const b = JSON.parse(init.body!);
      const id = String(nextId++);
      pages.set(id, { id, title: b.title, spaceId: b.spaceId, version: 1, body: b.body.value, parentId: b.parentId });
      return { status: 200, body: { id, _links: { base: 'https://acme.atlassian.net/wiki', webui: `/spaces/MKT/pages/${id}` } } };
    }
    return { status: 404, body: {} };
  },
  jira: (path: string, init?: { method?: string; body?: string }) => {
    if (path === '/rest/api/3/project/MKT') return { status: 200, body: { key: 'MKT', name: 'Marketing', issueTypes: [{ id: '10', name: 'Epic' }, { id: '11', name: 'Task' }, { id: '12', name: 'Subtask', subtask: true }] } };
    if (path.startsWith('/rest/api/3/project/')) return { status: 404, body: {} };
    if (path.startsWith('/rest/api/3/search/jql')) {
      const label = /labels%20%3D%20%22([^%]+)%22|labels = "([^"]+)"/.exec(decodeURIComponent(path).replace(/\+/g, ' '));
      const want = label ? label[1] ?? label[2] : '';
      return { status: 200, body: { issues: issues.filter((i) => i.fields.labels?.includes(want)).map((i) => ({ key: i.key, fields: { summary: i.fields.summary, duedate: i.fields.duedate, status: i.fields.status ?? { name: 'To Do', statusCategory: { key: 'new' } }, assignee: i.fields.assignee ?? null } })) } };
    }
    if (path === '/rest/api/3/issue/bulk' && init?.method === 'POST') {
      duringBulk?.();
      const updates = JSON.parse(init.body!).issueUpdates as { fields: any }[];
      const made: { key: string }[] = [];
      const errors: any[] = [];
      updates.forEach((u, i) => {
        if (hideDueDate && 'duedate' in u.fields) return errors.push({ failedElementNumber: i, elementErrors: { errors: { duedate: 'Field cannot be set.' } } });
        const key = `MKT-${issues.length + 1}`;
        issues.push({ key, fields: u.fields });
        made.push({ key });
      });
      return { status: made.length ? 201 : 400, body: { issues: made, errors } };
    }
    return { status: 404, body: {} };
  },
};

interface Backend {
  handler: (e: { call: { functionKey: string; payload?: unknown }; context: unknown }) => Promise<any>;
  bylineProperties: (p: unknown) => Promise<any>;
  actionCheckBrief: (p: unknown) => Promise<any>;
  actionPlanLaunch: (p: unknown) => Promise<any>;
  actionCreatePlan: (p: unknown) => Promise<any>;
  actionAddSections: (p: unknown) => Promise<any>;
  actionCheckProgress: (p: unknown) => Promise<any>;
}
let be: Backend;
const ctx = (id = '100') => ({ extension: { content: { id } }, accountId: 'acc-1', timezone: 'America/Los_Angeles' });
const call = (functionKey: string, payload: unknown = {}, id = '100') => be.handler({ call: { functionKey, payload }, context: ctx(id) });

before(() => {
  buildSync({
    entryPoints: [`${root}src/index.ts`],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
    logLevel: 'silent',
    alias: {
      '@forge/api': `${root}test/fakes/forge-api.ts`,
      '@forge/kvs': `${root}test/fakes/forge-kvs.ts`,
      '@forge/resolver': `${root}test/fakes/forge-resolver.ts`,
    },
  });
  be = createRequire(import.meta.url)(out) as Backend;
});

beforeEach(() => {
  pages = new Map([
    ['100', { id: '100', title: 'Spring promo', spaceId: '5', version: 3, body: sampleBrief(inDays(45)) }],
    ['200', { id: '200', title: 'Empty', spaceId: '5', version: 1, body: '' }],
  ]);
  blogs = new Map([['400', { id: '400', title: 'Launch post', spaceId: '5', version: 1, body: '' }]]);
  issues = [];
  hideDueDate = false;
  conflict = false;
  duringBulk = undefined;
  nextId = 300;
  (globalThis as any).__kvs.clear();
});

test('check scores the page, finds the channels and previews a plan', async () => {
  const r = await call('check');
  assert.equal(r.page.title, 'Spring promo');
  assert.equal(r.report.verdict, 'almost');
  assert.deepEqual(r.report.channels, ['email', 'social', 'print']);
  assert.equal(r.plan.tasks.length, 13);
  assert.equal(r.plan.lateCount, 0);
  assert.equal(r.saved, undefined);
});

test('byline title shows the score', async () => {
  const r = await be.bylineProperties({ context: { extension: { content: { id: '100' } } } });
  assert.match(r.title, /^Brief \d+\/100$/);
  assert.equal(r.tooltip, 'Almost there. Fill in the budget. It still says "TBD".');
  assert.deepEqual(await be.bylineProperties({}), { title: 'Brief Check' });
  assert.deepEqual(await be.bylineProperties({ context: { extension: { content: { id: '999' } } } }), { title: 'Brief Check' });
});

test('create plan makes dated, labelled tasks once, then asks before repeating', async () => {
  const r = await call('createPlan', { projectKey: 'mkt' });
  assert.equal(r.error, undefined);
  assert.equal(r.created.length, 13);
  assert.equal(issues[0].fields.issuetype.id, '11', 'Task, not Epic');
  assert.deepEqual(issues[0].fields.labels, ['brief-100']);
  assert.equal(issues[0].fields.summary, 'Spring promo: Sign off the brief');
  assert.match(issues[0].fields.duedate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(issues[0].fields.description.content[0].content.at(-1).marks[0].attrs.href, 'https://acme.atlassian.net/wiki/spaces/MKT/pages/100');
  assert.match(r.saved.link, /^https:\/\/acme\.atlassian\.net\/issues\/\?jql=labels/);

  const again = await call('createPlan', { projectKey: 'MKT' });
  assert.match(again.error, /already exists in MKT \(13 tasks\)/);
  assert.equal(issues.length, 13);
  const forced = await call('createPlan', { projectKey: 'MKT', force: true });
  assert.equal(forced.created.length, 13);

  const check = await call('check');
  assert.equal(check.saved.keys.length, 13);
  assert.equal(check.lastProject, 'MKT');
});

test('projects that hide the due date still get tasks, with the date written in', async () => {
  hideDueDate = true;
  const r = await call('createPlan', { projectKey: 'MKT' });
  assert.equal(r.created.length, 13);
  assert.equal(r.noDueDate, 13);
  assert.ok(!('duedate' in issues[0].fields));
  assert.match(issues[0].fields.description.content[0].content[0].text, /^Due \d{4}-\d{2}-\d{2}\. From the brief/);
});

test('bad project keys and missing launch dates are explained', async () => {
  assert.match((await call('createPlan', { projectKey: 'not a key' })).error, /project key/);
  assert.match((await call('createPlan', { projectKey: 'NOPE' })).error, /No Jira project with key NOPE/);
  assert.match((await call('createPlan', { projectKey: 'MKT' }, '200')).error, /needs a launch date/);
  assert.equal(issues.length, 0);
});

test('add sections appends prompts for missing parts only, and the score does not rise from prompts', async () => {
  const before = await call('check', {}, '200');
  const r = await call('addSections', {}, '200');
  assert.equal(r.added.length, 8);
  assert.equal(pages.get('200')!.version, 2);
  assert.match(pages.get('200')!.body, /<h2>Goal<\/h2><p><em>Fill in:/);
  const after = await call('check', {}, '200');
  assert.equal(after.report.score, before.report.score);
  assert.deepEqual((await call('addSections', {}, '200')).added, [], 'headings exist now, nothing added twice');
});

test('add sections reports a save clash instead of overwriting', async () => {
  conflict = true;
  const r = await call('addSections', {}, '200');
  assert.match(r.error, /saved this page a moment ago/);
  assert.equal(pages.get('200')!.body, '');
});

test('sample brief is created under the current page and scores as expected', async () => {
  const r = await call('createSample', {}, '200');
  assert.match(r.created.url, /pages\/300$/);
  assert.equal(pages.get('300')!.parentId, '200');
  const check = await call('check', {}, '300');
  assert.equal(check.report.verdict, 'almost');
  assert.equal(check.plan.lateCount, 0);
});

test('unknown or unreadable pages give a plain error', async () => {
  assert.match((await call('check', {}, '999')).error, /could not be read/);
  assert.match((await be.handler({ call: { functionKey: 'check' }, context: {} })).error, /published Confluence page/);
});

test('Rovo actions: check, plan, add sections, create', async () => {
  const c = await be.actionCheckBrief({ context: { confluence: { contentId: '100' } } });
  assert.equal(c.verdict, 'Almost there');
  assert.ok(c.fields.find((f: any) => f.field === 'Budget' && f.state === 'missing' && /TBD/.test(f.advice)));
  const p = await be.actionPlanLaunch({ pageId: '100' });
  assert.equal(p.plan.tasks.length, 13);
  assert.match((await be.actionPlanLaunch({ pageId: '200' })).error, /no launch date/);
  assert.equal((await be.actionAddSections({ pageId: '200' })).added.length, 8);
  const made = await be.actionCreatePlan({ pageId: '100', projectKey: 'MKT' });
  assert.equal(made.created.length, 13);
  assert.match((await be.actionCreatePlan({ pageId: '100', projectKey: 'MKT' })).error, /already exists/);
  assert.equal((await be.actionCreatePlan({ pageId: '100', projectKey: 'MKT', createAgain: 'true' })).created.length, 13);
  assert.match((await be.actionCheckBrief({})).error, /page ID/);
  assert.equal((await be.actionCheckBrief({ pageId: '', context: { confluence: { contentId: '100' } } })).page.title, 'Spring promo', 'empty pageId falls back to the open page');
});

test('blog posts work too: read, add sections, and a sample goes to the space root', async () => {
  const r = await call('check', {}, '400');
  assert.equal(r.page.title, 'Launch post');
  assert.equal((await call('addSections', {}, '400')).added.length, 8);
  assert.match(blogs.get('400')!.body, /<h2>Goal<\/h2>/);
  const s = await call('createSample', {}, '400');
  assert.ok(s.created);
  assert.equal(pages.get('300')!.parentId, undefined);
});

test('a created plan is linked at the bottom of the brief, and the link never changes the score', async () => {
  const before = (await call('check')).report.score;
  const r = await call('createPlan', { projectKey: 'MKT' });
  assert.equal(r.linkedOnPage, true);
  assert.match(pages.get('100')!.body, /<hr \/><p><em>Brief Check plan: <a href="https:\/\/acme\.atlassian\.net\/issues\/\?jql=[^"]+">13 tasks in MKT<\/a>, created \d{4}-\d{2}-\d{2}\.<\/em><\/p>$/);
  assert.equal((await call('check')).report.score, before);
  // A save clash on the link does not undo the tasks.
  conflict = true;
  const again = await call('createPlan', { projectKey: 'MKT', force: true });
  assert.equal(again.created.length, 13);
  assert.equal(again.linkedOnPage, false);
});

test('byline: a score only on pages that look like briefs', async () => {
  pages.set('500', { id: '500', title: 'Team meeting', spaceId: '5', version: 1, body: '<h2>Attendees</h2><p>Ana, Sam</p><h2>Notes</h2><p>We talked about the budget: $40 for snacks.</p>' });
  assert.deepEqual(await be.bylineProperties({ context: { extension: { content: { id: '500' } } } }), { title: 'Brief Check', tooltip: 'Check this page as a campaign brief' });
});

test('Rovo: approved answers are written under their headings and raise the score', async () => {
  const r = await be.actionAddSections({ pageId: '200', answers: 'Goal: 40 tune-up bookings by May 31\nAudience: Past service customers within 10 miles\n- Budget: $300 for flyers and boosted posts\nNot a field: ignored' });
  assert.deepEqual(r.answered, ['Goal', 'Audience', 'Budget']);
  assert.equal(r.added.length, 5, 'prompts for the other five');
  assert.equal(r.scoreBefore, 0);
  assert.equal(r.scoreAfter, 40);
  assert.match(pages.get('200')!.body, /^<h2>Goal<\/h2><p>40 tune-up bookings by May 31<\/p><h2>Audience<\/h2>/);
  assert.equal((await call('check', {}, '200')).report.score, 40);
});

test('space lead times: saved per space, used by the plan, validated', async () => {
  const sctx = { moduleKey: 'brief-check-space-settings', extension: { space: { id: '5', key: 'MKT' } } };
  const get = await be.handler({ call: { functionKey: 'getLeads' }, context: sctx });
  assert.equal(get.channels.find((c: any) => c.id === 'print').days, 20);
  const before = (await call('check')).plan.tasks[0].due;
  assert.match((await be.handler({ call: { functionKey: 'saveLeads', payload: { leads: { print: '1' } } }, context: sctx })).error, /Print: use a whole number/);
  assert.equal((await be.handler({ call: { functionKey: 'saveLeads', payload: { leads: { print: '30' } } }, context: sctx })).saved, true);
  const after = (await call('check')).plan.tasks[0].due;
  assert.ok(after < before, 'print starts earlier, so the sign-off moves earlier');
  assert.equal((await be.handler({ call: { functionKey: 'getLeads' }, context: sctx })).channels.find((c: any) => c.id === 'print').days, 30);
  assert.match((await be.handler({ call: { functionKey: 'getLeads' }, context: {} })).error, /from a space/);
});

test('the plan link is added even if someone saved the brief while the tasks were being created', async () => {
  duringBulk = () => {
    const p = pages.get('100')!;
    p.body += '<p>Edited by Sam.</p>';
    p.version++;
  };
  const r = await call('createPlan', { projectKey: 'MKT' });
  assert.equal(r.linkedOnPage, true);
  assert.match(pages.get('100')!.body, /Edited by Sam\.<\/p><hr \/><p><em>Brief Check plan:/);
});

test('space lead times can only be saved from the space settings page', async () => {
  const bctx = { extension: { space: { id: '5', key: 'MKT' }, content: { id: '100' } } };
  assert.match((await be.handler({ call: { functionKey: 'saveLeads', payload: { leads: { print: '30' } } }, context: bctx })).error, /Space settings/);
  assert.equal((await be.handler({ call: { functionKey: 'getLeads' }, context: bctx })).channels.find((c: any) => c.id === 'print').days, 20);
});

test('MCP clients can pass a page URL instead of an ID', async () => {
  for (const pageId of ['https://acme.atlassian.net/wiki/spaces/MKT/pages/100/Spring+promo', 'https://acme.atlassian.net/wiki/pages/viewpage.action?pageId=100', ' 100 ']) {
    const r = await be.actionCheckBrief({ pageId });
    assert.equal(r.page.title, 'Spring promo', pageId);
  }
  assert.match((await be.actionCheckBrief({ pageId: 'https://example.com/nothing' })).error, /page ID/);
});

test('approved answers for parts already in the brief replace the weak values', async () => {
  const r = await be.actionAddSections({ pageId: '100', answers: 'Audience: Past service customers within 10 miles\nBudget: $300 for flyers and boosted posts\nGoal: 40 tune-up bookings in the first two weeks' });
  assert.deepEqual(r.answered, ['Audience', 'Budget', 'Goal']);
  const check = await call('check');
  const by = Object.fromEntries(check.report.fields.map((f: any) => [f.key, [f.state, f.value]]));
  assert.deepEqual(by.audience, ['good', 'Past service customers within 10 miles']);
  assert.equal(by.budget[0], 'good');
  assert.equal(by.goal[0], 'good');
  assert.equal(check.report.verdict, 'ready');
});

test('slip check: the popup and the agent read the plan back from Jira', async () => {
  await call('createPlan', { projectKey: 'MKT' });
  let r = await call('check');
  assert.equal(r.progress.total, 13);
  assert.equal(r.progress.state, 'on-track');
  // Make the first task overdue and finish the second.
  issues[0].fields.duedate = '2020-01-01';
  issues[1].fields.status = { name: 'Done', statusCategory: { key: 'done' } };
  r = await call('check');
  assert.equal(r.progress.state, 'at-risk');
  assert.equal(r.progress.done, 1);
  assert.equal(r.progress.overdue[0].key, 'MKT-1');
  const a = await be.actionCheckProgress({ pageId: '100' });
  assert.equal(a.state, 'At risk');
  assert.equal(a.overdue[0].owner, 'unassigned');
  assert.match((await be.actionCheckProgress({ pageId: '200' })).error, /No launch plan/);
});

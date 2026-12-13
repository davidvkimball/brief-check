import Resolver from '@forge/resolver';
import { kvs } from '@forge/kvs';
import { answersFor, outlineFor, planNote, scoreBrief, type BriefReport } from './core/brief';
import { buildPlan, campaignName, CHANNELS, CHANNEL_NAMES, DEFAULT_LEADS, validateLeads, type LaunchPlan, type LeadTimes } from './core/plan';
import { SAMPLE_TITLE, sampleBrief } from './core/sample';
import { appendToPage, createPage, createTasks, getPage, getPlanIssues, getProject, jqlLink, type BriefPage } from './atlassian';
import { planProgress } from './core/progress';

interface SavedPlan {
  projectKey: string;
  label: string;
  keys: string[];
  link: string;
  createdAt: string;
  launchDate: string;
}

/** Today in Pacific time by default; the plan uses calendar dates, not instants. */
function todayIso(timeZone = 'America/Los_Angeles'): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

const planKey = (pageId: string) => `plan:${pageId}`;
const projectKeyFor = (accountId?: string) => `project:${accountId ?? 'anon'}`;
const labelFor = (pageId: string) => `brief-${pageId}`;
const leadsKey = (spaceId: string) => `leads:${spaceId}`;
const leadsFor = async (spaceId: string) => ((await kvs.get(leadsKey(spaceId))) as LeadTimes | undefined) ?? {};
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{0,19}$/;

async function analyse(page: BriefPage, timeZone?: string, accountId?: string) {
  const today = todayIso(timeZone);
  const report = scoreBrief(page.storage, today);
  const plan = report.launchDate ? buildPlan(report.launchDate, report.channels, today, await leadsFor(page.spaceId)) : undefined;
  const saved = (await kvs.get(planKey(page.id))) as SavedPlan | undefined;
  const lastProject = (await kvs.get(projectKeyFor(accountId))) as string | undefined;
  // Slip check: once a plan exists, read its tasks back from Jira.
  let progress;
  let progressError: string | undefined;
  if (saved) {
    try {
      progress = planProgress(await getPlanIssues(saved.label), today, report.launchDate ?? saved.launchDate);
    } catch (e) {
      progressError = e instanceof Error ? e.message : 'Jira did not answer.';
    }
  }
  return { page: { id: page.id, title: page.title, url: page.url }, report, ...(plan ? { plan } : {}), ...(saved ? { saved } : {}), ...(progress ? { progress } : {}), ...(progressError ? { progressError } : {}), ...(lastProject ? { lastProject } : {}), today };
}

/**
 * MCP clients outside Confluence pass whatever the user pasted: an ID, or a page URL like
 * https://acme.atlassian.net/wiki/spaces/MKT/pages/123456/Spring+promo (or ?pageId=123456).
 */
export function normalisePageId(raw: string): string | undefined {
  const t = raw.trim();
  if (/^\d+$/.test(t)) return t;
  const m = /\/(?:pages|blog\/\d{4}\/\d{2}\/\d{2}|blog)\/(\d+)/.exec(t) ?? /[?&]pageId=(\d+)/.exec(t) ?? /\/(?:pages|blogposts)\/(?:edit-v2\/)?(\d+)/.exec(t);
  return m ? m[1] : undefined;
}

function pageIdFrom(context: any, payload: any): string | undefined {
  // || not ??: Rovo can send an empty pageId, which means "the page the user is on".
  const id = context?.extension?.content?.id || payload?.pageId || payload?.context?.confluence?.contentId || payload?.context?.confluence?.pageId;
  return id ? normalisePageId(String(id)) : undefined;
}

async function createPlan(pageId: string, projectKeyInput: string, accountId: string | undefined, timeZone: string | undefined, force: boolean) {
  const projectKey = projectKeyInput.trim().toUpperCase();
  if (!PROJECT_KEY.test(projectKey)) return { error: 'Enter a Jira project key, like MKT.' };
  const saved = (await kvs.get(planKey(pageId))) as SavedPlan | undefined;
  if (saved && !force) return { error: `A plan for this brief already exists in ${saved.projectKey} (${saved.keys.length} tasks). Create it again only if you mean to.`, saved };
  const page = await getPage(pageId);
  const today = todayIso(timeZone);
  const report = scoreBrief(page.storage, today);
  if (!report.launchDate) return { error: 'The brief needs a launch date before a plan can count back from it.' };
  if (report.launchDate < today) return { error: 'The launch date has passed. Change it in the brief first.' };
  const plan = buildPlan(report.launchDate, report.channels, today, await leadsFor(page.spaceId));
  const project = await getProject(projectKey);
  const label = labelFor(page.id);
  const { created, failed } = await createTasks(project, plan.tasks, label, { title: page.title, url: page.url, campaign: campaignName(page.title) });
  if (!created.length) return { error: `Jira did not create any tasks in ${projectKey}.${failed.length ? ` First problem: ${failed[0]}.` : ''}` };
  const record: SavedPlan = { projectKey, label, keys: created.map((c) => c.key), link: jqlLink(page.site, label), createdAt: today, launchDate: report.launchDate };
  await kvs.set(planKey(page.id), record);
  await kvs.set(projectKeyFor(accountId), projectKey);
  // Link back from the brief to the plan. A failure here (no edit rights, a save clash) does not undo the tasks.
  let linkedOnPage = true;
  try {
    // Read the page again: creating the tasks takes a while and someone may have saved since, so the first read's version would clash.
    await appendToPage(await getPage(page.id), planNote(record.keys.length, projectKey, record.link, today), 'Brief Check linked the launch plan');
  } catch {
    linkedOnPage = false;
  }
  return { saved: record, created, failed, issueType: project.taskTypeName, noDueDate: created.filter((c) => !c.dueSet).length, linkedOnPage };
}

const fail = (e: unknown) => ({ error: e instanceof Error ? e.message : 'Something went wrong. Try again.' });

// ---- UI resolver (Confluence byline popup) ----

const resolver = new Resolver();

resolver.define('check', async ({ context, payload }) => {
  const id = pageIdFrom(context, payload);
  if (!id) return { error: 'Open Brief Check from a published Confluence page.' };
  try {
    return await analyse(await getPage(id), (context as any)?.timezone, (context as any)?.accountId);
  } catch (e) {
    return fail(e);
  }
});

resolver.define('addSections', async ({ context, payload }) => {
  const id = pageIdFrom(context, payload);
  if (!id) return { error: 'Open Brief Check from a published Confluence page.' };
  try {
    const page = await getPage(id);
    const report = scoreBrief(page.storage, todayIso((context as any)?.timezone));
    const missing = report.fields.filter((f) => !f.present).map((f) => f.key);
    if (!missing.length) return { added: [] };
    await appendToPage(page, outlineFor(missing), 'Brief Check added the missing sections');
    return { added: missing.map((k) => report.fields.find((f) => f.key === k)!.label) };
  } catch (e) {
    return fail(e);
  }
});

resolver.define('createSample', async ({ context, payload }) => {
  const id = pageIdFrom(context, payload);
  if (!id) return { error: 'Open Brief Check from a published Confluence page.' };
  try {
    const page = await getPage(id);
    const today = todayIso((context as any)?.timezone);
    // Launch about six weeks out so the sample plan has room and nothing is late.
    const launch = new Date(`${today}T00:00:00Z`);
    launch.setUTCDate(launch.getUTCDate() + 42);
    const stamp = new Date().toISOString().slice(11, 16).replace(':', '');
    const created = await createPage(page.spaceId, page.kind === 'pages' ? page.id : undefined, `${SAMPLE_TITLE} ${today} ${stamp}`, sampleBrief(launch.toISOString().slice(0, 10)));
    return { created };
  } catch (e) {
    return fail(e);
  }
});

resolver.define('createPlan', async ({ context, payload }) => {
  const id = pageIdFrom(context, payload);
  if (!id) return { error: 'Open Brief Check from a published Confluence page.' };
  const p = payload as { projectKey?: string; force?: boolean };
  try {
    return await createPlan(id, p.projectKey ?? '', (context as any)?.accountId, (context as any)?.timezone, Boolean(p.force));
  } catch (e) {
    return fail(e);
  }
});

// ---- Space settings: lead times per channel ----

const SETTINGS_MODULE = 'brief-check-space-settings';

function spaceIdFrom(context: any): string | undefined {
  const id = context?.extension?.space?.id;
  return id ? String(id) : undefined;
}

resolver.define('getLeads', async ({ context }) => {
  const spaceId = spaceIdFrom(context);
  if (!spaceId) return { error: 'Open Brief Check settings from a space.' };
  const saved = await leadsFor(spaceId);
  return { channels: CHANNELS.map((c) => ({ id: c, name: CHANNEL_NAMES[c], days: saved[c] ?? DEFAULT_LEADS[c], defaultDays: DEFAULT_LEADS[c] })) };
});

resolver.define('saveLeads', async ({ context, payload }) => {
  const spaceId = spaceIdFrom(context);
  if (!spaceId) return { error: 'Open Brief Check settings from a space.' };
  // Confluence shows space settings only to space admins. The byline popup shares this resolver, so only the settings page may save.
  if ((context as any)?.moduleKey !== SETTINGS_MODULE) return { error: 'Change lead times from Space settings.' };
  const { leads, error } = validateLeads((payload as { leads?: Record<string, unknown> }).leads ?? {});
  if (error) return { error };
  await kvs.set(leadsKey(spaceId), leads);
  return { saved: true };
});

export const handler = resolver.getDefinitions();

// ---- Byline title: the score shows on the page without opening anything ----

export async function bylineProperties(payload: any) {
  try {
    const id = pageIdFrom(payload?.context ?? payload, payload);
    if (!id) return { title: 'Brief Check' };
    const page = await getPage(id, true);
    const r = scoreBrief(page.storage, todayIso());
    // Only pages that look like briefs get a score; meeting notes keep a quiet label.
    if (r.fields.filter((f) => f.present).length < 3) return { title: 'Brief Check', tooltip: 'Check this page as a campaign brief' };
    return { title: `Brief ${r.score}/100`, tooltip: r.next ? `${r.verdictLabel}. ${r.next}` : `${r.verdictLabel}. Create the launch plan.` };
  } catch {
    return { title: 'Brief Check' };
  }
}

// ---- Rovo actions ----

function briefForAgent(page: BriefPage, report: BriefReport, plan?: LaunchPlan) {
  return {
    page: { title: page.title, url: page.url },
    score: report.score,
    verdict: report.verdictLabel,
    nextStep: report.next ?? 'Nothing missing. Create the launch plan.',
    fields: report.fields.map((f) => ({ field: f.label, state: f.state, ...(f.value ? { found: f.value } : {}), ...(f.note ? { advice: f.note } : {}) })),
    channels: report.channels,
    ...(report.launchDate ? { launchDate: report.launchDate } : {}),
    ...(plan ? { plan: { summary: plan.summary, tasks: plan.tasks.map((t) => ({ task: t.summary, due: t.due, ...(t.late ? { late: true } : {}) })) } } : {}),
  };
}

export async function actionCheckBrief(payload: any) {
  const id = pageIdFrom(undefined, payload);
  if (!id) return { error: 'Open a Confluence page with a brief, or give me its page ID.' };
  try {
    const page = await getPage(id);
    const report = scoreBrief(page.storage, todayIso());
    return briefForAgent(page, report);
  } catch (e) {
    return fail(e);
  }
}

export async function actionPlanLaunch(payload: any) {
  const id = pageIdFrom(undefined, payload);
  if (!id) return { error: 'Open a Confluence page with a brief, or give me its page ID.' };
  try {
    const page = await getPage(id);
    const today = todayIso();
    const report = scoreBrief(page.storage, today);
    if (!report.launchDate) return { ...briefForAgent(page, report), error: 'The brief has no launch date, so there is nothing to count back from. Ask the user for one.' };
    return briefForAgent(page, report, buildPlan(report.launchDate, report.channels, today, await leadsFor(page.spaceId)));
  } catch (e) {
    return fail(e);
  }
}

export async function actionCreatePlan(payload: any) {
  const id = pageIdFrom(undefined, payload);
  if (!id) return { error: 'Open a Confluence page with a brief, or give me its page ID.' };
  try {
    return await createPlan(id, String(payload?.projectKey ?? ''), payload?.context?.accountId, undefined, payload?.createAgain === true || payload?.createAgain === 'true');
  } catch (e) {
    return fail(e);
  }
}

export async function actionAddSections(payload: any) {
  const id = pageIdFrom(undefined, payload);
  if (!id) return { error: 'Open a Confluence page with a brief, or give me its page ID.' };
  try {
    const page = await getPage(id);
    const answers = typeof payload?.answers === 'string' ? answersFor(payload.answers) : { xhtml: '', fields: [] };
    const report = scoreBrief(page.storage, todayIso());
    const missing = report.fields.filter((f) => !f.present && !answers.fields.includes(f.key)).map((f) => f.key);
    const xhtml = answers.xhtml + outlineFor(missing);
    if (!xhtml) return { added: [], message: 'Every section already has a heading or a value.' };
    await appendToPage(page, xhtml, answers.fields.length ? 'Brief Check added answers the user approved' : 'Brief Check added the missing sections');
    const label = (k: string) => report.fields.find((f) => f.key === k)!.label;
    const after = scoreBrief(page.storage + xhtml, todayIso());
    return { answered: answers.fields.map(label), added: missing.map(label), scoreBefore: report.score, scoreAfter: after.score };
  } catch (e) {
    return fail(e);
  }
}

export async function actionCheckProgress(payload: any) {
  const id = pageIdFrom(undefined, payload);
  if (!id) return { error: 'Open a Confluence page with a brief, or give me its page ID.' };
  try {
    const page = await getPage(id);
    const saved = (await kvs.get(planKey(page.id))) as SavedPlan | undefined;
    if (!saved) return { error: 'No launch plan has been created from this brief yet. Offer plan-launch.' };
    const today = todayIso();
    const report = scoreBrief(page.storage, today);
    const launchDate = report.launchDate ?? saved.launchDate;
    const p = planProgress(await getPlanIssues(saved.label), today, launchDate);
    const brief = (i: { key: string; summary: string; due?: string; status: string; assignee?: string }) => ({ key: i.key, task: i.summary, ...(i.due ? { due: i.due } : {}), status: i.status, owner: i.assignee ?? 'unassigned' });
    return { page: { title: page.title, url: page.url }, launchDate, project: saved.projectKey, link: saved.link, state: p.stateLabel, summary: p.summary, done: p.done, total: p.total, overdue: p.overdue.map(brief), dueSoon: p.dueSoon.map(brief) };
  } catch (e) {
    return fail(e);
  }
}

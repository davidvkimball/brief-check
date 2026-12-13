import api, { route } from '@forge/api';
import type { PlanTask } from './core/plan';

// ---- Confluence ----

export interface BriefPage {
  id: string;
  kind: 'pages' | 'blogposts';
  title: string;
  spaceId: string;
  version: number;
  storage: string;
  url: string;
  /** Site root, like https://acme.atlassian.net, for Jira links. */
  site: string;
}

function siteFrom(base?: string): string {
  return (base ?? '').replace(/\/wiki\/?$/, '');
}

async function fetchContent(kind: 'pages' | 'blogposts', id: string, asApp: boolean) {
  const client = asApp ? api.asApp() : api.asUser();
  return kind === 'pages'
    ? client.requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=storage`, { headers: { Accept: 'application/json' } })
    : client.requestConfluence(route`/wiki/api/v2/blogposts/${id}?body-format=storage`, { headers: { Accept: 'application/json' } });
}

/** Read a page, or a blog post (the byline shows on both). */
export async function getPage(pageId: string, asApp = false): Promise<BriefPage> {
  let kind: 'pages' | 'blogposts' = 'pages';
  let res = await fetchContent(kind, pageId, asApp);
  if (res.status === 404) {
    kind = 'blogposts';
    res = await fetchContent(kind, pageId, asApp);
  }
  if (res.status === 404 || res.status === 403) throw new Error('This page could not be read. It may be a draft, deleted, or restricted.');
  if (!res.ok) throw new Error(`Confluence did not return the page (${res.status}).`);
  const p = (await res.json()) as { id: string; title: string; spaceId: string; version?: { number: number }; body?: { storage?: { value?: string } }; _links?: { base?: string; webui?: string } };
  const base = p._links?.base ?? '';
  return { id: p.id, kind, title: p.title, spaceId: p.spaceId, version: p.version?.number ?? 1, storage: p.body?.storage?.value ?? '', url: p._links?.webui ? `${base}${p._links.webui}` : '', site: siteFrom(base) };
}

/** Append storage XHTML to a page as the user. A version clash means someone saved in between: say so instead of overwriting. */
export async function appendToPage(page: BriefPage, xhtml: string, message: string): Promise<void> {
  const init = {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: page.id, status: 'current', title: page.title, body: { representation: 'storage', value: page.storage + xhtml }, version: { number: page.version + 1, message } }),
  };
  const res =
    page.kind === 'blogposts'
      ? await api.asUser().requestConfluence(route`/wiki/api/v2/blogposts/${page.id}`, init)
      : await api.asUser().requestConfluence(route`/wiki/api/v2/pages/${page.id}`, init);
  if (res.status === 409) throw new Error('Someone saved this page a moment ago. Reload and try again.');
  if (res.status === 403) throw new Error('You can view this page but not edit it, so the sections were not added.');
  if (!res.ok) throw new Error(`Confluence did not save the page (${res.status}).`);
}

export async function createPage(spaceId: string, parentId: string | undefined, title: string, storage: string): Promise<{ id: string; url: string }> {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ spaceId, status: 'current', title, ...(parentId ? { parentId } : {}), body: { representation: 'storage', value: storage } }),
  });
  if (!res.ok) {
    const text = await res.text();
    if (res.status === 400 && /already exists/i.test(text)) throw new Error(`A page called "${title}" already exists in this space. Rename it and try again.`);
    throw new Error(`Confluence did not create the page (${res.status}).`);
  }
  const p = (await res.json()) as { id: string; _links?: { base?: string; webui?: string } };
  return { id: p.id, url: p._links?.webui ? `${p._links.base ?? ''}${p._links.webui}` : '' };
}

// ---- Jira ----

export interface JiraProject {
  key: string;
  name: string;
  taskTypeId: string;
  taskTypeName: string;
}

export async function getProject(key: string): Promise<JiraProject> {
  const res = await api.asUser().requestJira(route`/rest/api/3/project/${key}`, { headers: { Accept: 'application/json' } });
  if (res.status === 404) throw new Error(`No Jira project with key ${key}, or you cannot see it.`);
  if (!res.ok) throw new Error(`Jira did not return project ${key} (${res.status}).`);
  const p = (await res.json()) as { key: string; name: string; issueTypes?: { id: string; name: string; subtask?: boolean }[] };
  const types = (p.issueTypes ?? []).filter((t) => !t.subtask);
  const type = types.find((t) => t.name.toLowerCase() === 'task') ?? types.find((t) => !/epic/i.test(t.name)) ?? types[0];
  if (!type) throw new Error(`Project ${key} has no issue type you can create.`);
  return { key: p.key, name: p.name, taskTypeId: type.id, taskTypeName: type.name };
}

function adf(text: string, link?: { label: string; href: string }) {
  const content: unknown[] = [{ type: 'text', text }];
  if (link?.href) content.push({ type: 'text', text: ' ' }, { type: 'text', text: link.label, marks: [{ type: 'link', attrs: { href: link.href } }] });
  return { type: 'doc', version: 1, content: [{ type: 'paragraph', content }] };
}

export interface CreatedIssue {
  key: string;
  summary: string;
  due: string;
  dueSet: boolean;
}

/**
 * Create the plan's tasks in one bulk call. Some projects hide the due date
 * field: those tasks are retried without it, with the date in the description.
 */
export async function createTasks(project: JiraProject, tasks: PlanTask[], label: string, brief: { title: string; url: string; campaign: string }): Promise<{ created: CreatedIssue[]; failed: string[] }> {
  const body = (t: PlanTask, withDue: boolean) => ({
    fields: {
      project: { key: project.key },
      issuetype: { id: project.taskTypeId },
      summary: `${brief.campaign}: ${t.summary}`,
      labels: [label],
      ...(withDue ? { duedate: t.due } : {}),
      description: adf(`${withDue ? '' : `Due ${t.due}. `}From the brief "${brief.title}".`, brief.url ? { label: 'Open the brief', href: brief.url } : undefined),
    },
  });
  const send = async (list: PlanTask[], withDue: boolean) => {
    const res = await api.asUser().requestJira(route`/rest/api/3/issue/bulk`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueUpdates: list.map((t) => body(t, withDue)) }),
    });
    if (res.status === 401 || res.status === 403) throw new Error(`You cannot create issues in ${project.key}.`);
    const out = (await res.json()) as { issues?: { key: string }[]; errors?: { failedElementNumber: number; elementErrors?: { errors?: Record<string, string> } }[] };
    return { issues: out.issues ?? [], errors: out.errors ?? [] };
  };
  const first = await send(tasks, true);
  const failedIdx = new Set(first.errors.map((e) => e.failedElementNumber));
  const okTasks = tasks.filter((_t, i) => !failedIdx.has(i));
  const created: CreatedIssue[] = first.issues.map((iss, i) => ({ key: iss.key, summary: okTasks[i].summary, due: okTasks[i].due, dueSet: true }));
  const failed: string[] = [];
  const dueProblems = first.errors.filter((e) => e.elementErrors?.errors && 'duedate' in e.elementErrors.errors).map((e) => tasks[e.failedElementNumber]);
  for (const e of first.errors) if (!(e.elementErrors?.errors && 'duedate' in e.elementErrors.errors)) failed.push(tasks[e.failedElementNumber].summary);
  if (dueProblems.length) {
    const retry = await send(dueProblems, false);
    const retryFailed = new Set(retry.errors.map((e) => e.failedElementNumber));
    const retryOk = dueProblems.filter((_t, i) => !retryFailed.has(i));
    retry.issues.forEach((iss, i) => created.push({ key: iss.key, summary: retryOk[i].summary, due: retryOk[i].due, dueSet: false }));
    for (const e of retry.errors) failed.push(dueProblems[e.failedElementNumber].summary);
  }
  return { created, failed };
}

export function jqlLink(site: string, label: string): string {
  return site ? `${site}/issues/?jql=${encodeURIComponent(`labels = "${label}" ORDER BY duedate ASC`)}` : '';
}

/** The plan's tasks, by label, with status and due date. Uses the enhanced JQL search. */
export async function getPlanIssues(label: string): Promise<{ key: string; summary: string; due?: string; done: boolean; status: string; assignee?: string }[]> {
  const jql = `labels = "${label}" ORDER BY duedate ASC`;
  const res = await api.asUser().requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=summary,status,duedate,assignee&maxResults=100`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Jira did not return the plan's tasks (${res.status}).`);
  const out = (await res.json()) as { issues?: { key: string; fields: { summary?: string; duedate?: string | null; status?: { name?: string; statusCategory?: { key?: string } }; assignee?: { displayName?: string } | null } }[] };
  return (out.issues ?? []).map((i) => ({
    key: i.key,
    summary: i.fields.summary ?? '',
    ...(i.fields.duedate ? { due: i.fields.duedate } : {}),
    done: i.fields.status?.statusCategory?.key === 'done',
    status: i.fields.status?.name ?? '',
    ...(i.fields.assignee?.displayName ? { assignee: i.fields.assignee.displayName } : {}),
  }));
}

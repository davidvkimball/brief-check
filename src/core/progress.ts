// Slip check: how the plan in Jira is doing against the launch date.

export interface PlanIssue {
  key: string;
  summary: string;
  due?: string;
  done: boolean;
  status: string;
  assignee?: string;
}

export interface Progress {
  total: number;
  done: number;
  overdue: PlanIssue[];
  /** Not done and due in the next three working days. */
  dueSoon: PlanIssue[];
  state: 'on-track' | 'at-risk' | 'behind' | 'done';
  stateLabel: string;
  /** One sentence a person can act on. */
  summary: string;
}

/** Channel from a task summary like "Spring promo: Design the print piece (Print)". */
export function channelOf(summary: string): string | undefined {
  return /\(([^()]+)\)\s*$/.exec(summary)?.[1];
}

function addWorkingDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}

export function planProgress(issues: PlanIssue[], today: string, launchDate?: string): Progress {
  const open = issues.filter((i) => !i.done);
  const overdue = open.filter((i) => i.due && i.due < today).sort((a, b) => (a.due! < b.due! ? -1 : 1));
  const soon = addWorkingDays(today, 3);
  const dueSoon = open.filter((i) => i.due && i.due >= today && i.due <= soon).sort((a, b) => (a.due! < b.due! ? -1 : 1));
  const done = issues.length - open.length;
  let state: Progress['state'];
  if (!issues.length) state = 'at-risk';
  else if (!open.length) state = 'done';
  else if (overdue.length >= 3 || (launchDate && launchDate < today)) state = 'behind';
  else if (overdue.length) state = 'at-risk';
  else state = 'on-track';
  const label = { 'on-track': 'On track', 'at-risk': 'At risk', behind: 'Behind', done: 'All done' }[state];
  const channels = [...new Set(overdue.map((i) => channelOf(i.summary)).filter(Boolean))];
  const summary = !issues.length
    ? 'The plan has no tasks in Jira any more. They may have been deleted or moved.'
    : state === 'done'
      ? `All ${issues.length} tasks are done.`
      : overdue.length
        ? `${overdue.length} of ${open.length} open tasks are overdue${channels.length ? ` (${channels.join(', ')})` : ''}. The first is ${overdue[0].key}, due ${overdue[0].due}${overdue[0].assignee ? `, with ${overdue[0].assignee}` : ', unassigned'}.`
        : `${done} of ${issues.length} done, nothing overdue.${dueSoon.length ? ` ${dueSoon.length} due in the next three working days.` : ''}`;
  return { total: issues.length, done, overdue, dueSoon, state, stateLabel: label, summary };
}

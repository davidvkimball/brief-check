// Work-back launch plan: from a launch date and the brief's channels, the
// tasks a small team needs and the working day each one is due.

import type { Channel } from './brief';

// Kept here, not imported, so this file runs under node's type stripping without a bundler.
const CHANNEL_LABEL: Record<Channel, string> = { email: 'Email', social: 'Social', web: 'Website', ads: 'Paid ads', print: 'Print', event: 'Event', sms: 'Text messages' };
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export interface PlanTask {
  summary: string;
  due: string;
  /** Working days before launch (negative means after). */
  before: number;
  channel?: Channel;
  /** Due before today: the plan is squeezed. */
  late: boolean;
}

export interface LaunchPlan {
  launchDate: string;
  tasks: PlanTask[];
  lateCount: number;
  /** One line a person can read: how much runway the plan has. */
  summary: string;
}

const STEPS: Record<Channel, [string, number][]> = {
  email: [['Write the email copy', 10], ['Design the email and choose images', 8], ['Send a test email to the team and proof it', 4], ['Schedule the email send', 2]],
  social: [['Write the social posts', 7], ['Make the social graphics', 6], ['Schedule the social posts', 2]],
  web: [['Write the landing page copy', 12], ['Build the landing page', 8], ['Check the landing page on a phone and test the form', 3]],
  ads: [['Get the ad budget approved', 12], ['Make the ad creative', 9], ['Set up the ad campaign and conversion tracking', 4]],
  print: [['Design the print piece', 20], ['Approve the printer proof', 15], ['Place the print order', 13]],
  event: [['Book the venue or webinar room', 30], ['Open registration', 21], ['Send event reminders', 2]],
  sms: [['Write the text message', 5], ['Check the opt-in list and schedule the texts', 2]],
};

/** Move a date by working days (Monday to Friday). Negative moves back. */
export function addWorkingDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const step = days < 0 ? -1 : 1;
  let left = Math.abs(days);
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + step);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return isoDate(d);
}

/** Count working days from a to b (b later is positive). */
export function workingDaysBetween(a: string, b: string): number {
  if (a === b) return 0;
  const sign = a < b ? 1 : -1;
  let [from, to] = sign > 0 ? [a, b] : [b, a];
  let n = 0;
  while (from < to) {
    from = addWorkingDays(from, 1);
    if (from <= to) n++;
  }
  return n * sign;
}

/** A short campaign name for Jira summaries: "Spring tune-up promo brief" becomes "Spring tune-up promo". */
export function campaignName(title: string): string {
  const t = title.replace(/\s*[-:|]?\s*(campaign|launch|marketing|creative|project)?\s*brief\s*$/i, '').trim();
  return t || title.trim() || 'Launch';
}

/** Lead times a team can change per space: working days before launch that each channel's first step starts. */
export type LeadTimes = Partial<Record<Channel, number>>;

export const CHANNELS: Channel[] = ['email', 'social', 'web', 'ads', 'print', 'event', 'sms'];
export const DEFAULT_LEADS: Record<Channel, number> = Object.fromEntries(CHANNELS.map((c) => [c, STEPS[c][0][1]])) as Record<Channel, number>;
export const CHANNEL_NAMES = CHANNEL_LABEL;

/** Clean lead times from a settings form: whole working days from 2 to 120, unknown channels dropped. */
export function validateLeads(input: Record<string, unknown>): { leads?: LeadTimes; error?: string } {
  const leads: LeadTimes = {};
  for (const c of CHANNELS) {
    const v = input[c];
    if (v === undefined || v === '' || v === null) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 2 || n > 120) return { error: `${CHANNEL_LABEL[c]}: use a whole number of working days from 2 to 120.` };
    if (n !== DEFAULT_LEADS[c]) leads[c] = n;
  }
  return { leads };
}

/** A channel's steps stretched or squeezed so the first one starts `lead` working days out. Order is kept and every step is at least 1 day before launch. */
export function stepsFor(c: Channel, lead?: number): [string, number][] {
  const base = STEPS[c];
  if (!lead || lead === base[0][1]) return base;
  const k = lead / base[0][1];
  let prev = Infinity;
  return base.map(([summary, before], i) => {
    let d = i === 0 ? lead : Math.max(1, Math.round(before * k));
    if (d >= prev) d = Math.max(1, prev - 1);
    prev = d;
    return [summary, d] as [string, number];
  });
}

export function buildPlan(launchDate: string, channels: Channel[], today: string, leads: LeadTimes = {}): LaunchPlan {
  const used: Channel[] = channels.length ? channels : ['email', 'social'];
  const steps: { summary: string; before: number; channel?: Channel }[] = [];
  for (const c of used) for (const [summary, before] of stepsFor(c, leads[c])) steps.push({ summary: `${summary} (${CHANNEL_LABEL[c]})`, before, channel: c });
  const longest = Math.max(...steps.map((s) => s.before));
  steps.push({ summary: 'Sign off the brief', before: longest + 2 });
  steps.push({ summary: 'Launch day: check everything went out', before: 0 });
  steps.push({ summary: 'Report results against the goal', before: -5 });
  const tasks = steps
    .map((s) => {
      const due = addWorkingDays(launchDate, -s.before);
      return { ...s, due, late: due < today };
    })
    .sort((a, b) => (a.due === b.due ? b.before - a.before : a.due < b.due ? -1 : 1));
  const lateCount = tasks.filter((t) => t.late).length;
  const runway = workingDaysBetween(today, launchDate);
  const summary =
    runway < 0
      ? `The launch date has passed. Pick a new one before making a plan.`
      : lateCount === 0
        ? `${tasks.length} tasks over ${runway} working days. Nothing is late yet.`
        : `${tasks.length} tasks, ${lateCount} already overdue with ${runway} working days to go. Move the launch or cut a channel.`;
  return { launchDate, tasks, lateCount, summary };
}

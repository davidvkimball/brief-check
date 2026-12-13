// Brief Check core: read a campaign or launch brief (Confluence storage
// format), find the parts a team needs before it can start work, and score it.
// Pure functions only, so they run in tests and in the Forge backend alike.

export type FieldKey = 'goal' | 'audience' | 'message' | 'channels' | 'launch' | 'budget' | 'owner' | 'metric';
export type Channel = 'email' | 'social' | 'web' | 'ads' | 'print' | 'event' | 'sms';
export type FieldState = 'good' | 'weak' | 'missing';

export interface FieldDef {
  key: FieldKey;
  label: string;
  synonyms: string[];
  weight: number;
  /** What to write, shown when the field is missing. */
  ask: string;
}

export const FIELDS: FieldDef[] = [
  { key: 'goal', label: 'Goal', synonyms: ['goal', 'goals', 'objective', 'objectives', 'purpose', 'why', 'aim'], weight: 15, ask: 'What should this change for the business, with a number and a date? For example: 40 new bookings by May 31.' },
  { key: 'audience', label: 'Audience', synonyms: ['audience', 'target audience', 'target', 'who', 'customers', 'customer', 'segment', 'persona', 'for whom', 'who it s for', 'who its for', 'who is it for', 'who for'], weight: 15, ask: 'Who exactly is this for? Name one group you can reach, like past customers within 10 miles.' },
  { key: 'message', label: 'Key message', synonyms: ['key message', 'message', 'offer', 'proposition', 'value proposition', 'big idea', 'headline', 'call to action', 'cta'], weight: 10, ask: 'The one thing they should remember, and what they should do next.' },
  { key: 'channels', label: 'Channels', synonyms: ['channels', 'channel', 'where', 'media', 'tactics', 'deliverables', 'placements'], weight: 15, ask: 'Where it runs: email, social, website, ads, print, event or text messages.' },
  { key: 'launch', label: 'Launch date', synonyms: ['launch date', 'launch', 'go live', 'go-live', 'live date', 'date', 'dates', 'timeline', 'deadline', 'when', 'timing'], weight: 15, ask: 'The day it goes out, as a date. Every task is planned back from it.' },
  { key: 'budget', label: 'Budget', synonyms: ['budget', 'spend', 'cost', 'costs', 'investment'], weight: 10, ask: 'How much you can spend, even if it is $0.' },
  { key: 'owner', label: 'Owner', synonyms: ['owner', 'owners', 'lead', 'responsible', 'dri', 'contact', 'point person', 'project lead'], weight: 10, ask: 'One person who makes the calls and signs off.' },
  { key: 'metric', label: 'Success metric', synonyms: ['success metric', 'success metrics', 'metric', 'metrics', 'kpi', 'kpis', 'measure', 'measurement', 'success', 'results', 'how we measure'], weight: 10, ask: 'The number you will check a week after launch, and where you will read it.' },
];

export interface FieldResult {
  key: FieldKey;
  label: string;
  state: FieldState;
  points: number;
  weight: number;
  /** The brief has a heading or label for this field, even if empty. */
  present: boolean;
  /** The text found for this field, trimmed for display. */
  value?: string;
  /** Why it is weak or missing, and what to do. */
  note?: string;
}

export interface BriefReport {
  score: number;
  verdict: 'ready' | 'almost' | 'not-ready';
  verdictLabel: string;
  fields: FieldResult[];
  channels: Channel[];
  launchDate?: string;
  /** The most useful next edit, in one sentence. */
  next?: string;
  wordCount: number;
}

// ---- storage format to plain sections ----

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: '...' };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** Turn Confluence storage XHTML into lines: "# Heading", "Label | Value" for table rows, plain text otherwise. */
export function storageToLines(storage: string): string[] {
  let s = storage;
  // Confluence date lozenges carry the date in an attribute.
  s = s.replace(/<time[^>]*datetime="([^"]+)"[^>]*\/?>(?:<\/time>)?/gi, ' $1 ');
  // Mentions: keep a readable marker so "Owner" counts as filled.
  s = s.replace(/<ac:link[^>]*>\s*<ri:user[^>]*\/>\s*(?:<ac:[^>]*>[\s\S]*?<\/ac:[^>]*>)?\s*<\/ac:link>/gi, ' @person ');
  s = s.replace(/<ri:user[^>]*\/>/gi, ' @person ');
  // Template instructions ("Type the goal here") are not answers.
  s = s.replace(/<ac:placeholder[^>]*>[\s\S]*?<\/ac:placeholder>/gi, ' ');
  // Task lists: drop ids and status, one task per line.
  s = s.replace(/<ac:task-(id|uuid|status)[^>]*>[\s\S]*?<\/ac:task-\1>/gi, ' ');
  s = s.replace(/<\/?ac:(task|task-list|task-body|layout|layout-section|layout-cell)\b[^>]*>/gi, '\n');
  // Status lozenges: the title is the content ("TBD", "Approved").
  s = s.replace(/<ac:structured-macro[^>]*ac:name="status"[^>]*>([\s\S]*?)<\/ac:structured-macro>/gi, (_m, inner: string) => {
    const title = /<ac:parameter[^>]*ac:name="title"[^>]*>([\s\S]*?)<\/ac:parameter>/i.exec(inner);
    return title ? ` ${title[1]} ` : ' ';
  });
  // Drop macro parameters (they are settings, not content) but keep bodies.
  s = s.replace(/<ac:parameter[^>]*>[\s\S]*?<\/ac:parameter>/gi, ' ');
  // Table rows become one line, "Label | Value". Cells often wrap their text in <p>.
  s = s.replace(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi, (_m, inner: string) => {
    const cells = [...inner.matchAll(/<t([hd])\b[^>]*>([\s\S]*?)<\/t\1>/gi)].map((c) => ({ th: c[1].toLowerCase() === 'h', text: c[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
    if (!cells.length) return '\n';
    // A header row naming columns ("Channel | Date | Owner") is not a label and its value.
    const header = cells.length >= 2 && cells.every((c) => c.th) && cells.filter((c) => fieldForLabel(c.text)).length >= 2;
    return `\n${cells.map((c) => c.text).join(header ? ', ' : ' | ')}\n`;
  });
  s = s.replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_m, inner: string) => `\n# ${inner}\n`);
  s = s.replace(/<\/?(tr|p|li|div|br|table|tbody|thead|ul|ol|blockquote|pre)[^>]*\/?>/gi, '\n');
  s = s.replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s);
  return s
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l && l !== '|' && l !== '#');
}

/** Short or common words that name a field only when they are the whole label: "Who" yes, "Who we are" no. */
const WHOLE_LABEL_ONLY = new Set(['who', 'why', 'where', 'when', 'date', 'dates', 'launch', 'lead', 'target', 'aim', 'message', 'success', 'results', 'timing', 'cost', 'costs', 'contact', 'customer', 'customers', 'measure', 'spend']);
/** Leading words that do not change what a label names: "Campaign launch", "Total cost". */
const FILLER = /^(?:(?:the|our|key|main|primary|campaign|project|planned|proposed|total|estimated|target) )+/;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Which field a heading or label names, if any. Longest synonym wins so "launch date" beats "date". */
export function fieldForLabel(label: string): FieldKey | undefined {
  const l = norm(label);
  if (!l || l.split(' ').length > 6) return undefined;
  const core = l.replace(FILLER, '');
  let best: { key: FieldKey; len: number } | undefined;
  for (const f of FIELDS) {
    for (const syn of f.synonyms) {
      const s = norm(syn);
      const hit = l === s || core === s || (!WHOLE_LABEL_ONLY.has(s) && new RegExp(`(^| )${s}( |$)`).test(l));
      if (hit && (!best || s.length > best.len)) best = { key: f.key, len: s.length };
    }
  }
  return best?.key;
}

/** Lines starting with this are prompts the app wrote, not the team's answers. */
export const PROMPT = 'Fill in:';
/** The line written back to the brief after a plan is created. Not part of the brief, so never scored. */
export const PLAN_NOTE = 'Brief Check plan:';
const skipLine = (l: string) => l.startsWith(PROMPT) || l.startsWith(PLAN_NOTE);

/** Collect the text written under each field. Headings start a section; "Label: value" and two-cell table rows fill one directly. */
export function extractSections(lines: string[]): Partial<Record<FieldKey, string>> {
  const out: Partial<Record<FieldKey, string>> = {};
  const add = (k: FieldKey, text: string) => {
    const t = text.trim();
    if (!t) return;
    // Separate lines (list items, paragraphs) stay readable when shown back: "Email to past customers; Instagram posts".
    out[k] = out[k] ? `${out[k]}${/[.!?;:,]$/.test(out[k]!) ? '' : ';'} ${t}` : t;
  };
  let current: FieldKey | undefined;
  for (const line of lines) {
    // Prompts added by "Add missing sections" are not answers.
    if (skipLine(line)) continue;
    if (line.startsWith('# ')) {
      current = fieldForLabel(line.slice(2));
      // An empty heading still counts as "present", so nothing adds it twice.
      // A later heading for a part already written replaces it: approved answers are appended at the end and should win.
      if (current) out[current] = '';
      continue;
    }
    const row = line.split(/ \|(?: |$)/);
    if (row.length >= 2) {
      const k = fieldForLabel(row[0]);
      if (k) {
        // An empty value cell still counts as "present".
        out[k] = out[k] ?? '';
        add(k, row.slice(1).join(' '));
        continue;
      }
    }
    const colon = /^([^:]{1,40}):\s*(.*)$/.exec(line);
    if (colon) {
      const k = fieldForLabel(colon[1]);
      if (k) {
        add(k, colon[2]);
        // A label with nothing after it ("Budget:") opens a section for the lines below.
        current = colon[2].trim() ? current : k;
        if (!colon[2].trim()) out[k] = out[k] ?? '';
        continue;
      }
    }
    if (current) add(current, line);
  }
  return out;
}

// ---- dates ----

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

function valid(y: number, m: number, d: number): Date | undefined {
  const date = new Date(Date.UTC(y, m, d));
  return date.getUTCMonth() === m && date.getUTCDate() === d ? date : undefined;
}

/** Find the first date in free text. Dates without a year mean the next time that day comes round. */
export function parseDate(text: string, today: string): string | undefined {
  const t = text.toLowerCase();
  const now = new Date(`${today}T00:00:00Z`);
  const withYear = (m: number, d: number, y?: number) => {
    if (y !== undefined) return valid(y < 100 ? 2000 + y : y, m, d);
    const thisYear = valid(now.getUTCFullYear(), m, d);
    if (thisYear && thisYear >= now) return thisYear;
    return valid(now.getUTCFullYear() + 1, m, d);
  };
  const candidates: { at: number; date?: Date }[] = [];
  for (const m of t.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) candidates.push({ at: m.index!, date: valid(+m[1], +m[2] - 1, +m[3]) });
  for (const m of t.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g)) candidates.push({ at: m.index!, date: withYear(+m[1] - 1, +m[2], m[3] ? +m[3] : undefined) });
  // Whole month names or abbreviations only, so "marketing 2" or "may 5x" are not dates.
  const mon = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?';
  for (const m of t.matchAll(new RegExp(`\\b${mon}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?(?![a-z0-9])`, 'g')))
    candidates.push({ at: m.index!, date: withYear(MONTHS.indexOf(m[1].slice(0, 3)), +m[2], m[3] ? +m[3] : undefined) });
  for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${mon}(?:,?\\s+(\\d{4}))?(?![a-z0-9])`, 'g')))
    candidates.push({ at: m.index!, date: withYear(MONTHS.indexOf(m[2].slice(0, 3)), +m[1], m[3] ? +m[3] : undefined) });
  const first = candidates.filter((c) => c.date).sort((a, b) => a.at - b.at)[0];
  return first?.date ? isoDate(first.date) : undefined;
}

// ---- channels ----

const CHANNEL_WORDS: Record<Channel, RegExp> = {
  email: /\b(e-?mails?|newsletters?|mailchimp|klaviyo)\b/,
  social: /\b(social|instagram|facebook|linkedin|tiktok|twitter|threads|bluesky|youtube|pinterest|reels?)\b/,
  web: /\b(website|landing page|web ?page|blog|site|homepage)\b/,
  ads: /\b(ads?|paid|ppc|adwords|sponsored|boosted|advertising)\b/,
  print: /\b(print|flyers?|posters?|mailers?|postcards?|brochures?|direct mail|signage|door hangers?)\b/,
  event: /\b(events?|webinars?|workshops?|open house|booth|pop-?up|meetup|launch party)\b/,
  sms: /\b(sms|text messages?|texts)\b/,
};

export const CHANNEL_LABEL: Record<Channel, string> = { email: 'Email', social: 'Social', web: 'Website', ads: 'Paid ads', print: 'Print', event: 'Event', sms: 'Text messages' };

export function detectChannels(text: string): Channel[] {
  const t = text.toLowerCase();
  return (Object.keys(CHANNEL_WORDS) as Channel[]).filter((c) => CHANNEL_WORDS[c].test(t));
}

// ---- scoring ----

const PLACEHOLDER = /^(tbd|tba|tbc|to be (decided|determined|confirmed)|n\/?a|\?+|-+|todo|xxx|\.\.\.|coming soon|later)\.?$/i;
const VAGUE_AUDIENCE = /\b(everyone|everybody|anyone|all customers|general public|the public|all ages|people)\b/i;
const hasNumber = (s: string) => /\d/.test(s);
const YEAR =
  /(^\s*|\b(?:in|by|of|before|until|till|through|during|since|end|early|late|mid|fiscal|fy|q[1-4]|h[12]|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+|[,'’]\s*)(?:19|20)\d{2}\b|\s(?:19|20)\d{2}\s*[.!]?\s*$/gi;
/** A target you can count:a number that is not just a quarter, a fiscal year or a year ("Q2 push" and "2027 refresh" are not targets). */
const hasTarget = (s: string) =>
  /\d/.test(
    s
      .replace(/\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?\s+\d{1,2}(st|nd|rd|th)?\b/gi, '')
      // Whole month names only: "50 marketing leads" and "25 decision makers" are targets.
      .replace(/\b\d{1,2}(st|nd|rd|th)?\s+(of\s+)?(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sep(t|tember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?(?![a-z])/gi, '')
      .replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b|\b\d{4}-\d{2}-\d{2}\b/g, '')
      // A year only where a year reads as one ("by 2027", "March 2027", "Q2 2027", "2027 refresh"), so "Sell 2000 tickets" keeps its count.
      .replace(YEAR, '$1')
      .replace(/\b(q[1-4]|fy\s?\d{2,4}|h[12])\b/gi, ''),
  );
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const clip = (s: string, n = 160) => (s.length > n ? `${s.slice(0, n - 3).trimEnd()}...` : s);

function judge(key: FieldKey, value: string, today: string): { state: FieldState; note?: string } {
  const v = value.trim();
  if (!v) return { state: 'missing' };
  if (PLACEHOLDER.test(v.replace(/^[[({<"'\s]+|[\])}>"'\s]+$/g, ''))) return { state: 'missing', note: `Marked "${v}". Fill it in before work starts.` };
  switch (key) {
    case 'goal':
      return hasTarget(v) ? { state: 'good' } : { state: 'weak', note: 'Add a number to aim for, so you can tell afterwards whether it worked.' };
    case 'audience':
      if (VAGUE_AUDIENCE.test(v) && words(v) < 8) return { state: 'weak', note: `"${clip(v, 40)}" is hard to reach. Name the group you will actually contact.` };
      return words(v) < 3 ? { state: 'weak', note: 'Say a little more: who they are, where they are, and what they care about.' } : { state: 'good' };
    case 'message':
      return words(v) < 5 ? { state: 'weak', note: 'Write the message out as a sentence a customer would read.' } : { state: 'good' };
    case 'channels':
      return detectChannels(v).length ? { state: 'good' } : { state: 'weak', note: 'Name the channels (email, social, website, ads, print, event, text) so the plan knows what to schedule.' };
    case 'launch': {
      const date = parseDate(v, today);
      if (!date) return { state: 'weak', note: 'Write the launch as a date, like March 14, 2027, so the plan can count back from it.' };
      if (date < today) return { state: 'weak', note: `The launch date (${niceDate(date)}) has already passed. Move it or mark the brief as done.` };
      return { state: 'good' };
    }
    case 'budget':
      return hasNumber(v) || /\b(free|none|no budget|zero)\b/i.test(v) ? { state: 'good' } : { state: 'weak', note: 'Put an amount on it, even $0, so nobody guesses.' };
    case 'owner':
      return { state: 'good' };
    case 'metric':
      return hasTarget(v) ? { state: 'good' } : { state: 'weak', note: 'Give the metric a target number, like 25 sign-ups or a 3% click rate.' };
  }
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "2027-03-15" as "Mon, Mar 15, 2027", for people. Anything else is returned as is. */
export function niceDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  // Impossible dates (Feb 30, month 13) would roll over into real ones: show them as written.
  if (d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return iso;
  return `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function scoreBrief(storage: string, today: string): BriefReport {
  const lines = storageToLines(storage);
  const sections = extractSections(lines);
  const all = lines.filter((l) => !l.startsWith('# ') && !skipLine(l)).join(' ');
  const fields: FieldResult[] = FIELDS.map((f) => {
    const value = sections[f.key] ?? '';
    const { state, note } = judge(f.key, value, today);
    const points = state === 'good' ? f.weight : state === 'weak' ? Math.round(f.weight / 2) : 0;
    return { key: f.key, label: f.label, state, points, weight: f.weight, present: f.key in sections, ...(value.trim() ? { value: clip(f.key === 'launch' ? niceDate(value) : value.trim()) } : {}), note: note ?? (state === 'missing' ? f.ask : undefined) };
  });
  const score = fields.reduce((n, f) => n + f.points, 0);
  // Channels: prefer the Channels section, fall back to the whole brief so a plan still has something to work with.
  const channels = detectChannels(sections.channels ?? '').length ? detectChannels(sections.channels ?? '') : detectChannels(all);
  const launchDate = sections.launch ? parseDate(sections.launch, today) : undefined;
  const verdict = score >= 85 ? 'ready' : score >= 60 ? 'almost' : 'not-ready';
  const verdictLabel = verdict === 'ready' ? 'Ready to plan' : verdict === 'almost' ? 'Almost there' : 'Not ready';
  // Next step: the heaviest missing field, else the heaviest weak one.
  const order = [...fields].filter((f) => f.state !== 'good').sort((a, b) => (a.state === b.state ? b.weight - a.weight : a.state === 'missing' ? -1 : 1));
  const top = order[0];
  const name = top?.label.toLowerCase();
  const next = !top
    ? undefined
    : top.state === 'weak'
      ? `Sharpen the ${name}. ${top.note}`
      : top.value
        ? `Fill in the ${name}. It still says "${top.value}".`
        : `Add the ${name}. ${top.note}`;
  return { score, verdict, verdictLabel, fields, channels, ...(launchDate ? { launchDate } : {}), ...(next ? { next } : {}), wordCount: words(all) };
}

/** Storage XHTML for the sections a brief is missing, ready to append to the page. */
export function outlineFor(missing: FieldKey[]): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return missing
    .map((k) => FIELDS.find((f) => f.key === k)!)
    .map((f) => `<h2>${esc(f.label)}</h2><p><em>${PROMPT} ${esc(f.ask)}</em></p>`)
    .join('');
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Storage XHTML for answers the user approved (usually drafted by the Rovo agent),
 * written as "Label: answer" lines. Lines that name no field are ignored.
 */
export function answersFor(text: string): { xhtml: string; fields: FieldKey[] } {
  const fields: FieldKey[] = [];
  let xhtml = '';
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*[-*]?\s*([^:]{1,40}):\s*(.+)$/.exec(line);
    if (!m) continue;
    const key = fieldForLabel(m[1]);
    if (!key || fields.includes(key)) continue;
    fields.push(key);
    xhtml += `<h2>${escXml(FIELDS.find((f) => f.key === key)!.label)}</h2><p>${escXml(m[2].trim())}</p>`;
  }
  return { xhtml, fields };
}

/** The line linking the brief to its Jira plan. */
export function planNote(count: number, projectKey: string, link: string, date: string): string {
  const what = `${count} tasks in ${escXml(projectKey)}`;
  return `<hr /><p><em>${PLAN_NOTE} ${link ? `<a href="${escXml(link)}">${what}</a>` : what}, created ${escXml(date)}.</em></p>`;
}

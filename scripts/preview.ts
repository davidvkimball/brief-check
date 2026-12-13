// Run the real scoring and planning code on the sample brief and
//   1. print the result (pnpm demo), and
//   2. write docs/preview.html, a static picture of the Confluence popup for the
//      README. The app itself renders with Atlassian UI Kit inside Confluence.
import { writeFileSync } from 'node:fs';
import { scoreBrief } from '../src/core/brief.ts';
import { buildPlan } from '../src/core/plan.ts';
import { sampleBrief, SAMPLE_TITLE } from '../src/core/sample.ts';

const today = process.argv[2] ?? '2027-02-01';
const launch = process.argv[3] ?? '2027-03-15';
const r = scoreBrief(sampleBrief(launch), today);
const plan = buildPlan(r.launchDate!, r.channels, today);

console.log(`${SAMPLE_TITLE}: ${r.score}/100, ${r.verdictLabel}`);
console.log(`Next: ${r.next}`);
for (const f of r.fields) console.log(`  ${f.state.padEnd(7)} ${f.label.padEnd(15)} ${String(f.points).padStart(2)}/${f.weight}  ${f.note ?? ''}`);
console.log(`\nPlan (today ${today}, launch ${plan.launchDate}): ${plan.summary}`);
for (const t of plan.tasks) console.log(`  ${t.due}${t.late ? ' LATE' : '     '} ${t.summary}`);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
const tone = { good: ['#DCFFF1', '#216E4E', 'Good'], weak: ['#FFF7D6', '#7F5F01', 'Weak'], missing: ['#FFECEB', '#AE2E24', 'Missing'] } as const;
const lozenge = (s: keyof typeof tone) => `<span class="loz" style="background:${tone[s][0]};color:${tone[s][1]}">${tone[s][2]}</span>`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Brief Check preview</title>
<style>
  :root { font-family: "Atlassian Sans", "Inter", "Adwaita Sans", "Liberation Sans", system-ui, sans-serif; color: #172B4D; }
  body { margin: 0; background: #F7F8F9; }
  .page { display: grid; grid-template-columns: 1fr 440px; gap: 32px; padding: 40px 48px; max-width: 1360px; }
  .doc { background: #fff; border-radius: 8px; padding: 40px 56px; box-shadow: 0 1px 2px rgba(9,30,66,.15); }
  .doc h1 { font-size: 30px; font-weight: 600; margin: 0 0 6px; }
  .byline { display: flex; gap: 12px; align-items: center; color: #626F86; font-size: 14px; margin-bottom: 28px; }
  .chip { display: inline-flex; gap: 6px; align-items: center; background: #E9F2FF; color: #0C66E4; border-radius: 4px; padding: 2px 8px; font-weight: 600; }
  .chip i { width: 14px; height: 14px; border-radius: 3px; background: #0C66E4; display: inline-block; }
  .doc h2 { font-size: 20px; font-weight: 600; margin: 26px 0 6px; }
  .doc p, .doc li { font-size: 16px; line-height: 1.6; margin: 0; }
  .doc table { border-collapse: collapse; margin-top: 22px; }
  .doc th, .doc td { border: 1px solid #DCDFE4; padding: 8px 14px; text-align: left; font-size: 15px; }
  .doc th { background: #F7F8F9; }
  .pop { background: #fff; border-radius: 8px; box-shadow: 0 8px 12px rgba(9,30,66,.15), 0 0 1px rgba(9,30,66,.31); padding: 20px 24px; align-self: start; }
  .head { display: flex; justify-content: space-between; align-items: center; }
  .score { font-size: 28px; font-weight: 600; }
  .loz { font-size: 11px; font-weight: 700; text-transform: uppercase; border-radius: 3px; padding: 1px 5px; letter-spacing: .02em; white-space: nowrap; }
  .bar { height: 6px; background: #DCDFE4; border-radius: 3px; margin: 10px 0 14px; }
  .bar span { display: block; height: 6px; border-radius: 3px; background: #0C66E4; }
  .msg { background: #FFF7D6; border-radius: 4px; padding: 10px 12px; font-size: 14px; line-height: 1.45; }
  h3 { font-size: 13px; text-transform: uppercase; letter-spacing: .03em; color: #626F86; margin: 20px 0 6px; }
  .row { border-bottom: 1px solid #DCDFE4; padding: 7px 0; font-size: 14px; }
  .row b { margin: 0 6px; }
  .row .pts { color: #626F86; }
  .row .note { color: #626F86; margin-top: 3px; line-height: 1.4; }
  .row .found { margin-top: 3px; line-height: 1.4; }
  .more { color: #44546F; font-weight: 600; font-size: 14px; padding: 8px 0 2px; }
  .task { display: grid; grid-template-columns: 92px 1fr; border-bottom: 1px solid #DCDFE4; padding: 5px 0; font-size: 13.5px; }
  .task span:first-child { color: #626F86; }
  .go { display: flex; gap: 8px; align-items: end; margin-top: 12px; font-size: 13px; }
  .go label { display: block; color: #626F86; font-weight: 600; margin-bottom: 4px; }
  .go .in { border: 2px solid #8590A2; border-radius: 4px; padding: 5px 8px; width: 80px; font-size: 14px; }
  .btn { background: #0C66E4; color: #fff; border-radius: 4px; padding: 8px 12px; font-weight: 600; font-size: 14px; }
</style></head><body>
<div class="page">
  <div class="doc">
    <h1>${esc(SAMPLE_TITLE)}</h1>
    <div class="byline">Owned by Maya Ortiz <span class="chip"><i></i>Brief ${r.score}/100</span></div>
    ${sampleBrief(launch).replace(/<time datetime="([^"]+)" \/>/g, (_m, d: string) => esc(fmt(d)))}
  </div>
  <div class="pop">
    <div class="head"><span class="score">${r.score}/100</span>${lozenge(r.verdict === 'ready' ? 'good' : r.verdict === 'almost' ? 'weak' : 'missing').replace(/Weak|Good|Missing/, esc(r.verdictLabel))}</div>
    <div class="bar"><span style="width:${r.score}%"></span></div>
    <div class="msg">${esc(r.next ?? '')}</div>
    <h3>What the brief says</h3>
    ${r.fields.map((f) => `<div class="row">${lozenge(f.state)}<b>${esc(f.label)}</b><span class="pts">${f.points}/${f.weight}</span>${f.value ? `<div class="found">${esc(f.value)}</div>` : ''}${f.note ? `<div class="note">${esc(f.note)}</div>` : ''}</div>`).join('\n    ')}
    <h3>Launch plan</h3>
    <div style="font-size:14px;margin-bottom:6px">Launch ${esc(fmt(plan.launchDate))}. ${esc(plan.summary)}</div>
    ${plan.tasks.slice(0, 6).map((t) => `<div class="task"><span>${esc(fmt(t.due))}</span><span>${esc(t.summary)}</span></div>`).join('\n    ')}
    <div class="more">Show all ${plan.tasks.length} tasks</div>
    <div class="go"><div><label>Jira project key</label><div class="in">MKT</div></div><span class="btn">Create ${plan.tasks.length} Jira tasks</span></div>
  </div>
</div>
</body></html>
`;
const out = new URL('../docs/preview.html', import.meta.url).pathname;
writeFileSync(out, html);
console.log(`\nWrote ${out}`);

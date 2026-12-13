import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Label, Link, Lozenge, ProgressBar, SectionMessage, Spinner, Stack, Strong, Text, Textfield, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';
import type { BriefReport, FieldResult } from '../core/brief';
import type { LaunchPlan } from '../core/plan';
import type { Progress } from '../core/progress';

interface Saved {
  projectKey: string;
  keys: string[];
  link: string;
  createdAt: string;
  launchDate: string;
}

interface CheckResult {
  page?: { id: string; title: string; url: string };
  report?: BriefReport;
  plan?: LaunchPlan;
  saved?: Saved;
  progress?: Progress;
  progressError?: string;
  lastProject?: string;
  error?: string;
}

const STATE: Record<FieldResult['state'], { label: string; appearance: 'success' | 'moved' | 'removed' }> = {
  good: { label: 'Good', appearance: 'success' },
  weak: { label: 'Weak', appearance: 'moved' },
  missing: { label: 'Missing', appearance: 'removed' },
};

const VERDICT: Record<BriefReport['verdict'], 'success' | 'warning' | 'error'> = { ready: 'success', almost: 'warning', 'not-ready': 'error' };

const row = xcss({ paddingBlock: 'space.075', borderBottomColor: 'color.border', borderBottomStyle: 'solid', borderBottomWidth: 'border.width' });
const dateCol = xcss({ width: '96px' });
const card = xcss({ padding: 'space.150', backgroundColor: 'color.background.neutral.subtle', borderRadius: 'border.radius' });

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

function App() {
  const [data, setData] = useState<CheckResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ appearance: 'success' | 'error' | 'information'; text: string; link?: { href: string; label: string } } | null>(null);
  const [project, setProject] = useState('');
  const [confirmAgain, setConfirmAgain] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = async () => {
    const r = (await invoke('check')) as CheckResult;
    setData(r);
    if (r.lastProject || r.saved?.projectKey) setProject((p) => p || r.saved?.projectKey || r.lastProject || '');
  };

  useEffect(() => {
    load().catch(() => setData({ error: 'Brief Check could not load. Close and open it again.' }));
  }, []);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    setNotice(null);
    try {
      await fn();
    } catch {
      setNotice({ appearance: 'error', text: 'That did not work. Check your connection and try again.' });
    } finally {
      setBusy(null);
    }
  };

  const addSections = () =>
    run('sections', async () => {
      const r = (await invoke('addSections')) as { added?: string[]; error?: string };
      if (r.error) return setNotice({ appearance: 'error', text: r.error });
      setNotice({ appearance: 'success', text: r.added?.length ? `Added ${r.added.join(', ')} to the page. Reload the page to fill them in.` : 'Every section already has a heading.' });
      await load();
    });

  const sample = () =>
    run('sample', async () => {
      const r = (await invoke('createSample')) as { created?: { url: string }; error?: string };
      if (r.error) return setNotice({ appearance: 'error', text: r.error });
      setNotice({ appearance: 'success', text: 'Sample brief created as a child of this page.', link: r.created?.url ? { href: r.created.url, label: 'Open the sample brief' } : undefined });
    });

  const createPlan = () =>
    run('plan', async () => {
      const r = (await invoke('createPlan', { projectKey: project, force: confirmAgain })) as { saved?: Saved; created?: { key: string }[]; failed?: string[]; noDueDate?: number; linkedOnPage?: boolean; error?: string };
      if (r.error) {
        if (r.saved) setConfirmAgain(true);
        return setNotice({ appearance: 'error', text: r.error });
      }
      setConfirmAgain(false);
      const extra = [r.failed?.length ? `${r.failed.length} could not be created.` : '', r.noDueDate ? `${r.noDueDate} have the due date in the description because the project hides the due date field.` : '', r.linkedOnPage ? 'A link to them is at the bottom of the brief.' : 'The link could not be added to the brief (no edit rights or someone was saving).'].filter(Boolean).join(' ');
      setNotice({ appearance: 'success', text: `Created ${r.created?.length ?? 0} tasks in ${r.saved?.projectKey}. ${extra}`.trim(), link: r.saved?.link ? { href: r.saved.link, label: 'See them in Jira' } : undefined });
      await load();
    });

  if (!data) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Reading the brief" />
        <Text>Reading the brief...</Text>
      </Inline>
    );
  }
  if (data.error || !data.report) return <SectionMessage appearance="error" title="Brief Check could not read this page"><Text>{data.error ?? 'Unknown problem.'}</Text></SectionMessage>;

  const { report, plan, saved, progress, progressError } = data;
  const missingHeadings = report.fields.filter((f) => !f.present).length;
  // Nearly empty, or not a brief at all (the byline's test: fewer than 3 brief parts named). Once the
  // sections are added, the field list takes over.
  const empty = (report.wordCount < 15 && missingHeadings > 0) || report.fields.filter((f) => f.present).length < 3;

  return (
    <Stack space="space.200">
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" spread="space-between">
          <Heading size="medium">{`${report.score}/100`}</Heading>
          <Lozenge appearance={STATE[report.verdict === 'ready' ? 'good' : report.verdict === 'almost' ? 'weak' : 'missing'].appearance} isBold>
            {report.verdictLabel}
          </Lozenge>
        </Inline>
        <ProgressBar value={report.score / 100} ariaLabel={`Brief score ${report.score} out of 100`} appearance={report.verdict === 'ready' ? 'success' : 'default'} />
        {report.next ? (
          <SectionMessage appearance={VERDICT[report.verdict]} title="Next edit">
            <Text>{report.next}</Text>
          </SectionMessage>
        ) : (
          <SectionMessage appearance="success">
            <Text>Everything a team needs to start is here. Create the launch plan below.</Text>
          </SectionMessage>
        )}
      </Stack>

      {notice && (
        <SectionMessage appearance={notice.appearance}>
          <Text>{notice.text}</Text>
          {notice.link && <Link href={notice.link.href} openNewTab>{notice.link.label}</Link>}
        </SectionMessage>
      )}

      {empty && (
        <Box xcss={card}>
          <Stack space="space.100">
            <Text>This page does not look like a brief yet. Add the eight sections as headings, or create a filled-in example to see what Brief Check looks for.</Text>
            <Inline space="space.100">
              <Button appearance="primary" onClick={addSections} isDisabled={busy !== null}>{busy === 'sections' ? 'Adding...' : 'Add the sections'}</Button>
              <Button onClick={sample} isDisabled={busy !== null}>{busy === 'sample' ? 'Creating...' : 'Create a sample brief'}</Button>
            </Inline>
          </Stack>
        </Box>
      )}

      {!empty && (
      <Stack space="space.0">
        <Heading size="xsmall">What the brief says</Heading>
        {report.fields.map((f) => (
          <Box key={f.key} xcss={row}>
            <Stack space="space.050">
              <Inline space="space.100" alignBlock="center">
                <Lozenge appearance={STATE[f.state].appearance}>{STATE[f.state].label}</Lozenge>
                <Strong>{f.label}</Strong>
                <Text>{`${f.points}/${f.weight}`}</Text>
              </Inline>
              {f.value && <Text>{f.value}</Text>}
              {f.note && <Text color="color.text.subtle">{f.note}</Text>}
            </Stack>
          </Box>
        ))}
        {!empty && missingHeadings > 0 && (
          <Box paddingBlockStart="space.100">
            <Button onClick={addSections} isDisabled={busy !== null}>{busy === 'sections' ? 'Adding...' : `Add ${missingHeadings} missing ${missingHeadings === 1 ? 'section' : 'sections'} to the page`}</Button>
          </Box>
        )}
      </Stack>
      )}

      <Stack space="space.100">
        <Heading size="xsmall">Launch plan</Heading>
        {!plan ? (
          <Text>Add a launch date to the brief and Brief Check counts every task back from it.</Text>
        ) : (
          <>
            <Text>{`Launch ${fmt(plan.launchDate)}. ${plan.summary}`}</Text>
            <Stack space="space.0">
              {(showAll ? plan.tasks : plan.tasks.slice(0, 6)).map((t, i) => (
                <Box key={`${t.summary}-${i}`} xcss={row}>
                  <Inline space="space.100" alignBlock="center">
                    <Box xcss={dateCol}><Text color="color.text.subtle">{fmt(t.due)}</Text></Box>
                    {t.late && <Lozenge appearance="removed">Late</Lozenge>}
                    <Text>{t.summary}</Text>
                  </Inline>
                </Box>
              ))}
            </Stack>
            {plan.tasks.length > 6 && (
              <Button appearance="subtle" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${plan.tasks.length} tasks`}</Button>
            )}
            {progress && (
              <SectionMessage appearance={progress.state === 'behind' ? 'error' : progress.state === 'at-risk' ? 'warning' : 'success'} title={`In Jira: ${progress.stateLabel}`}>
                <Text>{progress.summary}</Text>
                {progress.overdue.slice(0, 3).map((i) => (
                  <Text key={i.key}>{`${i.key} ${i.summary}, due ${fmt(i.due!)}, ${i.assignee ?? 'unassigned'}`}</Text>
                ))}
              </SectionMessage>
            )}
            {progressError && <Text color="color.text.subtle">{`Could not check the plan in Jira: ${progressError}`}</Text>}
            {saved && (
              <SectionMessage appearance="information">
                <Text>{`Plan created ${fmt(saved.createdAt)}: ${saved.keys.length} tasks in ${saved.projectKey} (${saved.keys[0]} to ${saved.keys.at(-1)}).`}</Text>
                {saved.link && <Link href={saved.link} openNewTab>See them in Jira</Link>}
              </SectionMessage>
            )}
            {plan.lateCount < plan.tasks.length && (
              <Inline space="space.100" alignBlock="end">
                <Box xcss={xcss({ width: '120px' })}>
                  <Label labelFor="project">Jira project key</Label>
                  <Textfield id="project" name="project" placeholder="MKT" value={project} onChange={(e) => { setProject(String(e.target.value ?? '').toUpperCase()); setConfirmAgain(false); }} />
                </Box>
                <Button appearance={confirmAgain ? 'warning' : 'primary'} onClick={createPlan} isDisabled={busy !== null || !project.trim()}>
                  {busy === 'plan' ? 'Creating...' : confirmAgain ? `Create ${plan.tasks.length} tasks again` : `Create ${plan.tasks.length} Jira tasks`}
                </Button>
              </Inline>
            )}
          </>
        )}
      </Stack>

      {!empty && (
        <Inline space="space.100" alignBlock="center">
          <Text color="color.text.subtle">New to Brief Check?</Text>
          <Button appearance="subtle" onClick={sample} isDisabled={busy !== null}>{busy === 'sample' ? 'Creating...' : 'Create a sample brief'}</Button>
        </Inline>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

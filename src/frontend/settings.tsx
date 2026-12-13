import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Box, Button, Heading, Inline, Label, SectionMessage, Spinner, Stack, Text, Textfield, xcss } from '@forge/react';
import { invoke } from '@forge/bridge';

interface ChannelLead {
  id: string;
  name: string;
  days: number;
  defaultDays: number;
}

const row = xcss({ paddingBlock: 'space.075', borderBottomColor: 'color.border', borderBottomStyle: 'solid', borderBottomWidth: 'border.width' });
const field = xcss({ width: '96px' });

function Settings() {
  const [channels, setChannels] = useState<ChannelLead[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ appearance: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    invoke('getLeads')
      .then((r: any) => {
        if (r.error) return setNotice({ appearance: 'error', text: r.error });
        setChannels(r.channels);
        setValues(Object.fromEntries(r.channels.map((c: ChannelLead) => [c.id, String(c.days)])));
      })
      .catch(() => setNotice({ appearance: 'error', text: 'Settings could not load. Reload the page.' }));
  }, []);

  const save = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const r = (await invoke('saveLeads', { leads: values })) as { saved?: boolean; error?: string };
      setNotice(r.error ? { appearance: 'error', text: r.error } : { appearance: 'success', text: 'Saved. New plans in this space use these lead times.' });
    } catch {
      setNotice({ appearance: 'error', text: 'That did not save. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => channels && setValues(Object.fromEntries(channels.map((c) => [c.id, String(c.defaultDays)])));

  return (
    <Stack space="space.200">
      <Heading size="medium">Brief Check lead times</Heading>
      <Text>How many working days before launch each channel's work starts in this space. The other steps for that channel stretch or shrink to fit. Plans already created in Jira do not change.</Text>
      {notice && (
        <SectionMessage appearance={notice.appearance}>
          <Text>{notice.text}</Text>
        </SectionMessage>
      )}
      {!channels ? (
        !notice && <Spinner label="Loading settings" />
      ) : (
        <Stack space="space.0">
          {channels.map((c) => (
            <Box key={c.id} xcss={row}>
              <Inline space="space.200" alignBlock="center">
                <Box xcss={field}>
                  <Label labelFor={`lead-${c.id}`}>{c.name}</Label>
                  <Textfield id={`lead-${c.id}`} type="number" value={values[c.id] ?? ''} onChange={(e) => setValues({ ...values, [c.id]: String(e.target.value ?? '') })} />
                </Box>
                <Text color="color.text.subtle">{`working days before launch (default ${c.defaultDays})`}</Text>
              </Inline>
            </Box>
          ))}
        </Stack>
      )}
      {channels && (
        <Inline space="space.100">
          <Button appearance="primary" onClick={save} isDisabled={busy}>{busy ? 'Saving...' : 'Save'}</Button>
          <Button appearance="subtle" onClick={reset} isDisabled={busy}>Back to defaults</Button>
        </Inline>
      )}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <Settings />
  </React.StrictMode>,
);

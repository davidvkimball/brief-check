// Validate manifest.yml with Forge's own schema and validators, offline.
// (forge lint needs a login; this runs anywhere.)
const path = require('node:path');
const fs = require('node:fs');
const store = path.join(__dirname, '..', 'node_modules', '.pnpm');
const dir = fs.readdirSync(store).find((d) => d.startsWith('@forge+manifest@'));
if (!dir) throw new Error('Run pnpm install first.');
const { validate } = require(path.join(store, dir, 'node_modules', '@forge', 'manifest'));
// app.rovo is required by Forge for rovo:skill and rovo:mcp apps (forge lint checks it),
// but @forge/manifest 13.10.0 and older don't know the field yet, so skip only that error.
const known = (e) => /additional property 'rovo'/.test(e.message);
validate(false, path.join(__dirname, '..', 'manifest.yml')).then((r) => {
  const errors = (r.errors ?? []).filter((e) => !known(e));
  for (const e of errors) console.error(`manifest.yml:${e.line}: ${e.message}`);
  if (errors.length) process.exit(1);
  console.log('manifest.yml is valid');
});

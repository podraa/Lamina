/** CP4.198: idempotently enable Worker first for staging /league.html only.
 * Existing D1 bindings, secrets, asset paths and compatibility flags are preserved.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function addPreviewAssetRoute(source) {
  const match = /("run_worker_first"\s*:\s*\[)([^\]]*)(\])/m.exec(source);
  if (!match) throw new Error('Cannot find assets.run_worker_first array in wrangler.jsonc. No changes made.');
  const existing = [...match[2].matchAll(/"([^"]+)"/g)].map(x=>x[1]);
  if (!existing.includes('/api') || !existing.includes('/api/*')) {
    throw new Error('Expected existing API asset routes. No changes made.');
  }
  if (existing.includes('/league.html')) return {source, changed:false};
  return {source:source.replace(match[0], `${match[1]}${match[2].trimEnd()}, "/league.html"${match[3]}`),changed:true};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = resolve(process.cwd(), 'wrangler.jsonc');
  const original = readFileSync(target, 'utf8');
  const result = addPreviewAssetRoute(original);
  if (result.changed) writeFileSync(target,result.source);
  process.stdout.write(result.changed
    ? 'Updated Wrangler run_worker_first: added /league.html. Other settings preserved.\n'
    : 'Wrangler already handles /league.html first. No changes needed.\n');
}

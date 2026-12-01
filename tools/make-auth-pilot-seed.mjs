/** Create a PRIVATE one-user SQL seed from already-imported D1 legacy_auth_users. */
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function seedSQL(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) {
    throw new Error('Enter one valid email address');
  }
  const literal = `'${normalized.replaceAll("'", "''")}'`;
  const date = `COALESCE(a."created_at", strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
  return `-- PRIVATE: selected existing pilot email. Do not commit, upload, or share.\n`+
    `-- Preflight manually: SELECT COUNT(*) FROM legacy_auth_users WHERE lower(email)=${literal}; (must be exactly 1)\n`+
    `INSERT INTO "user" ("id","name","email","emailVerified","createdAt","updatedAt")\n`+
    `SELECT a."id", COALESCE(NULLIF(TRIM(p."username"),''),'Lamina member'), a."email", 1, ${date}, ${date}\n`+
    `FROM "legacy_auth_users" a LEFT JOIN "profiles" p ON p."id"=a."id"\n`+
    `WHERE lower(a."email")=${literal};\n`+
    `INSERT INTO "account" ("id","accountId","providerId","userId","password","createdAt","updatedAt")\n`+
    `SELECT a."id"||':credential',a."id",'credential',a."id",NULL, ${date}, ${date}\n`+
    `FROM "legacy_auth_users" a WHERE lower(a."email")=${literal};\n`+
    `SELECT (SELECT COUNT(*) FROM "user") AS pilot_users, (SELECT COUNT(*) FROM "account" WHERE "providerId"='credential') AS credential_rows;\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const rl = createInterface({input, output});
  try {
    const email = await rl.question('Email of the ONE account you control for the pilot: ');
    const sql = seedSQL(email);
    const dir = join(homedir(), 'Downloads', 'BattleTowerPrivateMigration');
    await mkdir(dir, {recursive:true});
    const file = join(dir, 'lamina-auth-pilot-seed-PRIVATE.sql');
    await writeFile(file, sql, {flag:'wx', mode:0o600});
    output.write(`Created private seed SQL: ${file}\nRun it only against battle-tower-migration-test after preflight.\n`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
  finally { rl.close(); }
}

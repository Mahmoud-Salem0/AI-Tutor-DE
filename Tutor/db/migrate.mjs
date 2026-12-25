/**
 * DeutschMeister AI 2.0 — Database & Local Logs Migration Script
 * Initializes the structured Tutor/Logs/ directory tree, validates db/schema.sql,
 * and initializes default retention policies and AI provider registry without inventing credentials.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ensureStorageInitialized, getStoragePaths } from '../lib/storage.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_FILE = path.join(__dirname, 'schema.sql');

export async function runMigrations(options = {}) {
  const schemaSql = await fs.readFile(SCHEMA_FILE, 'utf8');
  const tableMatches = [...schemaSql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z_]+)/gi)].map((m) => m[1]);
  await ensureStorageInitialized(options);
  const paths = getStoragePaths(options.baseDir);
  return {
    status: 'ok',
    schemaVersion: '2.0.0',
    tablesDefined: tableMatches,
    logsRoot: paths.logsRoot,
    dbRoot: paths.dbRoot
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runMigrations()
    .then((res) => {
      console.log('DeutschMeister AI 2.0 Migration Complete:', JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

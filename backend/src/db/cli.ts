// Usage: tsx src/db/cli.ts <migrate|seed|setup>
import { loadConfig } from '../config';
import { runMigrations, runSeeds } from './migrate';
import { createPool } from './pool';

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command !== 'migrate' && command !== 'seed' && command !== 'setup') {
    console.error('Usage: db/cli <migrate|seed|setup>');
    process.exitCode = 1;
    return;
  }

  const pool = createPool(loadConfig().databaseUrl);
  try {
    if (command === 'migrate' || command === 'setup') await runMigrations(pool);
    if (command === 'seed' || command === 'setup') await runSeeds(pool);
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});

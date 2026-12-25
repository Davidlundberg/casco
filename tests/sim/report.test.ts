import { it } from 'vitest';
import { report } from './bots';

it.runIf(process.env.REPORT)('prints the balance table', () => {
  console.log(JSON.stringify(report(Number(process.env.SEEDS ?? 200)), null, 1));
}, 600_000);

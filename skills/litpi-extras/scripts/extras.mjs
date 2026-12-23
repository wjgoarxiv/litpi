// usage: node extras.mjs <skill> [--yes]
// Without --yes it only says what it would do.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EXTRAS, install, plan, SOURCE } from '../../../lib/extras.mjs';

const args = process.argv.slice(2);
const id = args.find((arg) => !arg.startsWith('-'));
try {
  if (!id) {
    for (const [name, [, what]] of Object.entries(EXTRAS)) console.log(`${name}: ${what}`);
  } else {
    const { what, target, taken } = plan(id);
    if (taken) console.log(`${target} exists already. Nothing to do.`);
    else if (!args.includes('--yes')) console.log(`${id} (${what})\n  from ${SOURCE}\n  to   ${target}\nNothing was installed. Add --yes to install it.`);
    else {
      const box = mkdtempSync(join(tmpdir(), 'litpi-extras-'));
      try {
        const cloned = spawnSync('git', ['clone', '--quiet', '--depth', '1', SOURCE, join(box, 'clone')], { encoding: 'utf8' });
        if (cloned.status !== 0) throw new Error(cloned.stderr || cloned.error?.message || 'git clone failed');
        console.log(`Installed: ${join(install(id, join(box, 'clone')), 'SKILL.md')}`);
      } finally {
        rmSync(box, { recursive: true, force: true });
      }
    }
  }
} catch (error) {
  console.error(`Not installed: ${error.message}`);
  process.exitCode = 1;
}

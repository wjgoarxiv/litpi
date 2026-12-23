// Both programs load this file through the `pi` key of package.json. Only oh-my-pi's API carries `zod`.
import { createCore } from '../lib/core.mjs';
import { exec } from '../lib/exec.mjs';
import { connectOmp } from '../lib/omp.mjs';
import { connectPi } from '../lib/pi.mjs';
import { createWorkflow } from '../lib/workflow.mjs';

export default function (pi: any) {
  (pi.zod ? connectOmp : connectPi)(pi, createCore(createWorkflow({ exec })));
}

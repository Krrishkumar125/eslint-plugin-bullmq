import rule from '../src/rules/require-graceful-shutdown.js';
import { ruleTester } from './helpers.js';

ruleTester.run('require-graceful-shutdown', rule, {
  valid: [
    // Inline SIGTERM handler calling worker.close()
    `import { Worker } from 'bullmq';
         const worker = new Worker('emails', fn, { connection });
         process.on('SIGTERM', async () => { await worker.close(); process.exit(0); });`,
    // process.once with SIGINT and named handler
    `import { Worker } from 'bullmq';
         const worker = new Worker('emails', fn, { connection });
         async function shutdown() { await worker.close(); process.exit(0); }
         process.once('SIGINT', shutdown);`,
    // Signal loop pattern (SIGTERM + SIGINT)
    `import { Worker } from 'bullmq';
         const worker = new Worker('emails', fn, { connection });
         for (const sig of ['SIGTERM', 'SIGINT']) {
           process.on(sig, () => { void worker.close(); });
         }`,
    // Shutdown helper pattern (like create-bullmq-app onShutdown)
    `import { Worker } from 'bullmq';
         const worker = new Worker('emails', fn, { connection });
         onShutdown([{ name: 'worker', close: () => worker.close() }]);`,
    // Factory returning the worker (escapes to caller)
    `import { Worker } from 'bullmq';
         export function createWorker() {
           const worker = new Worker('emails', fn, { connection });
           return worker;
         }`,
    // Exported worker (caller owns lifecycle)
    `import { Worker } from 'bullmq';
         export const worker = new Worker('emails', fn, { connection });`,
    // Passed into a registry / array
    `import { Worker } from 'bullmq';
         const workers = [];
         const worker = new Worker('emails', fn, { connection });
         workers.push(worker);`,
    // Test teardown helper
    `import { Worker } from 'bullmq';
         const worker = new Worker('emails', fn, { connection });
         afterAll(async () => { await worker.close(); });`,
    // Worker stored on an object property or assigned out (escapes)
    `import { Worker } from 'bullmq';
     const worker = new Worker('emails', fn, { connection });
     const holder = { worker };`,
    `import { Worker } from 'bullmq';
     let target;
     const worker = new Worker('emails', fn, { connection });
     target = worker;`,
    `import { Worker } from 'bullmq';
     const getWorker = () => { const worker = new Worker('emails', fn, { connection }); return () => worker; };`,
    // Worker assigned via AssignmentExpression and closed on SIGTERM
    `import { Worker } from 'bullmq';
     let worker;
     worker = new Worker('emails', fn, { connection });
     process.on('SIGTERM', () => worker.close());`,
    // Non-bullmq Worker (e.g. worker_threads)
    `import { Worker } from 'node:worker_threads';
         const worker = new Worker('./job.js');`,
  ],
  invalid: [
    {
      code: `import { Worker } from 'bullmq';
                 const worker = new Worker('emails', fn, { connection });
                 worker.on('error', console.error);`,
      errors: [{ messageId: 'missing' }],
    },
    {
      code: `import { Worker } from 'bullmq';
                 new Worker('emails', fn, { connection });`,
      errors: [{ messageId: 'missing' }],
    },
    {
      // SIGTERM listener exists, but never closes the worker
      code: `import { Worker } from 'bullmq';
                 const worker = new Worker('emails', fn, { connection });
                 process.on('SIGTERM', () => process.exit(0));`,
      errors: [{ messageId: 'missing' }],
    },
    {
      // Namespace import without shutdown
      code: `import * as bullmq from 'bullmq';
                 const worker = new bullmq.Worker('emails', fn, { connection });`,
      errors: [{ messageId: 'missing' }],
    },
  ],
});

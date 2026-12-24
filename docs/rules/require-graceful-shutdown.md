# require-graceful-shutdown

Require BullMQ `Worker` instances to be closed on `SIGTERM` or `SIGINT`.

💼 `recommended` (warn), `strict` (error)

## Why

If a worker process exits without calling `await worker.close()`, jobs that were in progress are left in `active` until their lock expires and BullMQ's stall check recovers them. Draining on `SIGTERM` / `SIGINT` stops fetching new jobs and lets active jobs finish cleanly before the process exits.

## What it reports

- `new Worker(...)` (imported from `bullmq`) in a file that never calls `worker.close()` (or `worker.disconnect()`) with a `SIGTERM` / `SIGINT` listener or a shutdown helper.

## Quiet cases

To keep false positives low, the rule stays quiet when the `Worker` instance escapes the file or function (for example, returned from a factory, exported, or passed to a caller that owns shutdown).

## Wrong

```js
import { Worker } from 'bullmq';

const worker = new Worker('emails', processor, { connection });
worker.on('error', console.error);
```

## Right

```js
import { Worker } from 'bullmq';

const worker = new Worker('emails', processor, { connection });
worker.on('error', console.error);

async function shutdown() {
  await worker.close();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
```

# no-remove-on-fail-true

Warn when `removeOnFail` discards failed jobs immediately.

💼 `recommended` (warn), `strict` (error) · 💡 has suggestions (`removeOnFail: { count: 1000 }`)

## Why

Setting `removeOnFail: true`, `removeOnFail: 0`, or `removeOnFail: { count: 0 }` deletes failed jobs from Redis as soon as they fail. That removes your dead-letter history, so there is nothing left to inspect, debug, or retry after an outage or bug.

## What it reports

- `removeOnFail: true`, `removeOnFail: 0`, or `removeOnFail: { count: 0 }` in `queue.add()`, `addBulk()` / `opts`, `defaultJobOptions`, or `new Worker()` / `new Queue()` options.

## Wrong

```js
await queue.add('charge', data, { removeOnFail: true });
new Queue('emails', { defaultJobOptions: { removeOnFail: { count: 0 } } });
```

## Right

Keep a bounded number or age of failed jobs so Redis memory stays capped without losing failure history:

```js
await queue.add('charge', data, { removeOnFail: { count: 1000 } });
new Queue('emails', { defaultJobOptions: { removeOnFail: { age: 7 * 24 * 3600, count: 5000 } } });
```

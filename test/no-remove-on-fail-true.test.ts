import rule from '../src/rules/no-remove-on-fail-true.js';
import { ruleTester } from './helpers.js';

const suggest = (output: string) => [{ messageId: 'keepLastThousand', output }];

ruleTester.run('no-remove-on-fail-true', rule, {
  valid: [
    "queue.add('send', data);",
    "queue.add('send', data, { removeOnFail: false });",
    "queue.add('send', data, { removeOnFail: 100 });",
    "queue.add('send', data, { removeOnFail: { count: 100 } });",
    "queue.add('send', data, { removeOnFail: { age: 86400 } });",
    "queue.add('send', data, { removeOnFail: { age: 86400, count: 500 } });",
    "queue.add('send', data, { removeOnFail: shouldRemove });",
    "queue.add('send', data, { removeOnFail: { count: limit } });",
    "new Queue('emails', { defaultJobOptions: { removeOnFail: { count: 1000 } } });",
    "new Worker('emails', processor, { removeOnFail: { count: 500 } });",
    'const unrelated = { removeOnFail: true };',
    "new Other('emails', { removeOnFail: true });",
    "new bullmq.Other('emails', { removeOnFail: true });",
  ],
  invalid: [
    {
      code: "queue.add('send', data, { removeOnFail: true });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest("queue.add('send', data, { removeOnFail: { count: 1000 } });"),
        },
      ],
    },
    {
      code: "queue.add('send', data, { removeOnFail: 0 });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest("queue.add('send', data, { removeOnFail: { count: 1000 } });"),
        },
      ],
    },
    {
      code: "queue.add('send', data, { removeOnFail: { count: 0 } });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest("queue.add('send', data, { removeOnFail: { count: 1000 } });"),
        },
      ],
    },
    {
      code: "new Queue('emails', { defaultJobOptions: { removeOnFail: true } });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest(
            "new Queue('emails', { defaultJobOptions: { removeOnFail: { count: 1000 } } });",
          ),
        },
      ],
    },
    {
      code: "new Queue('emails', { defaultJobOptions: { removeOnFail: { count: 0 } } });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest(
            "new Queue('emails', { defaultJobOptions: { removeOnFail: { count: 1000 } } });",
          ),
        },
      ],
    },
    {
      code: "new Worker('emails', processor, { removeOnFail: true });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest(
            "new Worker('emails', processor, { removeOnFail: { count: 1000 } });",
          ),
        },
      ],
    },
    {
      code: "new bullmq.Queue('emails', { removeOnFail: true });",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest("new bullmq.Queue('emails', { removeOnFail: { count: 1000 } });"),
        },
      ],
    },
    {
      code: "queue.addBulk([{ name: 'send', data, opts: { removeOnFail: true } }]);",
      errors: [
        {
          messageId: 'discards',
          suggestions: suggest(
            "queue.addBulk([{ name: 'send', data, opts: { removeOnFail: { count: 1000 } } }]);",
          ),
        },
      ],
    },
  ],
});

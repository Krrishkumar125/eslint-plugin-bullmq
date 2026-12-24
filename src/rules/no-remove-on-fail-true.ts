import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import { docsUrl, getProp, isJobOptions, propKey, type Node } from '../utils.js';

function discardsFailedJobs(prop: ESTree.Property | undefined): boolean {
  if (!prop) return false;
  const val = prop.value;
  if (val.type === 'Literal') {
    return val.value === true || val.value === 0;
  }
  if (val.type === 'ObjectExpression') {
    const count = getProp(val, 'count');
    return count?.value.type === 'Literal' && count.value.value === 0;
  }
  return false;
}

function isBullmqOptionsContext(obj: Node): boolean {
  if (isJobOptions(obj)) return true;
  const parent = obj.parent;
  if (!parent) return false;
  if (
    parent.type === 'Property' &&
    parent.value === obj &&
    propKey(parent) === 'defaultJobOptions'
  ) {
    return true;
  }
  if (parent.type === 'NewExpression') {
    const callee = parent.callee;
    const ctor =
      callee.type === 'Identifier'
        ? callee.name
        : callee.type === 'MemberExpression' &&
            !callee.computed &&
            callee.property.type === 'Identifier'
          ? callee.property.name
          : undefined;
    if (ctor === 'Worker' && parent.arguments[2] === obj) return true;
    if (ctor === 'Queue' && parent.arguments[1] === obj) return true;
  }
  return false;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    hasSuggestions: true,
    docs: {
      description:
        'Warn when removeOnFail discards failed jobs immediately, leaving no dead-letter history to inspect or retry',
      recommended: true,
      url: docsUrl('no-remove-on-fail-true'),
    },
    schema: [],
    messages: {
      discards:
        'removeOnFail discards failed jobs immediately, leaving no dead-letter list to inspect or retry. Keep a bounded history with removeOnFail: { count: 1000 } or { age: <seconds> }.',
      keepLastThousand: 'Keep the last 1000 failed jobs: removeOnFail: { count: 1000 }',
    },
  },
  create(context) {
    return {
      ObjectExpression(node) {
        const removeOnFail = getProp(node, 'removeOnFail');
        if (!removeOnFail || !discardsFailedJobs(removeOnFail)) return;
        if (!isBullmqOptionsContext(node as Node)) return;
        context.report({
          node: removeOnFail,
          messageId: 'discards',
          suggest: [
            {
              messageId: 'keepLastThousand',
              fix: (f) => f.replaceText(removeOnFail.value, '{ count: 1000 }'),
            },
          ],
        });
      },
    };
  },
};

export default rule;

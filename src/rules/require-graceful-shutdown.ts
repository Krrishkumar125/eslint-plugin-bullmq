import type { Rule } from 'eslint';
import type * as ESTree from 'estree';
import {
  collectImports,
  docsUrl,
  findVariable,
  resolveClass,
  type Imports,
  type Node,
} from '../utils.js';

const LISTEN = new Set(['on', 'once', 'addListener', 'prependListener']);
const SIGNALS = new Set(['SIGTERM', 'SIGINT']);
const SHUTDOWN_HELPER_RE = /(shutdown|graceful|cleanup|teardown|afterAll|afterEach)/i;

/** The identifier is handed to code we cannot see, which may manage its lifecycle. */
function escapes(id: Node): boolean {
  const p = id.parent;
  if (!p) return false;
  switch (p.type) {
    case 'CallExpression':
    case 'NewExpression':
      return p.arguments.includes(id as ESTree.Expression);
    case 'ReturnStatement':
    case 'ArrayExpression':
    case 'ExportSpecifier':
    case 'ExportDefaultDeclaration':
    case 'SpreadElement':
      return true;
    case 'Property':
      return p.value === id;
    case 'AssignmentExpression':
      return p.right === id;
    case 'ArrowFunctionExpression':
      return p.body === id;
    default:
      return false;
  }
}

function isCloseCall(id: Node): boolean {
  const m = id.parent;
  return (
    m?.type === 'MemberExpression' &&
    m.object === id &&
    !m.computed &&
    m.property.type === 'Identifier' &&
    (m.property.name === 'close' || m.property.name === 'disconnect') &&
    m.parent?.type === 'CallExpression'
  );
}

function isInsideShutdownHelper(node: Node): boolean {
  let cur: Node | undefined = node.parent;
  while (cur) {
    if (cur.type === 'CallExpression') {
      const callee = cur.callee;
      const name =
        callee.type === 'Identifier'
          ? callee.name
          : callee.type === 'MemberExpression' &&
              !callee.computed &&
              callee.property.type === 'Identifier'
            ? callee.property.name
            : undefined;
      if (name && SHUTDOWN_HELPER_RE.test(name)) return true;
    }
    cur = cur.parent;
  }
  return false;
}

function isProcessSignalListener(node: ESTree.CallExpression): boolean {
  const callee = node.callee;
  if (
    callee.type !== 'MemberExpression' ||
    callee.computed ||
    callee.object.type !== 'Identifier' ||
    callee.object.name !== 'process' ||
    callee.property.type !== 'Identifier' ||
    !LISTEN.has(callee.property.name)
  ) {
    return false;
  }
  const arg = node.arguments[0];
  if (arg?.type === 'Literal' && typeof arg.value === 'string' && SIGNALS.has(arg.value)) {
    return true;
  }
  return false;
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Require BullMQ Worker instances to be closed on SIGTERM or SIGINT so active jobs can drain before exit',
      recommended: true,
      url: docsUrl('require-graceful-shutdown'),
    },
    schema: [],
    messages: {
      missing:
        'This Worker is never closed on SIGTERM or SIGINT. Without await worker.close() on shutdown, active jobs are left stalled until lock expiration. Listen for SIGTERM/SIGINT and call worker.close().',
    },
  },
  create(context) {
    let imports: Imports;
    let hasSignalListener = false;
    let hasSignalLiteral = false;
    let hasProcessOn = false;
    const workers: Array<{ node: ESTree.NewExpression; id?: ESTree.Identifier }> = [];

    return {
      Program(program) {
        imports = collectImports(program, 'bullmq');
      },
      Literal(node) {
        if (typeof node.value === 'string' && SIGNALS.has(node.value)) {
          hasSignalLiteral = true;
        }
      },
      CallExpression(node) {
        if (isProcessSignalListener(node)) {
          hasSignalListener = true;
        }
        const callee = node.callee;
        if (
          callee.type === 'MemberExpression' &&
          !callee.computed &&
          callee.object.type === 'Identifier' &&
          callee.object.name === 'process' &&
          callee.property.type === 'Identifier' &&
          LISTEN.has(callee.property.name)
        ) {
          hasProcessOn = true;
        }
      },
      NewExpression(node) {
        if (resolveClass(node, imports) !== 'Worker') return;
        const n = node as Node;
        const parent = n.parent;
        if (parent?.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
          if (parent.parent?.parent?.type === 'ExportNamedDeclaration') return;
          workers.push({ node, id: parent.id });
        } else if (parent?.type === 'AssignmentExpression' && parent.left.type === 'Identifier') {
          workers.push({ node, id: parent.left });
        } else if (parent?.type === 'ExpressionStatement') {
          workers.push({ node });
        }
      },
      'Program:exit'() {
        const listensForShutdownSignal = hasSignalListener || (hasSignalLiteral && hasProcessOn);
        for (const { node, id } of workers) {
          if (!id) {
            context.report({ node, messageId: 'missing' });
            continue;
          }
          const variable = findVariable(context, id);
          if (!variable) continue;
          let escaped = false;
          let closed = false;
          let closedInHelper = false;
          for (const ref of variable.references) {
            const ident = ref.identifier as Node;
            if (escapes(ident)) {
              escaped = true;
              break;
            }
            if (isCloseCall(ident)) {
              closed = true;
              if (isInsideShutdownHelper(ident)) closedInHelper = true;
            }
          }
          if (escaped) continue;
          if (closed && (listensForShutdownSignal || closedInHelper)) continue;
          context.report({ node, messageId: 'missing' });
        }
      },
    };
  },
};

export default rule;

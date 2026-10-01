import type { CheerioAPI } from 'cheerio';

/**
 * Node types of the tree cheerio builds, derived from its public API so the
 * package does not depend on `domhandler` directly.
 */
export type DomDocument = ReturnType<CheerioAPI['root']>[number];
export type DomNode = DomDocument['children'][number];
export type DomElement = Extract<DomNode, { attribs: Record<string, string> }>;

export interface DomVisitor {
  /** Called on entering an element. Returning `false` skips its subtree (and its `exit`). */
  enter(element: DomElement): boolean;
  exit(element: DomElement): void;
  text(data: string): void;
}

/** Tag name without a namespace prefix, lower-cased (`x:row` → `row`). */
export function localName(element: DomElement): string {
  const name = element.name.toLowerCase();
  const colon = name.indexOf(':');
  return colon >= 0 ? name.slice(colon + 1) : name;
}

function childrenOf(node: DomNode | DomDocument): readonly DomNode[] {
  return 'children' in node ? node.children : [];
}

type Step =
  | { readonly node: DomNode; readonly exiting: false }
  | { readonly node: DomElement; readonly exiting: true };

/**
 * Depth-first walk that reproduces a SAX event stream (start tag, text, end
 * tag) over an already-parsed tree.
 *
 * Iterative rather than recursive: documents exported by office software can
 * nest thousands of levels deep, and a recursive walk would overflow the stack
 * on exactly the files nobody hand-checks.
 */
export function walkDom(root: DomNode | DomDocument, visitor: DomVisitor): void {
  const stack: Step[] = [];
  const pushChildren = (node: DomNode | DomDocument): void => {
    const children = childrenOf(node);
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (child !== undefined) {
        stack.push({ node: child, exiting: false });
      }
    }
  };
  pushChildren(root);

  let step = stack.pop();
  while (step !== undefined) {
    if (step.exiting) {
      visitor.exit(step.node);
    } else {
      const { node } = step;
      if (node.nodeType === 3) {
        visitor.text(node.data);
      } else if ('attribs' in node) {
        if (visitor.enter(node)) {
          stack.push({ node, exiting: true });
          pushChildren(node);
        }
      } else if (node.nodeType === 4 || node.nodeType === 9) {
        pushChildren(node);
      }
    }
    step = stack.pop();
  }
}

/** All text below `root`, concatenated in document order. */
export function textContent(
  root: DomNode | DomDocument,
  skip?: (element: DomElement) => boolean,
): string {
  const parts: string[] = [];
  walkDom(root, {
    enter: (element) => !(skip?.(element) ?? false),
    exit: () => undefined,
    text: (data) => {
      parts.push(data);
    },
  });
  return parts.join('');
}

/** Elements below `root` whose local name is `name`, in document order. */
export function elementsNamed(root: DomNode | DomDocument, name: string): DomElement[] {
  const found: DomElement[] = [];
  walkDom(root, {
    enter: (element) => {
      if (localName(element) === name) {
        found.push(element);
      }
      return true;
    },
    exit: () => undefined,
    text: () => undefined,
  });
  return found;
}

/** Attribute by local name, ignoring any namespace prefix (`r:id` matches `id`). */
export function attribute(element: DomElement, name: string): string | undefined {
  const direct = element.attribs[name];
  if (direct !== undefined) {
    return direct;
  }
  const suffix = `:${name}`;
  for (const [key, value] of Object.entries(element.attribs)) {
    if (key.endsWith(suffix)) {
      return value;
    }
  }
  return undefined;
}

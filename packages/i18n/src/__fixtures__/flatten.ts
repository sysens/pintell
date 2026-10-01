/** A catalogue node: a message, or a group of nodes. */
export interface MessageTree {
  readonly [key: string]: MessageTree | string;
}

/** Every leaf as `dotted.path → message`. */
export function flatten(tree: MessageTree, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix === '' ? key : `${prefix}.${key}`;
    if (typeof value === 'string') {
      leaves.set(path, value);
    } else {
      for (const [childPath, message] of flatten(value, path)) {
        leaves.set(childPath, message);
      }
    }
  }
  return leaves;
}

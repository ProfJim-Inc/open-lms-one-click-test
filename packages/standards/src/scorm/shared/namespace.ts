const XMLNS = 'xmlns';

/** The namespace declarations of one element, and those of its ancestors behind them. */
export interface Scope {
  declared: ReadonlyMap<string, string>;
  outer: Scope | undefined;
}

/** A chain and not a copied map, so a document cannot make every element copy every prefix. */
export function scopeOf(
  attributes: ReadonlyMap<string, string>,
  outer: Scope | undefined,
): Scope | undefined {
  const declared = new Map<string, string>();
  for (const [name, value] of attributes) {
    if (name === XMLNS || name.startsWith(`${XMLNS}:`)) {
      declared.set(name.slice(XMLNS.length + 1), value);
    }
  }
  return declared.size === 0 ? outer : { declared, outer };
}

export function prefixOf(name: string): string {
  return name.slice(0, Math.max(name.lastIndexOf(':'), 0));
}

/** The namespace a prefix is bound to, or undefined when nothing binds it. */
export function namespaceOf(prefix: string, scope: Scope | undefined): string | undefined {
  for (let at = scope; at !== undefined; at = at.outer) {
    const found = at.declared.get(prefix);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

/** Only a prefix gives an attribute a namespace: the default one is for elements alone. */
export function attributeNamespacesOf(
  attributes: ReadonlyMap<string, string>,
  scope: Scope | undefined,
): ReadonlyMap<string, string> {
  const namespaces = new Map<string, string>();
  for (const name of attributes.keys()) {
    const prefix = prefixOf(name);
    const namespace = prefix === '' ? undefined : namespaceOf(prefix, scope);
    if (namespace !== undefined) {
      namespaces.set(name, namespace);
    }
  }
  return namespaces;
}

/**
 * A function that works out its answer for an object once and then remembers it. For what is
 * read from parsed XML, which never changes: many items can refer to one large definition, and
 * each of them reads it again.
 */
export function remembered<K extends object, V>(make: (key: K) => V): (key: K) => V {
  const answers = new WeakMap<K, { value: V }>();
  return (key) => {
    const known = answers.get(key) ?? { value: make(key) };
    answers.set(key, known);
    return known.value;
  };
}

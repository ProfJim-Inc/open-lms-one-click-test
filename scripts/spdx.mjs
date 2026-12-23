// Evaluates an SPDX licence expression against an allow-list:
// AND needs every operand allowed, OR needs at least one, parentheses group, AND binds tighter.
export function spdxAllowed(expression, allowed) {
  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];

  function primary() {
    const t = next();
    if (t === undefined) throw new Error(`Unexpected end of licence expression: ${expression}`);
    if (t === '(') {
      const v = orExpr();
      if (next() !== ')') throw new Error(`Missing ")" in licence expression: ${expression}`);
      return v;
    }
    if (peek() === 'WITH') {
      next();
      next(); // an exception only widens what the licence allows
    }
    return allowed.has(t.replace(/\+$/, ''));
  }
  function andExpr() {
    let v = primary();
    while (peek() === 'AND') {
      next();
      v = primary() && v;
    }
    return v;
  }
  function orExpr() {
    let v = andExpr();
    while (peek() === 'OR') {
      next();
      v = andExpr() || v;
    }
    return v;
  }

  const result = orExpr();
  if (i !== tokens.length)
    throw new Error(`Unexpected "${peek()}" in licence expression: ${expression}`);
  return result;
}

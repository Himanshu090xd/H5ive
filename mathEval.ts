export function evaluateMathExpression(expr: string, xVal: number): number {
  const cleaned = expr.replace(/\s+/g, '').toLowerCase();
  let pos = 0;

  function peek(): string {
    return cleaned[pos] || '';
  }

  function consume(): string {
    return cleaned[pos++] || '';
  }

  function parseExpression(): number {
    let val = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      val = op === '+' ? val + right : val - right;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePower();
      val = op === '*' ? val * right : right === 0 ? NaN : val / right;
    }
    return val;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpression();
      if (peek() === ')') consume();
      return val;
    }
    const numMatch = cleaned.slice(pos).match(/^(\d+(\.\d+)?|\.\d+)/);
    if (numMatch) {
      pos += numMatch[0].length;
      return parseFloat(numMatch[0]);
    }
    const idMatch = cleaned.slice(pos).match(/^[a-z]+/);
    if (idMatch) {
      const name = idMatch[0];
      pos += name.length;
      if (name === 'x') return xVal;
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      if (peek() === '(') {
        consume();
        const arg = parseExpression();
        if (peek() === ')') consume();
        switch (name) {
          case 'sin': return Math.sin(arg);
          case 'cos': return Math.cos(arg);
          case 'tan': return Math.tan(arg);
          case 'sqrt': return Math.sqrt(arg);
          case 'abs': return Math.abs(arg);
          case 'log': return Math.log10(arg);
          case 'ln': return Math.log(arg);
          case 'exp': return Math.exp(arg);
          default: return NaN;
        }
      }
    }
    return NaN;
  }

  const result = parseExpression();
  return Number.isFinite(result) ? result : NaN;
}

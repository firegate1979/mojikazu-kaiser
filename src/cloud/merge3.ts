// Shared verbatim by モジカズ・カイザー / かけモン / いおくんのパンやさん.
// Rule-typed three-way merge of JSON save documents (S = last common shadow,
// L = this device, R = cloud). Only-one-side-changed always takes that side,
// so switching devices simply continues where the other one stopped. When
// both devices changed the same value offline, the per-path rule decides:
//   union  set union (unlocks never disappear)          max / min  best record
//   add    R + (L − S): counters and currencies (spent coins stay spent, two
//          devices' plays are both counted, never twice)  or  flags
//   bitor  calendar bitmaps   {by}  keyed list union      lww  newer activity wins
//   local  device-only (never uploaded, never overwritten)
// Without a shadow (first join of a device that already has local progress)
// counters use the lattice join (max) instead of adding, so a copy of the same
// history is never counted twice.
export type Rule = 'lww'|'add'|'max'|'min'|'or'|'union'|'bitor'|'local'|{by:string; limit?:number; sort?:boolean}|
  ((shadow:unknown, local:unknown, remote:unknown, preferLocal:boolean) => unknown);
export type Rules = ReadonlyArray<readonly [string, Rule]>;
type Json = unknown;
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
export function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const y = b as unknown[];
    return a.length === y.length && a.every((v, i) => deepEqual(v, y[i]));
  }
  const x = a as Obj, y = b as Obj;
  const kx = Object.keys(x).filter(k => x[k] !== undefined), ky = Object.keys(y).filter(k => y[k] !== undefined);
  return kx.length === ky.length && kx.every(k => Object.hasOwn(y, k) && deepEqual(x[k], y[k]));
}

function compile(rules: Rules) {
  return rules.map(([pattern, rule]) => [pattern.split('.'), rule] as const);
}
function ruleFor(compiled: ReturnType<typeof compile>, path: string[]): Rule|undefined {
  outer: for (const [pattern, rule] of compiled) {
    const rest = pattern[pattern.length - 1] === '**';
    const fixed = rest ? pattern.length - 1 : pattern.length;
    if (rest ? path.length < fixed : path.length !== fixed) continue;
    for (let i = 0; i < fixed; i++) if (pattern[i] !== '*' && pattern[i] !== path[i]) continue outer;
    return rule;
  }
  return undefined;
}

export type MergeOptions = {rules: Rules; preferLocal: boolean};
/** S === undefined means "no common shadow" (first join). */
export function merge3<T>(S: T|undefined, L: T, R: T, options: MergeOptions): T {
  const compiled = compile(options.rules);
  const join = S === undefined;
  const pick = (l: Json, r: Json) => options.preferLocal ? l : r;
  function num(v: unknown): v is number { return typeof v === 'number' && Number.isFinite(v); }

  function apply(rule: Rule, path: string[], s: Json, l: Json, r: Json): Json {
    if (typeof rule === 'function') return rule(s,l,r,options.preferLocal);
    if (rule === 'add') {
      if (!num(l) || !num(r)) return pick(l, r);
      if (join) return Math.max(l, r);
      const base = num(s) ? s : 0;
      const out = r + (l - base);
      return Math.max(0, Number.isInteger(l) && Number.isInteger(r) ? Math.round(out) : out);
    }
    if (rule === 'max' || rule === 'min') {
      const better = (a: number | string, b: number | string) => rule === 'max' ? a > b : a < b;
      if (num(l) && num(r)) return better(l, r) ? l : r;
      if (typeof l === 'string' && typeof r === 'string') return better(l, r) ? l : r;
      if (l === null || l === undefined) return r;
      if (r === null || r === undefined) return l;
      return pick(l, r);
    }
    if (rule === 'or') return typeof l === 'boolean' && typeof r === 'boolean' ? l || r : pick(l, r);
    if (rule === 'bitor') return num(l) && num(r) ? (l | r) >>> 0 : pick(l, r);
    if (rule === 'union') {
      if (!Array.isArray(l) || !Array.isArray(r)) return pick(l, r);
      const out = [...r];
      for (const item of l) if (!out.some(x => deepEqual(x, item))) out.push(item);
      return out;
    }
    if (typeof rule === 'object') {
      if (!Array.isArray(l) || !Array.isArray(r)) return pick(l, r);
      const keyOf = (x: unknown) => isObj(x) ? JSON.stringify(x[rule.by]) : JSON.stringify(x);
      const sMap = new Map((Array.isArray(s) ? s : []).map(x => [keyOf(x), x]));
      const out = new Map(r.map(x => [keyOf(x), x]));
      for (const item of l) {
        const k = keyOf(item);
        const other = out.get(k);
        out.set(k, other === undefined ? item : node([...path, '*'], sMap.get(k), item, other));
      }
      let list = [...out.values()];
      if (rule.sort) list.sort((a, b) => {
        const x = isObj(a) ? a[rule.by] : a, y = isObj(b) ? b[rule.by] : b;
        return (x as number) < (y as number) ? -1 : (x as number) > (y as number) ? 1 : 0;
      });
      if (rule.limit !== undefined) list = list.slice(-rule.limit);
      return list;
    }
    return pick(l, r); // lww
  }

  // Could an 'add' rule apply at or below this path? Then two devices making the
  // same change offline (both played one round: 1→2 and 1→2) must still add up.
  const addBelow = (path: string[]) => compiled.some(([p, rule]) => rule === 'add'
    && (p.length >= path.length || p[p.length - 1] === '**')
    && path.every((seg, i) => i >= p.length || p[i] === '*' || p[i] === '**' || p[i] === seg));

  function node(path: string[], s: Json, l: Json, r: Json): Json {
    const rule = ruleFor(compiled, path);
    if (rule === 'local') return l;
    if (deepEqual(l, r) && (join || s === undefined || deepEqual(l, s) || !addBelow(path))) return r;
    if (!join && s !== undefined) {
      if (deepEqual(l, s)) return r;
      if (deepEqual(r, s)) return l;
    }
    if (rule !== undefined) return apply(rule, path, s, l, r);
    if (isObj(l) && isObj(r)) {
      const so = isObj(s) ? s : undefined;
      const out: Obj = {};
      for (const k of new Set([...Object.keys(r), ...Object.keys(l)])) {
        const lv = l[k], rv = r[k], sv = so?.[k];
        if (lv === undefined && rv === undefined) continue;
        const child = [...path, k];
        if (ruleFor(compiled, child) === 'local') { if (lv !== undefined) out[k] = lv; continue; }
        if (lv === undefined) {
          // Deleted here and unchanged remotely → stays deleted; otherwise keep remote.
          if (!join && sv !== undefined && deepEqual(rv, sv)) continue;
          out[k] = rv;
        } else if (rv === undefined) {
          if (!join && sv !== undefined && deepEqual(lv, sv)) continue;
          out[k] = lv;
        } else out[k] = node(child, sv, lv, rv);
      }
      return out;
    }
    return pick(l, r);
  }
  return node([], S, L, R) as T;
}

/** True when every monotone metric of `next` is at least that of `base`. */
export function dominates(next: Record<string, number>, base: Record<string, number>) {
  return Object.entries(base).every(([k, n]) => (next[k] ?? 0) >= n);
}
/** Remove every path whose rule is 'local' (device-only fields never upload). */
export function stripLocal<T>(doc: T, rules: Rules): T {
  const compiled = compile(rules);
  const walk = (v: unknown, path: string[]): unknown => {
    if (!isObj(v)) return v;
    const out: Obj = {};
    for (const [k, x] of Object.entries(v)) {
      const child = [...path, k];
      if (ruleFor(compiled, child) === 'local' || x === undefined) continue;
      out[k] = walk(x, child);
    }
    return out;
  };
  return walk(doc, []) as T;
}

// Test-only in-memory stand-in for the family Worker v2 save protocol
// (revision CAS, applied opSeq receipts, E_REGRESS, reset epochs, 404 mode).
// Shared verbatim by the three apps; the real Worker has its own SQLite tests.
type Doc = Record<string, unknown>;
type Slot = {resetEpoch: number; revision: number; doc: Doc|null; manifest: Record<string, number>; applied: Record<string, number>; updatedAt: number|null};
export type Pushed = {slot: string; doc: Doc; cards: unknown[]; view: unknown; bytes: string};

export function fakeCloud(origin = 'https://family.test') {
  const slots = new Map<string, Slot>();
  const logins = new Map<string, {state: 'pending'|'approved'; deviceId?: string}>();
  const pushes: Pushed[] = [];
  let devices = 0;
  let mode: 'v2'|'missing'|'offline' = 'v2';
  let beforePush: ((slot: string) => void|Promise<void>)|undefined;
  const slot = (s: string) => {
    if (!slots.has(s)) slots.set(s, {resetEpoch: 0, revision: 0, doc: null, manifest: {}, applied: {}, updatedAt: null});
    return slots.get(s)!;
  };
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), {status, headers: {'Content-Type': 'application/json'}});
  async function handle(url: string, init: RequestInit): Promise<Response> {
    if (mode === 'offline') throw new TypeError('Failed to fetch');
    if (!url.startsWith(origin)) throw new TypeError('unexpected origin');
    if (mode === 'missing') return new Response(null, {status: 404});
    const path = url.slice(origin.length);
    const body = JSON.parse(String(init.body));
    const h = new Headers(init.headers);
    if (!/^[\w-]{86}$/.test(h.get('x-sync-signature') ?? '')) return new Response(null, {status: 401});
    if (path === '/sync/v2/login/start') {
      const requestId = ('R' + Math.random().toString(36).slice(2) + 'x'.repeat(24)).slice(0, 24).replace(/[^\w-]/g, 'x');
      logins.set(requestId, {state: 'pending'});
      return json({requestId, code: 'ABCD2345', expiresAt: Date.now() + 600000, loginUrl: origin + '/device-login/start?r=' + requestId});
    }
    if (path === '/sync/v2/login/status') {
      const l = logins.get(body.requestId);
      return l?.state === 'approved' ? json({state: 'approved', deviceId: l.deviceId}) : json({state: 'pending'});
    }
    if (path === '/sync/v2/upgrade') return json({deviceId: body.legacyDeviceId});
    if (path === '/sync/v2/device/status') return json({state: 'active', devices, serverNow: Date.now()});
    if (path === '/sync/v2/save/pull') {
      const s = slot(body.slot);
      const same = s.resetEpoch === body.have.resetEpoch && s.revision === body.have.revision;
      return json({resetEpoch: s.resetEpoch, revision: s.revision, schemaV: 1, updatedAt: s.updatedAt, serverNow: Date.now(),
        applied: s.applied[body.deviceId] ?? 0, doc: same ? null : s.doc && structuredClone(s.doc)});
    }
    if (path === '/sync/v2/save/push') {
      await beforePush?.(body.slot);
      const s = slot(body.slot);
      if (s.resetEpoch !== body.base.resetEpoch || s.revision !== body.base.revision) return json({code: 'E_CONFLICT'}, 409);
      if (body.resetEpoch < s.resetEpoch) return json({code: 'E_EPOCH'}, 409);
      if (body.resetEpoch === s.resetEpoch && Object.entries(s.manifest).some(([k, n]) => (body.manifest[k] ?? 0) < n))
        return json({code: 'E_REGRESS'}, 409);
      s.applied[body.deviceId] = Math.max(s.applied[body.deviceId] ?? 0, body.opSeq);
      Object.assign(s, {resetEpoch: body.resetEpoch, revision: s.revision + 1, doc: structuredClone(body.doc), manifest: body.manifest, updatedAt: Date.now()});
      pushes.push({slot: body.slot, doc: body.doc, cards: body.cards, view: body.view, bytes: String(init.body)});
      return json({accepted: true, resetEpoch: s.resetEpoch, revision: s.revision, serverNow: Date.now()});
    }
    return new Response(null, {status: 404});
  }
  return {
    origin, slots, pushes,
    fetch: (input: RequestInfo|URL, init?: RequestInit) => handle(String(input), init ?? {}),
    approveAll() { for (const [, l] of logins) if (l.state === 'pending') { devices++; l.state = 'approved'; l.deviceId = ('D' + devices + 'y'.repeat(24)).slice(0, 24); } },
    setMode(m: typeof mode) { mode = m; },
    onPush(fn: typeof beforePush) { beforePush = fn; },
    /** Simulate a lost ACK: the next push is stored but the response is dropped. */
    dropNextAck() {
      const original = handle;
      let armed = true;
      return async (input: RequestInfo|URL, init?: RequestInit) => {
        const r = await original(String(input), init ?? {});
        if (armed && String(input).endsWith('/save/push') && r.ok) { armed = false; throw new TypeError('network lost'); }
        return r;
      };
    },
  };
}

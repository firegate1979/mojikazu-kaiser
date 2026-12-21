// 21:00 JST daily report, "played days only". Scheduled trigger only.
// Zero unnotified play across all four children → no digest row, no token,
// no room check, no LINE WORKS request of any kind.
import { authorization, flex as neutralFlex, receiptState, rejectedStatus, request, settings, stopped, verifyRoom } from '../digest';
import { enabledSlot } from './cloud';
import { buildReport, flexMessage, readCard, type Card, type Pending, type SlotId } from './report';
import type { Env } from '../types';
import { REPORT_HOUR_JST, REPORT_HOUR_UTC, reportMinutes } from '../schedule';

const dayMs = 86400000;
const slotIds = new Set(['ao','riku','kake','io']);
type Row = {slot: string; day: string; events: number; notified_events: number; card: string; notified_card: string|null};
export { reportMinutes };

function days(day: string) {
  const t = Date.parse(day + 'T00:00:00Z');
  return [day, new Date(t - dayMs).toISOString().slice(0, 10), new Date(t - 2 * dayMs).toISOString().slice(0, 10)];
}
const pendingSql = "events > notified_events AND device_id='merged' AND day IN (?,?,?)";

export async function readPending(env: Env, day: string, includeNotifiedToday = false, forceDay?: string): Promise<Pending[]> {
  const rows = forceDay
    ? await env.DB.prepare(`SELECT slot,day,events,notified_events,card,notified_card FROM activity_days
        WHERE device_id='merged' AND day=? AND events > 0`).bind(forceDay).all<Row>()
    : await env.DB.prepare(`SELECT slot,day,events,notified_events,card,notified_card FROM activity_days
    WHERE device_id='merged' AND day IN (?,?,?) AND (events > notified_events ${includeNotifiedToday ? 'OR day=?' : ''})`)
    .bind(...days(day), ...(includeNotifiedToday ? [day] : [])).all<Row>();
  const out: Pending[] = [];
  for (const r of rows.results) {
    if (!slotIds.has(r.slot) || !enabledSlot(env, r.slot as SlotId)) continue;
    let card: Card|null = null, notifiedCard: Card|null = null;
    try {
      card = readCard(r.slot as SlotId, JSON.parse(r.card));
      notifiedCard = r.notified_card ? readCard(r.slot as SlotId, JSON.parse(r.notified_card)) : null;
    } catch { /* malformed stored card: skip */ }
    if (!card || card.day !== r.day) continue;
    const notified = forceDay || (includeNotifiedToday && r.day === day) ? 0 : r.notified_events;
    out.push({slot: r.slot as SlotId, day: r.day, events: r.events, notified, card, notifiedCard: notified ? notifiedCard : null,
      rawNotified: r.notified_events, rawNotifiedCard: r.notified_card});
  }
  return out.filter(p => p.events > p.notified);
}

/** WOFF "きょうのレポート": today's full sections plus unnotified earlier days. */
export async function reportPreview(env: Env, now = Date.now()) {
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  const pending = await readPending(env, day, true);
  // A manual send has its own lock key; it never occupies the 21:00 cron slot.
  const sent = await env.DB.prepare('SELECT state FROM daily_digest WHERE day=?').bind('manual:' + day).first<{state: string}>()
    ?? await env.DB.prepare('SELECT state FROM daily_digest WHERE day=?').bind(day).first<{state: string}>();
  return {day, state: sent?.state ?? (pending.length ? 'scheduled' : 'none'), report: buildReport(day, pending, s => enabledSlot(env, s))};
}

export async function runDailyReport(env: Env, scheduledTime = Date.now()): Promise<string> {
  if (env.DIGEST_ENABLED !== 'true') return 'disabled';
  const scheduled = new Date(scheduledTime);
  if (scheduled.getUTCHours() !== REPORT_HOUR_UTC || !reportMinutes.includes(scheduled.getUTCMinutes())) return 'outside-window';
  const day = scheduled.toISOString().slice(0, 10); // 12 UTC and 21 JST share the civil date.
  const target = Date.parse(day + 'T00:00:00+09:00') + REPORT_HOUR_JST * 3600 * 1000;
  const start = Date.now();
  return deliverReport(env, day, start, now => now >= target - 5000 && now < target + 30 * 60 * 1000, {kind: 'cron'});
}

/**
 * Authenticated parents: "send today's report now". Same room verification, CAS lock and
 * watermark as the cron. Only a blocked/deferred/expired-checking row may be re-run;
 * sent / posting / uncertain are never sent twice.
 */
export async function sendReportNow(env: Env, now = Date.now(), forceDay?: string): Promise<string> {
  if (env.DIGEST_ENABLED !== 'true') return 'disabled';
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  if (forceDay !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(forceDay) || forceDay >= day || !days(day).includes(forceDay))) return 'invalid-day';
  return deliverReport(env, day, now, t => t >= now - 5000 && t < now + 60_000, forceDay ? {kind: 'force', day: forceDay} : {kind: 'manual'});
}

type Mode = {kind: 'cron'} | {kind: 'manual'} | {kind: 'force'; day: string};

async function deliverReport(env: Env, day: string, start: number, inWindow: (now: number) => boolean, mode: Mode): Promise<string> {
  const manual = mode.kind !== 'cron';
  const forceDay = mode.kind === 'force' ? mode.day : undefined;
  // Cron owns `day`; manual sends use their own keys so they never kill tonight's 21:00 run.
  const lock = mode.kind === 'cron' ? day : mode.kind === 'manual' ? 'manual:' + day : 'manual:force:' + mode.day;
  if (!inWindow(start)) return 'outside-window';
  // Read-only first: without unnotified play nothing else happens at all.
  let pending: Pending[];
  try { pending = await readPending(env, day, false, forceDay); } catch { return 'deferred'; }
  if (!pending.length) return 'nothing';
  let config: ReturnType<typeof settings>;
  try { config = settings(env); } catch { return 'invalid-config'; }
  const { room, parents } = config;
  const owner = crypto.randomUUID();
  const lease = start + 90_000;
  const eligible = forceDay
    ? `EXISTS (SELECT 1 FROM activity_days WHERE device_id='merged' AND day=? AND events > 0)`
    : `EXISTS (SELECT 1 FROM activity_days WHERE ${pendingSql})`;
  const eligibleArgs: (string|number)[] = forceDay ? [forceDay] : days(day);
  try {
    const claim = await env.DB.prepare(`INSERT INTO daily_digest(day,state,owner,lease_until,updated_at)
      SELECT ?, 'checking', ?, ?, ? WHERE ${eligible}
      ON CONFLICT(day) DO UPDATE SET state='checking', owner=excluded.owner,
        lease_until=excluded.lease_until, updated_at=excluded.updated_at
      WHERE (daily_digest.state IN ('checking','deferred') AND daily_digest.lease_until <= excluded.updated_at)
        ${manual ? "OR daily_digest.state='blocked'" : ''}`)
      .bind(lock, owner, lease, start, ...eligibleArgs).run();
    if (!claim.success || claim.meta.changes !== 1) return 'skipped';
    if (forceDay) {
      // A morning manual attempt that was rejected left tonight's cron row 'uncertain'/'blocked' with nothing
      // from today itself in it: free the slot so 21:00 JST can still send today's new play.
      const stale = `state IN ('uncertain','blocked') AND NOT EXISTS (SELECT 1 FROM digest_items WHERE digest_day=? AND card_day=?)`;
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM digest_items WHERE digest_day=? AND card_day<? AND EXISTS (SELECT 1 FROM daily_digest WHERE day=? AND ${stale})`)
          .bind(day, day, day, day, day),
        env.DB.prepare(`DELETE FROM daily_digest WHERE day=? AND ${stale}`).bind(day, day, day),
      ]);
    }
  } catch { return 'deferred'; }

  let posting = false;
  const finish = async (state: string) => {
    try {
      const result = await env.DB.prepare(`UPDATE daily_digest SET state=?, updated_at=? WHERE day=? AND owner=? AND state=?`)
        .bind(state, Date.now(), lock, owner, posting ? 'posting' : 'checking').run();
      if (result.success && result.meta.changes === 1) return state;
    } catch { /* never log identifiers or provider data */ }
    return posting ? 'uncertain' : 'skipped';
  };
  // HTTP 4xx = LINE WORKS refused the request itself: nothing was delivered. Give the watermark back,
  // mark the lock 'blocked' and expose only the numeric status. Timeouts / 5xx / redirects stay 'uncertain'.
  const rollback = async (status?: number) => {
    try {
      const [res] = await env.DB.batch([
        env.DB.prepare(`UPDATE daily_digest SET state='blocked', updated_at=? WHERE day=? AND owner=? AND state='posting'`)
          .bind(Date.now(), lock, owner),
        ...pending.flatMap(p => [
          env.DB.prepare(`UPDATE activity_days SET notified_events=?, notified_card=? WHERE slot=? AND day=? AND device_id='merged'
            AND notified_events=? AND EXISTS(SELECT 1 FROM daily_digest WHERE day=? AND owner=? AND state='blocked')`)
            .bind(p.rawNotified ?? 0, p.rawNotifiedCard ?? null, p.slot, p.day, p.events, lock, owner),
          env.DB.prepare(`DELETE FROM digest_items WHERE digest_day=? AND slot=? AND card_day=? AND device_id='merged' AND events_upto=?
            AND EXISTS(SELECT 1 FROM daily_digest WHERE day=? AND owner=? AND state='blocked')`)
            .bind(lock, p.slot, p.day, p.events, lock, owner),
        ]),
      ]);
      if (res.success && res.meta.changes === 1) return status === undefined ? 'blocked' : 'blocked:' + status;
    } catch { /* never log identifiers or provider data */ }
    return 'uncertain';
  };

  try {
    const headers = { Authorization: await authorization(env) };
    const checkedAt = Date.now();
    await verifyRoom(env, room, parents, headers);
    // Build from the freshest cards; the same values become the watermark.
    pending = await readPending(env, day, false, forceDay);
    if (!pending.length) return finish('deferred');
    const report = buildReport(day, pending, s => enabledSlot(env, s));
    if (!report.sections.length) return finish('deferred');
    const body = env.DIGEST_DETAIL === 'neutral' ? neutralFlex(env.WOFF_ID) : flexMessage(report, env.WOFF_ID);
    const now = Date.now();
    if (!inWindow(now) || now < checkedAt || now - checkedAt > 10_000) return finish('deferred');
    const posted = `EXISTS(SELECT 1 FROM daily_digest WHERE day=? AND owner=? AND state='posting')`;
    const [cas] = await env.DB.batch([
      env.DB.prepare(`UPDATE daily_digest SET state='posting', updated_at=? WHERE day=? AND owner=? AND state='checking' AND lease_until>? AND ${eligible}`)
        .bind(now, lock, owner, now, ...eligibleArgs),
      ...pending.flatMap(p => [
        env.DB.prepare(`UPDATE activity_days SET notified_events=?, notified_card=? WHERE slot=? AND day=? AND device_id='merged'
          AND notified_events<? AND ${posted}`).bind(p.events, JSON.stringify(p.card), p.slot, p.day, p.events, lock, owner),
        env.DB.prepare(`INSERT OR IGNORE INTO digest_items(digest_day,slot,card_day,device_id,events_upto)
          SELECT ?,?,?,'merged',? WHERE ${posted}`).bind(lock, p.slot, p.day, p.events, lock, owner),
      ]),
    ]);
    if (!cas.success || cas.meta.changes !== 1) return 'skipped';
    posting = true;
    const sendAt = Date.now();
    if (!inWindow(sendAt) || sendAt >= lease || sendAt < now || sendAt - now > 2000) return rollback();
    const response = await request(room + '/messages', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body,
    });
    const rejected = rejectedStatus(response);
    if (rejected !== null) {
      try { await response.body?.cancel(); } catch { /* body is irrelevant */ }
      return rollback(rejected);
    }
    return finish(await receiptState(response));
  } catch (error) {
    if (posting) return finish('uncertain');
    return finish(error === stopped || error instanceof Response ? 'blocked' : 'deferred');
  }
}

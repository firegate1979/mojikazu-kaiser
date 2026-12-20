// 20:00 JST daily report, "played days only". Scheduled trigger only.
// Zero unnotified play across all four children → no digest row, no token,
// no room check, no LINE WORKS request of any kind.
import { authorization, flex as neutralFlex, receiptState, request, settings, stopped, verifyRoom } from '../digest';
import { enabledSlot } from './cloud';
import { buildReport, flexMessage, readCard, type Card, type Pending, type SlotId } from './report';
import type { Env } from '../types';

const dayMs = 86400000;
const slotIds = new Set(['ao','riku','kake','io']);
type Row = {slot: string; day: string; events: number; notified_events: number; card: string; notified_card: string|null};
export const reportMinutes = [0, 10, 20];

function days(day: string) {
  const t = Date.parse(day + 'T00:00:00Z');
  return [day, new Date(t - dayMs).toISOString().slice(0, 10), new Date(t - 2 * dayMs).toISOString().slice(0, 10)];
}
const pendingSql = "events > notified_events AND device_id='merged' AND day IN (?,?,?)";

export async function readPending(env: Env, day: string, includeNotifiedToday = false): Promise<Pending[]> {
  const rows = await env.DB.prepare(`SELECT slot,day,events,notified_events,card,notified_card FROM activity_days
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
    const notified = includeNotifiedToday && r.day === day ? 0 : r.notified_events;
    out.push({slot: r.slot as SlotId, day: r.day, events: r.events, notified, card, notifiedCard: notified ? notifiedCard : null});
  }
  return out.filter(p => p.events > p.notified);
}

/** WOFF "きょうのレポート": today's full sections plus unnotified earlier days. */
export async function reportPreview(env: Env, now = Date.now()) {
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  const pending = await readPending(env, day, true);
  const sent = await env.DB.prepare('SELECT state FROM daily_digest WHERE day=?').bind(day).first<{state: string}>();
  return {day, state: sent?.state ?? (pending.length ? 'scheduled' : 'none'), report: buildReport(day, pending, s => enabledSlot(env, s))};
}

export async function runDailyReport(env: Env, scheduledTime = Date.now()): Promise<string> {
  if (env.DIGEST_ENABLED !== 'true') return 'disabled';
  const scheduled = new Date(scheduledTime);
  if (scheduled.getUTCHours() !== 11 || !reportMinutes.includes(scheduled.getUTCMinutes())) return 'outside-window';
  const day = scheduled.toISOString().slice(0, 10); // 11 UTC and 20 JST share the civil date.
  const target = Date.parse(day + 'T00:00:00+09:00') + 20 * 3600 * 1000;
  const start = Date.now();
  return deliverReport(env, day, start, now => now >= target - 5000 && now < target + 30 * 60 * 1000, false);
}

/**
 * Authenticated parents: "send today's report now". Same room verification, CAS lock and
 * watermark as the cron. Only a blocked/deferred/expired-checking row may be re-run;
 * sent / posting / uncertain are never sent twice.
 */
export async function sendReportNow(env: Env, now = Date.now()): Promise<string> {
  if (env.DIGEST_ENABLED !== 'true') return 'disabled';
  const day = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  return deliverReport(env, day, now, t => t >= now - 5000 && t < now + 60_000, true);
}

async function deliverReport(env: Env, day: string, start: number, inWindow: (now: number) => boolean, manual: boolean): Promise<string> {
  if (!inWindow(start)) return 'outside-window';
  // Read-only first: without unnotified play nothing else happens at all.
  let pending: Pending[];
  try { pending = await readPending(env, day); } catch { return 'deferred'; }
  if (!pending.length) return 'nothing';
  let config: ReturnType<typeof settings>;
  try { config = settings(env); } catch { return 'invalid-config'; }
  const { room, parents } = config;
  const owner = crypto.randomUUID();
  const lease = start + 90_000;
  const eligible = `EXISTS (SELECT 1 FROM activity_days WHERE ${pendingSql})`;
  try {
    const claim = await env.DB.prepare(`INSERT INTO daily_digest(day,state,owner,lease_until,updated_at)
      SELECT ?, 'checking', ?, ?, ? WHERE ${eligible}
      ON CONFLICT(day) DO UPDATE SET state='checking', owner=excluded.owner,
        lease_until=excluded.lease_until, updated_at=excluded.updated_at
      WHERE (daily_digest.state IN ('checking','deferred') AND daily_digest.lease_until <= excluded.updated_at)
        ${manual ? "OR daily_digest.state='blocked'" : ''}`)
      .bind(day, owner, lease, start, ...days(day)).run();
    if (!claim.success || claim.meta.changes !== 1) return 'skipped';
  } catch { return 'deferred'; }

  let posting = false;
  const finish = async (state: string) => {
    try {
      const result = await env.DB.prepare(`UPDATE daily_digest SET state=?, updated_at=? WHERE day=? AND owner=? AND state=?`)
        .bind(state, Date.now(), day, owner, posting ? 'posting' : 'checking').run();
      if (result.success && result.meta.changes === 1) return state;
    } catch { /* never log identifiers or provider data */ }
    return posting ? 'uncertain' : 'skipped';
  };
  try {
    const headers = { Authorization: await authorization(env) };
    const checkedAt = Date.now();
    await verifyRoom(env, room, parents, headers);
    // Build from the freshest cards; the same values become the watermark.
    pending = await readPending(env, day);
    if (!pending.length) return finish('deferred');
    const report = buildReport(day, pending, s => enabledSlot(env, s));
    if (!report.sections.length) return finish('deferred');
    const body = env.DIGEST_DETAIL === 'neutral' ? neutralFlex(env.WOFF_ID) : flexMessage(report, env.WOFF_ID);
    const now = Date.now();
    if (!inWindow(now) || now < checkedAt || now - checkedAt > 10_000) return finish('deferred');
    const posted = `EXISTS(SELECT 1 FROM daily_digest WHERE day=? AND owner=? AND state='posting')`;
    const [cas] = await env.DB.batch([
      env.DB.prepare(`UPDATE daily_digest SET state='posting', updated_at=? WHERE day=? AND owner=? AND state='checking' AND lease_until>? AND ${eligible}`)
        .bind(now, day, owner, now, ...days(day)),
      ...pending.flatMap(p => [
        env.DB.prepare(`UPDATE activity_days SET notified_events=?, notified_card=? WHERE slot=? AND day=? AND device_id='merged'
          AND notified_events<? AND ${posted}`).bind(p.events, JSON.stringify(p.card), p.slot, p.day, p.events, day, owner),
        env.DB.prepare(`INSERT OR IGNORE INTO digest_items(digest_day,slot,card_day,device_id,events_upto)
          SELECT ?,?,?,'merged',? WHERE ${posted}`).bind(day, p.slot, p.day, p.events, day, owner),
      ]),
    ]);
    if (!cas.success || cas.meta.changes !== 1) return 'skipped';
    posting = true;
    const sendAt = Date.now();
    if (!inWindow(sendAt) || sendAt >= lease || sendAt < now || sendAt - now > 2000) return finish('blocked');
    const response = await request(room + '/messages', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body,
    });
    return finish(await receiptState(response));
  } catch (error) {
    if (posting) return finish('uncertain');
    return finish(error === stopped || error instanceof Response ? 'blocked' : 'deferred');
  }
}

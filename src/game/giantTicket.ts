/**
 * Kaiserman (giant hero) transformation energy & ticket ledger.
 *
 * All three counters are monotone non-decreasing integers so multi-device
 * cloud sync (`merge3` with `add` rules) never loses earned tickets or
 * resurrects spent ones. Existing saves without `giantEnergy` start with
 * zero counters and automatically get the single welcome trial ticket
 * (`GIANT_WELCOME_TICKETS = 1`) — never dozens of tickets for past plays.
 */
export const GIANT_CHARGE_GOAL = 10;
export const GIANT_WELCOME_TICKETS = 1;

export type GiantEnergy = {
  /** Lifetime questions cleared since ticket tracking began. */
  charge: number;
  /** Lifetime bonus charge (sugoroku completion top-up or parent grant). */
  bonus: number;
  /** Lifetime tickets consumed by winning a Kaiserman battle. */
  used: number;
};

export type GiantTicketState = {
  tickets: number;
  gauge: number;
  remaining: number;
  earned: number;
  used: number;
  goal: number;
};

const safeInt = (v: unknown): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : 0;

export function readGiantEnergy(value: unknown): GiantEnergy | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const raw = value as Partial<GiantEnergy>;
  const charge = safeInt(raw.charge);
  const bonus = safeInt(raw.bonus);
  const used = safeInt(raw.used);
  if (charge === 0 && bonus === 0 && used === 0) return undefined;
  return { charge, bonus, used };
}

export function giantEnergyOf(save: { giantEnergy?: GiantEnergy }): GiantEnergy {
  return readGiantEnergy(save.giantEnergy) ?? { charge: 0, bonus: 0, used: 0 };
}

export function giantTicketState(save: { giantEnergy?: GiantEnergy }): GiantTicketState {
  const { charge, bonus, used } = giantEnergyOf(save);
  const total = charge + bonus;
  const earned = GIANT_WELCOME_TICKETS + Math.floor(total / GIANT_CHARGE_GOAL);
  const tickets = Math.max(0, earned - used);
  const gauge = total % GIANT_CHARGE_GOAL;
  return {
    tickets,
    gauge,
    remaining: GIANT_CHARGE_GOAL - gauge,
    earned,
    used,
    goal: GIANT_CHARGE_GOAL,
  };
}

/** Add +1 energy charge when any question is cleared. */
export function chargeGiantQuestion<T extends { giantEnergy?: GiantEnergy }>(save: T): T {
  const e = giantEnergyOf(save);
  return { ...save, giantEnergy: { ...e, charge: e.charge + 1 } };
}

/**
 * Ensure completing a sugoroku run grants at least 1 full ticket's worth of
 * charge (`GIANT_CHARGE_GOAL`), topping up only the shortfall when the board
 * had fewer than 10 answered questions.
 */
export function chargeGiantSugorokuComplete<T extends { giantEnergy?: GiantEnergy }>(
  save: T,
  solvedInRun: number,
): T {
  const shortfall = Math.max(0, GIANT_CHARGE_GOAL - safeInt(solvedInRun));
  if (shortfall === 0) return save;
  const e = giantEnergyOf(save);
  return { ...save, giantEnergy: { ...e, bonus: e.bonus + shortfall } };
}

/** Consume 1 ticket when winning a Kaiserman battle (never on abort/back). */
export function spendGiantTicket<T extends { giantEnergy?: GiantEnergy }>(save: T): T {
  if (giantTicketState(save).tickets <= 0) return save;
  const e = giantEnergyOf(save);
  return { ...save, giantEnergy: { ...e, used: e.used + 1 } };
}

/** Grant 1 ticket from the parent settings screen without changing the gauge. */
export function grantGiantTicket<T extends { giantEnergy?: GiantEnergy }>(save: T): T {
  const e = giantEnergyOf(save);
  return { ...save, giantEnergy: { ...e, bonus: e.bonus + GIANT_CHARGE_GOAL } };
}

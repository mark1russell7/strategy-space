/**
 * Successive halving: a screen of many candidates on few inputs, and then of the best candidates on more inputs.
 *
 * Each rung measures the live candidates on its inputs, ranks them by their mean loss, and keeps the best part for the next rung.
 * The inputs of a rung start with the inputs of the rung before it, so a measured cell counts again and costs nothing.
 *
 * A screen can drop the best candidate, because a rung reads few inputs. `survivalBound` gives a lower bound of the chance that the best candidate
 * reaches the last rung, from its gap to the others. Read this bound before a run, and take more inputs when the chance is too low.
 *
 * The package knows no domain: the caller gives the loss of a candidate on an input as a function.
 */
import { normalCdf } from "@mark1russell7/rigor-generators";

/** The schedule of a halving. Rung `r` compares the live candidates on the first `rungs[r]` inputs. */
export interface HalvingSchedule {
  /** The count of the inputs of each rung. The counts increase. */
  readonly rungs: readonly number[];
  /** Each rung keeps one of `eta` candidates. */
  readonly eta: number;
  /** A rung keeps this count of candidates or more. The default is 1. */
  readonly keep?: number;
}

/** The result of one candidate on one input. The caller can add its own fields. */
export interface HalvingCell {
  /** The loss. A smaller loss is better. */
  readonly loss: number;
  /** The hash of the output. Two candidates with the same hash on each input of a rung are copies. No hash means no output. */
  readonly hash?: string | null;
}

/** The place of one candidate: the last rung that measured it, and its mean loss there. */
export interface HalvingStanding {
  readonly id: string;
  /** The index of the last rung that measured the candidate. */
  readonly rung: number;
  /** The count of the inputs of that rung. */
  readonly inputs: number;
  readonly mean: number;
  /** The id of a candidate with a better place and the same output on each input of that rung. */
  readonly sameAs?: string;
}

/** The work of one rung. */
export interface HalvingRound {
  readonly rung: number;
  readonly inputs: number;
  /** The count of the candidates that the rung compares. */
  readonly live: number;
  /** The count of the new cells that the rung measured. */
  readonly cells: number;
}

/** The record of a halving. */
export interface HalvingRun {
  /** The candidates that finished the last rung, from the best to the worst. */
  readonly live: readonly HalvingStanding[];
  /** The dropped candidates, in the order of the drops. */
  readonly drops: readonly HalvingStanding[];
  /** The cost of each rung. */
  readonly rounds: readonly HalvingRound[];
  /** The count of the measured cells: the sum over the rounds. */
  readonly cells: number;
}

/** The options of a halving. */
export interface HalvingOptions {
  /** The ids of the candidates. */
  readonly ids: readonly string[];
  /** The result of a candidate on the input with an index from 0. The halving uses it one time for each cell. */
  readonly cell: (id: string, input: number) => HalvingCell;
  readonly schedule: HalvingSchedule;
}

/**
 * This function gives the problems of a schedule: rungs that do not increase, an `eta` of 1 or less, and a `keep` below 1.
 *
 * @param schedule - The schedule
 * @param inputs - The count of the inputs that exist. Without it, the last rung has no limit.
 * @returns The problems, or an empty list for a good schedule
 */
export function halvingProblems({ rungs, eta, keep }: HalvingSchedule, inputs: number = Number.POSITIVE_INFINITY): string[] {
  const problems: string[] = [];
  if (rungs.length === 0 || rungs.some((n, i) => !Number.isSafeInteger(n) || n <= (rungs[i - 1] ?? 0))) problems.push(`The rungs are ${rungs.length === 0 ? "an empty list" : rungs.join(", ")}. They must be whole numbers above 0 that increase.`);
  else if (rungs[rungs.length - 1]! > inputs) problems.push(`The last rung has ${String(rungs[rungs.length - 1])} inputs, and only ${String(inputs)} exist.`);
  if (!(Number.isFinite(eta) && eta > 1)) problems.push(`The eta is ${String(eta)}. It must be a finite number more than 1.`);
  if (keep !== undefined && !(Number.isSafeInteger(keep) && keep >= 1)) problems.push(`The keep is ${String(keep)}. It must be a whole number of 1 or more.`);
  return problems;
}

/**
 * This function gives the count of the live candidates at the start of each rung.
 *
 * @param n - The count of the candidates
 * @param schedule - The schedule
 * @returns One count for each rung
 */
export function liveCounts(n: number, { rungs, eta, keep = 1 }: HalvingSchedule): number[] {
  let live = n;
  return rungs.map((_, r) => (live = r === 0 ? n : Math.min(live, Math.max(keep, Math.ceil(live / eta)))));
}

/**
 * This function ranks candidates that have cells on the same inputs.
 *
 * - The rank is the mean loss. A tie goes to the first id in the text order.
 * - A copy goes after each candidate with its own outputs. So a copy does not take a place of the next rung.
 *
 * @param rows - The candidates with their cells
 * @returns The ranks from the best to the worst
 */
export function rankCells(rows: readonly { readonly id: string; readonly cells: readonly HalvingCell[] }[]): { readonly id: string; readonly mean: number; readonly sameAs?: string }[] {
  const ranked = rows
    .map(({ id, cells }) => ({
      id,
      mean: cells.reduce((sum, c) => sum + c.loss, 0) / Math.max(1, cells.length),
      // A candidate with no output at all is not a copy of another one
      key: cells.some((c) => typeof c.hash === "string") ? JSON.stringify(cells.map((c) => c.hash ?? null)) : undefined,
    }))
    .sort((a, b) => a.mean - b.mean || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const first = new Map<string, string>();
  const own: { id: string; mean: number }[] = [];
  const copies: { id: string; mean: number; sameAs: string }[] = [];
  for (const { id, mean, key } of ranked) {
    const sameAs = key === undefined ? undefined : first.get(key);
    if (sameAs !== undefined) {
      copies.push({ id, mean, sameAs });
      continue;
    }
    if (key !== undefined) first.set(key, id);
    own.push({ id, mean });
  }
  return [...own, ...copies];
}

/**
 * This function halves a list of candidates. It measures each cell one time, and each later rung uses the cell again.
 *
 * @param options - The candidates, the loss of a cell and the schedule
 * @returns The ranked finalists, the drops and the cost of each rung
 * @throws RangeError when the schedule is bad, when an id is on two candidates, or when a loss is not a finite number
 */
export function halve({ ids, cell, schedule }: HalvingOptions): HalvingRun {
  const problems = halvingProblems(schedule);
  if (new Set(ids).size !== ids.length) problems.push("An id is on two candidates.");
  if (problems.length > 0) throw new RangeError(`The options of the halving are not good: ${problems.join(" ")}`);
  const counts = liveCounts(ids.length, schedule);
  const seen = new Map(ids.map((id): [string, HalvingCell[]] => [id, []]));
  let live: HalvingStanding[] = ids.map((id) => ({ id, rung: 0, inputs: 0, mean: 0 }));
  const drops: HalvingStanding[] = [];
  const rounds: HalvingRound[] = [];
  for (const [rung, inputs] of schedule.rungs.entries()) {
    drops.push(...live.slice(counts[rung]!));
    live = live.slice(0, counts[rung]!);
    let cells = 0;
    for (const { id } of live) {
      const row = seen.get(id)!;
      for (let input = row.length; input < inputs; input += 1, cells += 1) {
        const result = cell(id, input);
        if (!Number.isFinite(result.loss)) throw new RangeError(`The loss of ${id} on the input ${String(input)} is ${String(result.loss)}. It must be a finite number.`);
        row.push(result);
      }
    }
    rounds.push({ rung, inputs, live: live.length, cells });
    live = rankCells(live.map(({ id }) => ({ id, cells: seen.get(id)! }))).map((s) => ({ ...s, rung, inputs }));
  }
  return { live, drops, rounds, cells: rounds.reduce((sum, r) => sum + r.cells, 0) };
}

/**
 * This function gives a lower bound of the chance that the best candidate reaches the last rung.
 *
 * The gap is the smallest distance of the mean loss of the best candidate to the mean loss of another one.
 * Its unit is the standard deviation of the difference of the two losses on one input.
 * The bound holds for differences that are normal and independent from input to input. The candidates can depend on each other.
 *
 * 1. After a rung with `m` inputs, another candidate has the better mean with the chance `normalCdf(-gap * sqrt(m))` or less.
 * 2. The best candidate drops only when `k` others have a better mean, and `k` is the count that the next rung keeps.
 * 3. The Markov inequality limits that chance to the expected count of such candidates over `k`.
 * 4. The bound is 1 minus the sum of these limits over the drops. It is 0 when the sum is above 1.
 *
 * @param n - The count of the candidates
 * @param schedule - The schedule
 * @param gap - The smallest gap of the best candidate, in standard deviations of a paired difference
 * @returns The bound, from 0 to 1
 * @throws RangeError when the schedule is bad, or when `n` or `gap` is out of its range
 */
export function survivalBound(n: number, schedule: HalvingSchedule, gap: number): number {
  const problems = halvingProblems(schedule);
  if (!(Number.isSafeInteger(n) && n >= 1)) problems.push(`The count of the candidates is ${String(n)}. It must be a whole number of 1 or more.`);
  if (!(gap >= 0)) problems.push(`The gap is ${String(gap)}. It must be a number of 0 or more.`);
  if (problems.length > 0) throw new RangeError(`The survival bound has no value: ${problems.join(" ")}`);
  const counts = liveCounts(n, schedule);
  let lost = 0;
  for (let r = 0; r + 1 < counts.length; r += 1) {
    // A rung that keeps each live candidate drops nothing
    if (counts[r + 1]! < counts[r]!) lost += ((n - 1) * normalCdf(-gap * Math.sqrt(schedule.rungs[r]!))) / counts[r + 1]!;
  }
  return Math.max(0, 1 - lost);
}

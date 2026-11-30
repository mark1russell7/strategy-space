import { mulberry32 } from "@mark1russell7/rigor-generators";
import { bootstrap, mean } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { greedy, greedyProblems, type GreedyItem, type Selection } from "./greedy.ts";

/** The budgets of the test instances: the money now and the money of each month. */
type Budgets = Readonly<Record<"now" | "month", number>>;

/** A seeded instance: 8 items with a cost in two budgets, and a coverage value. The gains diminish. */
function instance(seed: number): { items: GreedyItem<Budgets>[]; budget: Budgets; value: (selection: Selection) => number[] } {
  const random = mulberry32(seed);
  const weights = Array.from({ length: 14 }, () => 1 + Math.floor(random() * 9));
  const sets = Array.from({ length: 8 }, () => weights.map((_, i) => i).filter(() => random() < 0.3));
  const items = sets.map((_, i) => {
    const now = Math.floor(random() * 6);
    const month = Math.floor(random() * 6);
    return { id: `i${String(i)}`, cost: { now: now === 0 && month === 0 ? 1 : now, month } };
  });
  const budget = { now: 4 + Math.floor(random() * 8), month: 3 + Math.floor(random() * 6) };
  const value = (selection: Selection): number[] => {
    const covered = new Set<number>();
    for (const [i, set] of sets.entries()) if ((selection[`i${String(i)}`] ?? 0) > 0) for (const e of set) covered.add(e);
    return [[...covered].reduce((total, e) => total + (weights[e] ?? 0), 0)];
  };
  return { items, budget, value };
}

/** The best value under each budget, by a search of each subset. */
function best(items: readonly GreedyItem<Budgets>[], budget: Budgets, value: (selection: Selection) => number[]): number {
  let top = 0;
  for (let mask = 0; mask < 1 << items.length; mask += 1) {
    const chosen = items.filter((_, i) => (mask >> i) & 1);
    const now = chosen.reduce((total, item) => total + item.cost.now, 0);
    const month = chosen.reduce((total, item) => total + item.cost.month, 0);
    if (now > budget.now || month > budget.month) continue;
    top = Math.max(top, value(Object.fromEntries(chosen.map((item) => [item.id, 1])))[0] ?? 0);
  }
  return top;
}

/** The ratio of the greedy value to the best value on the instances of the seeds 1 to `count`. */
function ratios(count: number): number[] {
  return Array.from({ length: count }, (_, i) => {
    const { items, budget, value } = instance(i + 1);
    const top = best(items, budget, value);
    const run = greedy({ items, budget, value });
    return top === 0 ? 1 : (run.after[0] ?? 0) / top;
  });
}

/**
 * The measure of the gap of the greedy choice with two budgets, on the instances of the seeds 1 to 200.
 * The instances are seeded, so the values do not change between runs. The noise is the spread over the instances:
 * the interval is a bootstrap of the mean ratio (2000 runs, seed 1, level 0.95).
 * The gate holds the worst ratio and the low end of the interval at or above their floors.
 */
const MEASURE = { instances: 200, mean: 0.978, low: 0.9707, high: 0.9843, worst: 0.7045, optimal: 147 };
/** The floors of the gate. Each floor is below the measure, with a margin for a change of the seeded instances. */
const FLOORS = { worst: 0.7, low: 0.97 };

describe("greedy with several budgets", () => {
  it("fits each unit in each budget, and gives the spent amount of each budget", () => {
    const value = (selection: Selection): number[] => [Object.values(selection).reduce((total, units) => total + units, 0)];
    const run = greedy({
      items: [
        { id: "a", cost: { now: 5, month: 0 } },
        { id: "b", cost: { now: 0, month: 2 }, max: 3 },
      ],
      budget: { now: 4, month: 5 },
      value,
    });
    // The item a does not fit the money now. Two units of b use 4 of the 5 of each month.
    expect(run.selection).toEqual({ b: 2 });
    expect(run.spent).toEqual({ now: 0, month: 4 });
    expect(run.stop).toBe("budget");
  });

  it("gives the gain for each unit of the largest share of a budget", () => {
    const worth: Record<string, number> = { cash: 6, loan: 5 };
    const value = (selection: Selection): number[] => [Object.entries(selection).reduce((total, [id, units]) => total + units * (worth[id] ?? 0), 0)];
    // The item cash uses 6 of 10 now (0.6). The item loan uses 1 of 10 now and 2 of 5 each month (0.4). So loan comes first.
    const run = greedy({ items: [{ id: "cash", cost: { now: 6, month: 0 } }, { id: "loan", cost: { now: 1, month: 2 } }], budget: { now: 10, month: 5 }, value, single: false });
    expect(run.picks.map((pick) => pick.id)).toEqual(["loan", "cash"]);
  });

  it("gives the choice of a number budget for a record with one budget", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const { items, value } = instance(seed);
      const one = items.map((item) => ({ id: item.id, cost: item.cost.now + 1 }));
      const number = greedy({ items: one, budget: 9, value });
      const record = greedy({ items: one.map((item) => ({ id: item.id, cost: { money: item.cost } })), budget: { money: 9 }, value });
      expect(record.selection, `seed ${String(seed)}`).toEqual(number.selection);
      expect(record.spent).toEqual({ money: number.spent });
    }
  });

  it("gives the same choice with and without lazy evaluation, and never spends more than a budget", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const { items, budget, value } = instance(seed);
      const lazy = greedy({ items, budget, value });
      const full = greedy({ items, budget, value, lazy: false });
      expect(lazy.selection, `seed ${String(seed)}`).toEqual(full.selection);
      expect(lazy.spent.now).toBeLessThanOrEqual(budget.now);
      expect(lazy.spent.month).toBeLessThanOrEqual(budget.month);
    }
  });

  it("refuses a cost that does not match the form of the budget", () => {
    const value = (): number[] => [0];
    expect(greedyProblems<Readonly<Record<string, number>>>({ items: [{ id: "a", cost: { rent: 1 } }], budget: { now: 1 }, value })).toEqual([
      "The cost of the item 0 names the budget rent, and the choice has no budget rent.",
    ]);
    expect(greedyProblems<Readonly<Record<string, number>>>({ items: [{ id: "a", cost: { now: 0 } }], budget: { now: 1 }, value })).toEqual(["The cost of the item 0 has no amount more than 0."]);
    expect(greedyProblems({ items: [{ id: "a", cost: 2 as never }], budget: { now: 1 } as never, value })).toEqual([
      "The cost of the item 0 is 2. With a record of budgets, it must be a record of amounts.",
    ]);
    expect(greedyProblems<Readonly<Record<string, number>>>({ items: [], budget: {}, value })).toEqual(["The budget is a record with no budget."]);
    expect(greedyProblems<Readonly<Record<string, number>>>({ items: [], budget: { now: -1 }, value })).toEqual(["The budget now is -1. It must be a finite number of 0 or more."]);
  });
});

describe("the gap of the greedy choice with two budgets to the best choice (the gate)", () => {
  const values = ratios(MEASURE.instances);
  const interval = bootstrap(values, mean, { runs: 2000, seed: 1, level: 0.95 });
  const measured = {
    instances: values.length,
    mean: Number(mean(values).toFixed(4)),
    low: Number(interval.low.toFixed(4)),
    high: Number(interval.high.toFixed(4)),
    worst: Number(Math.min(...values).toFixed(4)),
    optimal: values.filter((ratio) => ratio >= 1 - 1e-12).length,
  };

  it("gives the recorded measure: the mean ratio, its interval, the worst ratio and the count of best choices", () => {
    expect(measured).toEqual(MEASURE);
  });

  it("holds the worst ratio and the low end of the interval at or above their floors", () => {
    expect(measured.worst).toBeGreaterThanOrEqual(FLOORS.worst);
    expect(measured.low).toBeGreaterThanOrEqual(FLOORS.low);
  });
});

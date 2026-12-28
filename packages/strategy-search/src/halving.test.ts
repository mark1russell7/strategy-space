import { random } from "@mark1russell7/rigor-generators";
import { wilson } from "@mark1russell7/rigor-statistics";
import { describe, expect, it } from "vitest";
import { halve, halvingProblems, liveCounts, rankCells, survivalBound, type HalvingSchedule } from "./halving.ts";

const SCHEDULE: HalvingSchedule = { rungs: [4, 8, 16, 32, 64], eta: 2, keep: 3 };
const idsOf = (n: number): string[] => Array.from({ length: n }, (_, i) => `c${String(i).padStart(4, "0")}`);

describe("liveCounts", () => {
  it("halves the candidates, and keeps the smallest count", () => {
    expect(liveCounts(42, SCHEDULE)).toEqual([42, 21, 11, 6, 3]);
    expect(liveCounts(9, { rungs: [1, 2, 3, 4], eta: 3 })).toEqual([9, 3, 1, 1]);
    expect(liveCounts(2, SCHEDULE)).toEqual([2, 2, 2, 2, 2]);
  });
});

describe("halvingProblems", () => {
  it("gives no problem for a good schedule", () => {
    expect(halvingProblems(SCHEDULE, 64)).toEqual([]);
    expect(halvingProblems({ rungs: [1], eta: 1.5 })).toEqual([]);
  });

  it.each([
    [{ ...SCHEDULE, rungs: [] }, "an empty list"],
    [{ ...SCHEDULE, rungs: [4, 4] }, "4, 4"],
    [{ ...SCHEDULE, rungs: [0, 4] }, "0, 4"],
    [{ ...SCHEDULE, rungs: [1.5] }, "1.5"],
    [{ ...SCHEDULE, eta: 1 }, "The eta is 1."],
    [{ ...SCHEDULE, eta: Number.NaN }, "The eta is NaN."],
    [{ ...SCHEDULE, keep: 0 }, "The keep is 0."],
    [{ ...SCHEDULE, rungs: [4, 65] }, "only 64 exist"],
  ] as const)("names the problem of %j", (schedule, text) => {
    expect(halvingProblems(schedule, 64).join(" ")).toContain(text);
  });
});

describe("rankCells", () => {
  it("ranks by the mean loss, and a tie goes to the first id", () => {
    const rows = [
      { id: "b", cells: [{ loss: 1 }, { loss: 0 }] },
      { id: "a", cells: [{ loss: 0 }, { loss: 1 }] },
      { id: "c", cells: [{ loss: 0 }, { loss: 0 }] },
    ];
    expect(rankCells(rows)).toEqual([{ id: "c", mean: 0 }, { id: "a", mean: 0.5 }, { id: "b", mean: 0.5 }]);
  });

  it("puts a copy after each candidate with its own outputs, and names its first one", () => {
    const rows = [
      { id: "a", cells: [{ loss: 0, hash: "x" }] },
      { id: "b", cells: [{ loss: 0, hash: "x" }] },
      { id: "c", cells: [{ loss: 1, hash: "y" }] },
      { id: "d", cells: [{ loss: 1, hash: null }] },
      { id: "e", cells: [{ loss: 1, hash: null }] },
    ];
    expect(rankCells(rows).map((r) => [r.id, r.sameAs])).toEqual([["a", undefined], ["c", undefined], ["d", undefined], ["e", undefined], ["b", "a"]]);
  });
});

describe("halve", () => {
  it("measures each cell one time, and gives the cost of each rung", () => {
    const calls: string[] = [];
    const ids = idsOf(42);
    const run = halve({ ids, schedule: SCHEDULE, cell: (id, input) => (calls.push(`${id}/${String(input)}`), { loss: ids.indexOf(id) }) });
    expect(new Set(calls).size).toBe(calls.length);
    expect(run.cells).toBe(calls.length);
    expect(run.rounds).toEqual([
      { rung: 0, inputs: 4, live: 42, cells: 168 },
      { rung: 1, inputs: 8, live: 21, cells: 84 },
      { rung: 2, inputs: 16, live: 11, cells: 88 },
      { rung: 3, inputs: 32, live: 6, cells: 96 },
      { rung: 4, inputs: 64, live: 3, cells: 96 },
    ]);
    expect(run.live.map((s) => [s.id, s.rung, s.inputs, s.mean])).toEqual([["c0000", 4, 64, 0], ["c0001", 4, 64, 1], ["c0002", 4, 64, 2]]);
    expect(run.drops).toHaveLength(39);
    expect(run.drops[0]).toEqual({ id: "c0021", rung: 0, inputs: 4, mean: 21 });
  });

  it("gives a RangeError for a bad schedule, a repeated id and a loss that is not a number", () => {
    const cell = (): { loss: number } => ({ loss: 0 });
    expect(() => halve({ ids: ["a"], cell, schedule: { rungs: [2, 1], eta: 2 } })).toThrow(RangeError);
    expect(() => halve({ ids: ["a", "a"], cell, schedule: SCHEDULE })).toThrow("An id is on two candidates.");
    expect(() => halve({ ids: ["a"], cell: () => ({ loss: Number.NaN }), schedule: SCHEDULE })).toThrow("The loss of a on the input 0 is NaN.");
  });
});

describe("survivalBound", () => {
  it("increases with the gap, and has the known ends", () => {
    const bounds = [0, 0.5, 1, 1.5, 2].map((gap) => survivalBound(42, SCHEDULE, gap));
    expect(bounds).toEqual(bounds.toSorted((a, b) => a - b));
    expect(bounds[0]).toBe(0);
    // 1 - 41 * (Φ(-2) / 21 + Φ(-2√2) / 11 + Φ(-4) / 6 + Φ(-4√2) / 3)
    expect(bounds[2]).toBeCloseTo(0.9466, 3);
    expect(survivalBound(42, SCHEDULE, Number.POSITIVE_INFINITY)).toBe(1);
  });

  it("is 1 when no rung drops a candidate", () => {
    expect(survivalBound(3, SCHEDULE, 0)).toBe(1);
    expect(survivalBound(1, SCHEDULE, 0)).toBe(1);
    expect(survivalBound(1000, { rungs: [4], eta: 2 }, 0)).toBe(1);
  });

  it("refuses a bad count and a bad gap", () => {
    expect(() => survivalBound(0, SCHEDULE, 1)).toThrow(RangeError);
    expect(() => survivalBound(5, SCHEDULE, -1)).toThrow(RangeError);
    expect(() => survivalBound(5, SCHEDULE, Number.NaN)).toThrow(RangeError);
    expect(() => survivalBound(5, { rungs: [], eta: 2 }, 1)).toThrow(RangeError);
  });

  /** This function gives the count of the seeded screens in which the best candidate reaches the last rung. */
  function survivals(n: number, schedule: HalvingSchedule, gap: number, trials: number, seed: string): number {
    const ids = idsOf(n);
    let kept = 0;
    for (let t = 0; t < trials; t += 1) {
      const r = random(`${seed} ${String(t)}`);
      const best = ids[r.int(0, n - 1)]!;
      // Each cell has noise with a standard deviation of √½, so the difference of two cells has a standard deviation of 1
      const run = halve({ ids, schedule, cell: (id) => ({ loss: (id === best ? 0 : gap) + r.normal(0, Math.SQRT1_2) }) });
      if (run.live.some((s) => s.id === best)) kept += 1;
    }
    return kept;
  }

  it.each([
    [42, SCHEDULE, 1],
    [42, SCHEDULE, 0.9],
    [100, { rungs: [2, 6, 18], eta: 3 }, 1.5],
    [16, { rungs: [3, 6, 12, 24], eta: 2 }, 1.2],
  ] as const)("holds in seeded screens of %i candidates (%j, gap %d)", (n, schedule, gap) => {
    const bound = survivalBound(n, schedule, gap);
    const trials = 600;
    const kept = survivals(n, schedule, gap, trials, `survival ${String(n)}`);
    expect(bound).toBeGreaterThan(0.5);
    // The complete 95 % interval of the share is above the bound
    expect(wilson(kept, trials).low).toBeGreaterThanOrEqual(bound);
  });

  it("is a claim that a screen can break: with no gap, the best candidate drops in most screens", () => {
    expect(survivals(42, SCHEDULE, 0, 200, "no gap") / 200).toBeLessThan(0.3);
  });
});

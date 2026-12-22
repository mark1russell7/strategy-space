import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { canonicalConfig, checkConfig, configId, saltelliDesign, STRATEGY_SPACE_SCHEMA, type StageChoice, type StrategySpace } from "./index.ts";

// A made-up space with 3 stages: an option with a param, an optional stage and a constraint between the two last stages.
const free: StrategySpace = {
  schema: STRATEGY_SPACE_SCHEMA,
  engine: "pack",
  version: "0.0.1",
  stages: [
    { name: "order", options: [{ id: "area", params: [] }, { id: "height", params: [] }] },
    { name: "place", options: [{ id: "shelf", params: [{ name: "k", kind: "int", min: 1, max: 9, default: 3 }] }, { id: "skyline", params: [] }, { id: "free", params: [] }] },
    { name: "fit", optional: true, options: [{ id: "first", params: [] }, { id: "best", params: [] }] },
  ],
};
const bound: StrategySpace = { ...free, constraints: [{ if: { stage: "place", option: "free" }, then: { stage: "fit", option: "best" } }] };

const choice = (configs: ReturnType<typeof saltelliDesign>["configs"], id: string, stage: string): StageChoice | null => configs[id]!.stages[stage] ?? null;

describe("saltelliDesign", () => {
  it("takes one stage of each mix from B and each other stage from A, on many seeds", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1e6 }), fc.integer({ min: 2, max: 12 }), (seed, n) => {
        const { design, configs } = saltelliDesign(free, { n, seed });
        expect([design.n, design.seed, design.rows.length]).toEqual([n, seed, n]);
        expect(design.stages).toEqual(["order", "place", "fit"]);
        for (const row of design.rows) {
          expect(Object.keys(row.ab)).toEqual(design.stages);
          for (const from of design.stages) for (const stage of design.stages) expect(choice(configs, row.ab[from]!, stage)).toEqual(choice(configs, stage === from ? row.b : row.a, stage));
        }
        // Each id is the id of its config, and no config is there without a row.
        const used = new Set(design.rows.flatMap((row) => [row.a, row.b, ...Object.values(row.ab)]));
        expect(new Set(Object.keys(configs))).toEqual(used);
        expect(used.size).toBeLessThanOrEqual(n * (design.stages.length + 2));
        for (const [id, config] of Object.entries(configs)) {
          expect(configId(free, config)).toBe(id);
          expect(canonicalConfig(free, config)).toEqual(config);
        }
      }),
      { seed: 1222, numRuns: 100 },
    );
  });

  it("refuses a space whose constraint a mix breaks, and names the stage and the constraint", () => {
    expect(() => saltelliDesign(bound, { n: 32, seed: 5 })).toThrow(RangeError);
    expect(() => saltelliDesign(bound, { n: 32, seed: 5 })).toThrow(/not independent.*at the stage (place|fit).*place=free/);
    // With a fixed option that keeps the constraint, each mix is good.
    const { configs } = saltelliDesign(bound, { n: 32, seed: 5, fixed: { fit: "best" } });
    expect(Object.values(configs).flatMap((config) => checkConfig(bound, config))).toEqual([]);
  });

  it("gives the first and total index of a sum of two stages", () => {
    // The response is the sum of a value of `order` and a value of `place`. Thus the two indices of a stage are its share of the variance.
    const { design, configs } = saltelliDesign(free, { n: 4000, seed: 11 });
    const f = (id: string): number => (choice(configs, id, "order")!.option === "area" ? 0 : 2) + { shelf: 0, skyline: 1, free: 2 }[choice(configs, id, "place")!.option]!;
    const ys = design.rows.flatMap((row) => [f(row.a), f(row.b)]);
    const mean = ys.reduce((s, y) => s + y, 0) / ys.length;
    const variance = ys.reduce((s, y) => s + (y - mean) ** 2, 0) / ys.length;
    const total = (stage: string): number => design.rows.reduce((s, row) => s + (f(row.a) - f(row.ab[stage]!)) ** 2, 0) / (2 * design.n * variance);
    // The variance of `order` is 1, and the variance of `place` is 2/3.
    expect(total("order")).toBeCloseTo(0.6, 1);
    expect(total("place")).toBeCloseTo(0.4, 1);
    expect(total("fit")).toBe(0);
  });

  it("gives the same design for the same seed, and holds only data", () => {
    const one = saltelliDesign(free, { n: 8, seed: 3 });
    expect(saltelliDesign(free, { n: 8, seed: 3 })).toEqual(one);
    expect(JSON.parse(JSON.stringify(one))).toEqual(one);
    expect(saltelliDesign(free, { n: 8, seed: 4 })).not.toEqual(one);
  });

  it("passes the options of the sample on, and keeps a fixed stage in each mix", () => {
    const { configs } = saltelliDesign(free, { n: 8, seed: 3, draw: "walk", fixed: { order: "height" } });
    expect(new Set(Object.values(configs).map((c) => c.stages["order"]?.option))).toEqual(new Set(["height"]));
  });

  it("refuses a bad count of rows and a bad seed", () => {
    for (const n of [0, 1, 2.5, Number.NaN]) expect(() => saltelliDesign(free, { n, seed: 1 })).toThrow(RangeError);
    expect(() => saltelliDesign(free, { n: 4, seed: 0.5 })).toThrow(RangeError);
  });
});

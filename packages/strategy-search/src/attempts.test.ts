import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { attemptLeaves, attemptPath, attemptProblems, endAttempt, forkAttempt, startAttempt, type Attempt } from "./attempts.ts";

const last = (attempts: readonly Attempt[]): Attempt => attempts.at(-1)!;

/** A tree with one first attempt and two forks of it. The second fork is open. */
function forked(): Attempt[] {
  let tree = startAttempt([], { strategy: "greedy" });
  const root = last(tree).id;
  tree = endAttempt(tree, root, { state: "s1", values: { cost: 9 } });
  tree = forkAttempt(tree, root, { strategy: "evolve", seed: 7 });
  tree = endAttempt(tree, last(tree).id, { state: "s2", values: { cost: 5 } });
  return forkAttempt(tree, root, { strategy: "exact" });
}

describe("a fork", () => {
  it("starts from the last state of its parent and keeps the parent", () => {
    const tree = forked();
    const [root, evolve, exact] = tree as [Attempt, Attempt, Attempt];
    expect(root).toMatchObject({ parent: null, strategy: "greedy", seed: null, from: null, state: "s1", values: { cost: 9 } });
    expect(evolve).toMatchObject({ parent: root.id, strategy: "evolve", seed: 7, from: "s1", state: "s2", values: { cost: 5 } });
    expect(exact).toMatchObject({ parent: root.id, strategy: "exact", from: "s1", state: null, values: {} });
    expect(attemptProblems(tree)).toEqual([]);
  });

  it("does not change the list that it gets", () => {
    const before = endAttempt(startAttempt([], { strategy: "a" }), last(startAttempt([], { strategy: "a" })).id, { state: "s" });
    const copy = structuredClone(before);
    forkAttempt(before, last(before).id, { strategy: "b" });
    expect(before).toEqual(copy);
  });

  it("refuses an open parent, an unknown parent and the same fork", () => {
    const tree = forked();
    expect(() => forkAttempt(tree, last(tree).id, { strategy: "b" })).toThrow(/is open/);
    expect(() => forkAttempt(tree, "none", { strategy: "b" })).toThrow(/no attempt none/);
    expect(() => forkAttempt(tree, tree[0]!.id, { strategy: "evolve", seed: 7 })).toThrow(/different strategy or seed/);
    expect(forkAttempt(tree, tree[0]!.id, { strategy: "evolve", seed: 8 })).toHaveLength(4);
  });

  it("refuses an empty strategy and a seed that is not a whole number", () => {
    expect(() => startAttempt([], { strategy: "" })).toThrow(/no strategy/);
    expect(() => startAttempt([], { strategy: "a", seed: 0.5 })).toThrow(/whole number/);
  });
});

describe("the end of an attempt", () => {
  it("comes one time, with a state", () => {
    const tree = startAttempt([], { strategy: "a" }, "s0");
    const { id } = last(tree);
    expect(() => endAttempt(tree, id, { state: "" })).toThrow(/empty/);
    const ended = endAttempt(tree, id, { state: "s1" });
    expect(() => endAttempt(ended, id, { state: "s2" })).toThrow(/ended before/);
  });

  it("gives null for a value that is not a read, so the record stays JSON", () => {
    const tree = startAttempt([], { strategy: "a" });
    const ended = endAttempt(tree, last(tree).id, { state: "s1", values: { cost: Number.NaN, speed: 2 } });
    expect(last(ended).values).toEqual({ cost: null, speed: 2 });
    expect(JSON.parse(JSON.stringify(ended))).toEqual(ended);
  });
});

describe("the path and the leaves", () => {
  it("give the strategies from the start to an attempt, and the ends of the work", () => {
    const tree = forkAttempt(forked(), forked()[1]!.id, { strategy: "polish" });
    expect(attemptPath(tree, last(tree).id).map((one) => one.strategy)).toEqual(["greedy", "evolve", "polish"]);
    expect(attemptLeaves(tree).map((one) => one.strategy)).toEqual(["exact", "polish"]);
    expect(() => attemptPath(tree, "none")).toThrow(/no attempt none/);
  });

  it("refuses a cycle and does not run without end", () => {
    const [root, child] = forked() as [Attempt, Attempt, Attempt];
    expect(() => attemptPath([{ ...root, parent: child.id }, child], child.id)).toThrow(/cycle/);
  });
});

describe("the problems of a tree", () => {
  const [root, child, open] = forked() as [Attempt, Attempt, Attempt];
  const cases: [string, Attempt[], RegExp][] = [
    ["a changed strategy", [{ ...root, strategy: "other" }], /does not agree with its id/],
    ["a child before its parent", [child, root], /no attempt before it/],
    ["an attempt two times", [root, root], /two times/],
    ["a parent that is open", [{ ...root, state: null, values: {} }, child], /that attempt is open/],
    ["a parent with a changed state", [{ ...root, state: "x" }, child], /does not start from the state/],
    ["an open attempt with values", [root, { ...open, values: { cost: 1 } }], /is open and has values/],
    ["an empty state", [{ ...root, state: "" }], /empty state/],
    ["an empty strategy", [{ ...root, strategy: "" }], /no strategy/],
    ["a bad seed", [{ ...root, seed: Number.NaN }], /whole number or null/],
  ];
  it.each(cases)("name %s", (_name, tree, text) => {
    expect(attemptProblems(tree).join("\n")).toMatch(text);
  });

  it("are empty for 200 seeded trees, and each path starts at a first attempt and joins the states", () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const random = mulberry32(seed);
      const pick = (count: number): number => Math.floor(random() * count);
      let tree: Attempt[] = [];
      for (let step = 0; step < 12; step += 1) {
        const ended = tree.filter((one) => one.state !== null);
        const parent = ended[pick(ended.length + 1)];
        tree = parent === undefined ? startAttempt(tree, { strategy: "s", seed: step }) : forkAttempt(tree, parent.id, { strategy: "s", seed: step });
        if (pick(4) > 0) tree = endAttempt(tree, last(tree).id, { state: `state-${String(step)}` });
      }
      expect(attemptProblems(tree)).toEqual([]);
      for (const { id } of tree) {
        const path = attemptPath(tree, id);
        expect(path[0]!.parent).toBeNull();
        expect(last(path).id).toBe(id);
        for (let i = 1; i < path.length; i += 1) expect(path[i]!.from).toBe(path[i - 1]!.state);
      }
      const parents = tree.filter((one) => tree.some((other) => other.parent === one.id));
      expect(attemptLeaves(tree)).toHaveLength(tree.length - parents.length);
    }
  });
});

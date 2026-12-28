# @mark1russell7/strategy-search

A search over a strategy space of [`@mark1russell7/strategy-space`](../strategy-space). A sweep evaluates each config of a grid or of a seeded sample. A greedy choice adds units of items under a budget. A halving screens many candidates on few inputs. It gives one plain row for each evaluation, with the Pareto rank of the row. The package knows no domain: you give the evaluation as a function.

## Install

```sh
npm install @mark1russell7/strategy-search
```

## A sweep

```ts
import { frontOf, sweep } from "@mark1russell7/strategy-search";

const run = sweep(space, {
  objectives: [
    { name: "cost", goal: "min", unit: "USD" },
    { name: "speed", goal: "max" },
  ],
  evaluate: (config) => ({ breaks: [], values: { cost: costOf(config), speed: speedOf(config) } }),
  enumerate: { mode: "sample", n: 200, seed: "my study" },
  evaluator: "my-evaluator 1",
});

run.rows.filter((row) => row.front); // the rows of the Pareto front
frontOf(run); // the same rows, each with its config
```

- `enumerate` takes the options of `enumerateSpace`: a grid, or a sample with a seed. A seed can be a name. `seedOf` of `@mark1russell7/rigor-generators` gives its number.
- `evaluate` gives the hard constraints that a config breaks, and the value of each objective. It is a pure function.
- `evaluator` names the evaluation and its version. It is part of the id of the run.
- When `enumerateSpace` refuses the space or the enumeration, the search throws a `RangeError` with the text of the refusal. An example is a sample that the constraints of the space empty.

## A genetic search

```ts
import { evolve, frontOf } from "@mark1russell7/strategy-search";

const run = evolve(space, {
  objectives: [
    { name: "cost", goal: "min", unit: "USD" },
    { name: "speed", goal: "max" },
  ],
  evaluate: (config) => ({ breaks: [], values: { cost: costOf(config), speed: speedOf(config) } }),
  seed: "my study",
  evaluations: 500,
});

frontOf(run); // the rows of the Pareto front, each with its config
```

`evolve` is NSGA-II (Deb and others, 2002) with the constrained dominance of Deb (2000). Use it when a space is too large for a grid, and a sample finds few good configs.

1. The first population comes from a seeded sample of the space. Each sample of a run has the size of the population. A sample can give each choice of a stage, also of a stage with more choices than the population.
2. A tournament of two picks each parent. The better parent wins.
3. Two parents mix their stages. Each stage of a child comes from one parent, and the second child gets the other parent.
4. A child takes the choice of a sampled config at some stages. Thus a new choice keeps the ranges of the params.
5. A child that breaks a constraint of the space gives way to its parent. Thus each config of a run keeps the constraints.
6. The best configs of the parents and the children make the next population.

The order of the configs:

1. The configs that keep each hard constraint come first, by their Pareto rank. On one rank, a config with a larger crowding distance comes first.
2. Then come the configs that break hard constraints, the fewest breaks first.
3. The configs with a value that is not a read come last.

| Option | Default | Meaning |
| --- | --- | --- |
| `evaluations` | | The most evaluations of the run. A repeat of a config costs no evaluation. |
| `population` | 40 | The count of the configs of a generation |
| `mutation` | 1 over the count of the stages | The chance that a child takes a new choice at a stage |
| `crossover` | 0.9 | The chance that two parents mix their stages |
| `sample` | | The options of the samples, as in `enumerateSpace`. A space with many constraints needs `{ draw: "walk" }`. |

The run stops when it used each evaluation (`stop: "budget"`), or when 20 generations in a row gave no new config (`stop: "stall"`). A small space stops with `stall` after each config has its row.

The rows of a genetic search have the fields of the rows of a sweep, and the field `generation`. The first population is generation 0. The Pareto rank is over each feasible row of the run, not only over the last population. Thus a sweep and a genetic search with the same count of evaluations compare row for row.

## A budgeted greedy choice

`greedy` chooses units of items under a budget. Each step adds one unit of the item with the largest gain for each unit of cost. The value of a choice is a list of numbers, and the first number is the most important. Thus a gain on the first number always comes before a gain on the second number.

```ts
import { greedy } from "@mark1russell7/strategy-search";

const run = greedy({
  items: [
    { id: "lamp", cost: 20, max: 2 },
    { id: "radio", cost: 35 },
  ],
  budget: 60,
  // The value of a choice: the most important number first. The function is pure.
  value: (selection) => [Math.min(2, selection["lamp"] ?? 0), selection["radio"] ?? 0],
});
// run.picks gives the steps in order. run.selection gives the units, and run.after gives the value of the choice.
```

- `goal: "min"` makes a smaller value a gain, for example a shortfall.
- `start` gives the units of an earlier choice. Their cost is not in the budget. Use it for a second target after a first target.
- A step must fit the money left. The steps stop at the first of these: no unit fits (`budget`), each item has its `max` (`units`), or no unit has a gain (`no-gain`).
- A part of a gain at or below `tolerance * max(1, |value|)` is 0. The default tolerance is `1e-9`.
- At the end, `greedy` compares the choice with the best single unit. It gives the single unit when that unit has a better value (`method: "single"`). Set `single` to `false` to stop this.

The lazy evaluation keeps the last gain of each item as a bound. It evaluates an item again only when its bound is the largest. This is correct when the gain of an item does not increase as the choice grows. With such gains, the result holds at least `(1 - 1/e) / 2` of the best value (Khuller, Moss and Naor 1999). When two items give more together than apart, set `lazy` to `false`. Then each step evaluates each item again.

### Several budgets

A choice can have several budgets, for example the money at the start and the money of each month. Give the budget as a record of amounts. Give the cost of each item as a record with the same ids.

```ts
const plan = greedy({
  items: [
    { id: "cash", cost: { now: 600, month: 0 } },
    { id: "loan", cost: { now: 100, month: 40 } },
  ],
  budget: { now: 1000, month: 100 },
  value: (selection) => [(selection["cash"] ?? 0) * 6 + (selection["loan"] ?? 0) * 5],
  single: false,
});
// plan.spent is { now: 700, month: 40 }.
```

- A unit fits when each budget has the money for it.
- The scale of a cost is the largest share of a budget that it uses. The gain of an item is its gain for each unit of that scale.
- With one budget in a record, the choice is the same as with a number budget.
- With several budgets, the bound `(1 - 1/e) / 2` does not hold. The test `greedy-budgets.test.ts` compares the choice with the best choice on 200 seeded instances with two budgets. The mean ratio is 0.978, with the 95% interval 0.971 to 0.984. The worst ratio is 0.70. A gate holds these values.

## A screen by successive halving

`halve` screens many candidates. Each rung measures the live candidates on its inputs, and keeps the best part for the next rung. Thus most of the cells go to the good candidates.

```ts
import { halve, survivalBound } from "@mark1russell7/strategy-search";

const schedule = { rungs: [4, 8, 16, 32, 64], eta: 2, keep: 3 };
// The chance that the best of 42 candidates reaches the last rung, with a gap of 1 standard deviation: 0.946 or more.
survivalBound(42, schedule, 1);

const run = halve({
  ids,
  schedule,
  // The loss of a candidate on an input, and the hash of its output. The function is pure.
  cell: (id, input) => ({ loss: lossOf(id, input), hash: hashOf(id, input) }),
});
run.live; // the finalists, from the best to the worst
run.rounds; // the cost of each rung: its inputs, its live candidates and its new cells
```

- The inputs of a rung start with the inputs of the rung before it. A measured cell counts again, so `halve` calls `cell` one time for each cell.
- `rungs` gives the inputs of each rung. A rung keeps one of `eta` candidates, and `keep` candidates or more.
- The rank is the mean loss. A tie goes to the first id in the text order.
- A copy has the same `hash` as a better candidate on each input of the rung. It goes after each candidate with its own outputs, and `sameAs` names the better candidate.
- `halvingProblems` gives the problems of a schedule. `liveCounts` gives the count of the candidates at each rung before a run.

A rung with few inputs can drop the best candidate. `survivalBound` gives a lower bound of the chance that this does not occur. The gap is the smallest distance of the best candidate to another one, in standard deviations of the difference on one input. The bound holds for normal differences that are independent from input to input. Seeded screens in `halving.test.ts` hold it.

To drop a candidate only after a test shows that it is worse, use `race` of `@mark1russell7/strategy-space`.

## The tree of the attempts

Work on one problem can go through several strategies. An attempt starts from a state of work, uses one strategy and leaves a new state. A fork continues from that state with a different strategy or seed. The tree is a plain list, so a store can keep it.

```ts
import { attemptPath, endAttempt, forkAttempt, startAttempt } from "@mark1russell7/strategy-search";

let tree = startAttempt([], { strategy: "greedy" });
const first = tree[0].id;
// The state is the content hash of the work. The package does not read the work.
tree = endAttempt(tree, first, { state: "9f2c", values: { cost: 9 } });
tree = forkAttempt(tree, first, { strategy: "evolve", seed: 7 });
tree = forkAttempt(tree, first, { strategy: "exact" });
attemptPath(tree, tree[1].id).map((attempt) => attempt.strategy); // ["greedy", "evolve"]
```

- The id of an attempt is a hash of its parent, its strategy, its seed and its start state. The same fork two times gives a `RangeError`.
- A fork starts only from an attempt that ended. An attempt that ended does not change.
- `attemptLeaves` gives the attempts with no fork: the ends of the work at this time.
- `attemptProblems` checks a stored tree. It finds a changed record, an unknown parent and a fork that does not start from the state of its parent.

## The rows

Each evaluation gives one row. A row is plain data, so a store can keep it and a query can read it.

| Field | Value |
| --- | --- |
| `run` | The id of the run: a hash of the space, the enumeration, the objectives and the evaluator |
| `index` | The place of the config in the enumeration, from 0 |
| `config` | The id of the config, from `configId` |
| `seed` | The seed of the run, or `null` for a grid |
| `status` | `feasible`, `breaks` or `unread` |
| `breaks` | The hard constraints that the config breaks |
| `missing` | The objectives without a finite value |
| `values` | The value of each objective, or `null` |
| `rank` | The Pareto rank among the feasible rows, from 1, or `null` |
| `front` | `true` for the rank 1 |

A sample can give a config two times. The second time gets no evaluation and no row. The field `repeats` of the run counts them.

## The rules of dominance

1. A point dominates a point when it is as good on each objective, and better on one or more objectives.
2. Two points with equal values do not dominate each other. They get the same rank. The value `-0` equals `0`.
3. A value that is not a finite number (`NaN`, `Infinity` or `-Infinity`) is not a read. Its row has the status `unread` and no rank. It does not dominate, and no row dominates it.
4. The rank is 1 when no feasible row dominates the row. The rank is `k + 1` when only rows of rank `k` or less dominate it.

A row that breaks a hard constraint gets no rank. A break comes before a value that is not a read.

`dominates` and `paretoRanks` give the same rules for plain lists of numbers. `crowdingDistances` gives the crowding distance of each point of one rank.

## The cost

`paretoRanks` sorts the points in the lexical order of their values. A point can come only after a point that dominates it. Thus each point is compared only with the points of the current rank.

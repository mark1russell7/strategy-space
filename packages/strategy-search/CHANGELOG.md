# @mark1russell7/strategy-search

## 0.1.7

### Patch Changes

- 4be6556: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.

## 0.1.6

### Patch Changes

- c18ad84: The tree of the attempts at one problem is plain data. `startAttempt`, `endAttempt` and `forkAttempt` make it: a fork starts from the last state of an attempt and uses a different strategy or seed. `attemptProblems` checks a stored tree, `attemptPath` gives the strategies that led to a state, and `attemptLeaves` gives the ends of the work at this time.

## 0.1.5

### Patch Changes

- Updated dependencies [7a33081]
  - @mark1russell7/strategy-space@0.1.3

## 0.1.4

### Patch Changes

- 5c3faf5: `greedy` takes several budgets. The budget and the cost of each item can be records of amounts by the id of each budget. A unit fits when each budget has the money for it, and the gain of an item is its gain for each unit of the largest share of a budget that it uses. The new type `GreedyCost` names the two forms. A number budget gives the same result as before.

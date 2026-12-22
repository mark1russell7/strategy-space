# @mark1russell7/strategy-search

## 0.1.5

### Patch Changes

- Updated dependencies [7a33081]
  - @mark1russell7/strategy-space@0.1.3

## 0.1.4

### Patch Changes

- 5c3faf5: `greedy` takes several budgets. The budget and the cost of each item can be records of amounts by the id of each budget. A unit fits when each budget has the money for it, and the gain of an item is its gain for each unit of the largest share of a budget that it uses. The new type `GreedyCost` names the two forms. A number budget gives the same result as before.

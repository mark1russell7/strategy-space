---
"@mark1russell7/strategy-search": patch
---

`halve` screens many candidates by successive halving: each rung measures the live candidates on more inputs and keeps the best part. The record ranks the finalists and gives the cost of each rung. `survivalBound` gives a lower bound of the chance that the best candidate reaches the last rung. `halvingProblems`, `liveCounts` and `rankCells` are the parts of it.

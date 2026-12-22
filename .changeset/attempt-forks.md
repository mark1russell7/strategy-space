---
"@mark1russell7/strategy-search": patch
---

The tree of the attempts at one problem is plain data. `startAttempt`, `endAttempt` and `forkAttempt` make it: a fork starts from the last state of an attempt and uses a different strategy or seed. `attemptProblems` checks a stored tree, `attemptPath` gives the strategies that led to a state, and `attemptLeaves` gives the ends of the work at this time.

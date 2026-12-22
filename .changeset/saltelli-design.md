---
"@mark1russell7/strategy-space": patch
---

The new function `saltelliDesign` gives the configs of a Sobol sensitivity analysis over the stages of a space. The result has the rows of the design, and the configs by id. A space whose constraint a mix of two rows breaks gets a `RangeError`, because the indices need independent stages.

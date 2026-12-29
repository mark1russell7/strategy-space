# @mark1russell7/strategy-space

## 0.1.4

### Patch Changes

- Release the files that the current dependencies build. The shipped files differed from npm at the same version, and no code of the package changed (a dependency or tool update).

## 0.1.3

### Patch Changes

- 7a33081: The new function `saltelliDesign` gives the configs of a Sobol sensitivity analysis over the stages of a space. The result has the rows of the design, and the configs by id. A space whose constraint a mix of two rows breaks gets a `RangeError`, because the indices need independent stages.

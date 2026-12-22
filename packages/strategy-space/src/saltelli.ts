// The Saltelli design of a space: the configs that give the first and total Sobol index of each stage (`docs/STRATEGY-SPACE.md`).
import { canonicalConfig, checkConfig, configId, enumerateSpace, type SampleOptions, type StrategyConfig, type StrategySpace } from "./strategy-space.ts";

/** One row of a Saltelli design: the config ids of the matrices `A` and `B`, and of `AB_i` for each stage `i`. */
export interface SaltelliRow {
  readonly a: string;
  readonly b: string;
  /** The config of `A` with the choice of one stage from `B`, by the name of the stage. */
  readonly ab: Readonly<Record<string, string>>;
}

/** A Saltelli design over the stages of a space. The value holds ids only, so a user can store it and read the rows later. */
export interface SaltelliDesign {
  /** The count of the rows. */
  readonly n: number;
  readonly seed: number;
  /** The names of the stages, in the order of the space. Each stage is one factor, with its option and its params. */
  readonly stages: readonly string[];
  readonly rows: readonly SaltelliRow[];
}

/** The options of `saltelliDesign`: the options of a sample, where `n` is the count of the rows, a whole number of 2 or more. */
export type SaltelliOptions = Omit<SampleOptions, "mode">;

/** The result of `saltelliDesign`. */
export interface SaltelliConfigs {
  readonly design: SaltelliDesign;
  /** The configs of all matrices in their canonical form, by id. Each config is there one time. */
  readonly configs: Readonly<Record<string, StrategyConfig>>;
}

/**
 * This function gives a Saltelli design with `n` rows. The matrices `A` and `B` are the two halves of a sample of `2n` configs of the space.
 * `AB_i` is the row of `A` with the choice of stage `i` from the row of `B`. The result is deterministic for its seed.
 * A design has at most `n * (k + 2)` configs for `k` stages. It has fewer when two mixes are equal.
 *
 * The Sobol indices need independent stages. Thus the function throws a `RangeError` when a mix of two rows breaks a constraint of the space.
 * The sample option `fixed` can take a stage of a constraint out of the analysis.
 * The function also throws a `RangeError` for a bad `n`. A sample that `enumerateSpace` refuses throws its error.
 */
export function saltelliDesign(space: StrategySpace, options: SaltelliOptions): SaltelliConfigs {
  const { n, seed } = options;
  if (!(Number.isInteger(n) && n >= 2)) throw new RangeError(`The count of rows ${n} is not a whole number of 2 or more.`);
  const sample = enumerateSpace(space, { ...options, mode: "sample", n: 2 * n });
  const stages = space.stages.map((stage) => stage.name);
  const configs = new Map<string, StrategyConfig>();
  const add = (config: StrategyConfig): string => {
    const canonical = canonicalConfig(space, config);
    const id = configId(space, canonical);
    if (!configs.has(id)) configs.set(id, canonical);
    return id;
  };
  const rows = Array.from({ length: n }, (_, j): SaltelliRow => {
    const a = sample[j]!;
    const b = sample[n + j]!;
    const ab = stages.map((stage) => {
      const mix = { space: a.space, stages: { ...a.stages, [stage]: b.stages[stage] ?? null } };
      const broken = checkConfig(space, mix, options);
      if (broken.length > 0) throw new RangeError(`The stages of the space ${space.engine} are not independent. A mix of two rows at the stage ${stage} breaks a rule: ${broken.map((b) => b.detail).join("; ")}.`);
      return [stage, add(mix)];
    });
    return { ab: Object.fromEntries(ab) as Record<string, string>, a: add(a), b: add(b) };
  });
  return { design: { n, seed, stages, rows }, configs: Object.fromEntries(configs) };
}

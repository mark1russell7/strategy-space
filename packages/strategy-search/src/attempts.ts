/**
 * The tree of the attempts at one problem, as plain data. An attempt starts from a state of work and uses one strategy. When it
 * ends, it leaves a new state. A fork is a new attempt that starts from that state and uses a different strategy or seed.
 *
 * The rules:
 *
 * 1. The package does not read a state. The caller names it by its content hash. The hash is `null` for the start of the problem.
 * 2. The id of an attempt is the hash of its parent, its strategy, its seed and its start state. Thus an attempt that starts
 *    two times has one id, and a changed record does not agree with its id.
 * 3. A child comes after its parent in the list. Thus the list has no cycle, and a reader needs one pass.
 * 4. A fork starts only from an attempt that ended. An attempt that ended does not change.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";

/** One attempt: a strategy that continues from a state of work. */
export interface Attempt {
  /** The id of the attempt, from its parent, its strategy, its seed and its start state. */
  readonly id: string;
  /** The id of the attempt that this attempt continues, or `null` for the first attempt of a tree. */
  readonly parent: string | null;
  /** The id of the strategy, for example from `configId`. */
  readonly strategy: string;
  /** The seed of the strategy, or `null` for a strategy with no seed. */
  readonly seed: number | null;
  /** The content hash of the start state, or `null` for the start of the problem. */
  readonly from: string | null;
  /** The content hash of the state at the end, or `null` while the attempt is open. */
  readonly state: string | null;
  /** The value of each objective at the end. An open attempt has no value. A value that is not a finite number is `null`. */
  readonly values: Readonly<Record<string, number | null>>;
}

/** The choice of a new attempt: its strategy and its seed. */
export interface AttemptChoice {
  readonly strategy: string;
  /** The seed of the strategy. The default is `null`. */
  readonly seed?: number | null;
}

/** The result of an attempt: the content hash of its last state and the value of each objective. */
export interface AttemptResult {
  readonly state: string;
  readonly values?: Readonly<Record<string, number>>;
}

/** This function gives the id of an attempt (rule 2). */
function attemptId(attempt: Pick<Attempt, "parent" | "strategy" | "seed" | "from">): string {
  const { parent, strategy, seed, from } = attempt;
  return canonicalHash({ parent, strategy, seed, from }).slice(0, 16);
}

const isName = (value: unknown): boolean => typeof value === "string" && value.length > 0;

/**
 * This function gives the problems of a list of attempts, for example a list that a store gave back.
 *
 * @param attempts - The attempts, each parent before its children
 * @returns The problems, or an empty list for a good tree
 */
export function attemptProblems(attempts: readonly Attempt[]): string[] {
  const problems: string[] = [];
  const before = new Map<string, Attempt>();
  for (const attempt of attempts) {
    const name = `The attempt ${attempt.id}`;
    if (before.has(attempt.id)) problems.push(`${name} is in the list two times.`);
    if (!isName(attempt.strategy)) problems.push(`${name} has no strategy.`);
    if (attempt.seed !== null && !Number.isSafeInteger(attempt.seed)) problems.push(`${name} has the seed ${String(attempt.seed)}. It must be a whole number or null.`);
    else if (attempt.id !== attemptId(attempt)) problems.push(`${name} does not agree with its id. Its record changed.`);
    if (attempt.state !== null && !isName(attempt.state)) problems.push(`${name} has an empty state.`);
    if (attempt.state === null && Object.keys(attempt.values).length > 0) problems.push(`${name} is open and has values.`);
    if (attempt.parent !== null) {
      const parent = before.get(attempt.parent);
      if (parent === undefined) problems.push(`${name} has the parent ${attempt.parent}, and no attempt before it has that id.`);
      else if (parent.state === null) problems.push(`${name} continues the attempt ${parent.id}, and that attempt is open.`);
      else if (parent.state !== attempt.from) problems.push(`${name} does not start from the state of its parent ${parent.id}.`);
    }
    before.set(attempt.id, attempt);
  }
  return problems;
}

function added(attempts: readonly Attempt[], parent: string | null, from: string | null, choice: AttemptChoice): Attempt[] {
  const { strategy, seed = null } = choice;
  if (!isName(strategy)) throw new RangeError("The attempt has no strategy.");
  if (seed !== null && !Number.isSafeInteger(seed)) throw new RangeError(`The seed is ${String(seed)}. It must be a whole number or null.`);
  const id = attemptId({ parent, strategy, seed, from });
  if (attempts.some((attempt) => attempt.id === id)) throw new RangeError(`The attempt ${id} is in the tree. Use a different strategy or seed.`);
  return [...attempts, { id, parent, strategy, seed, from, state: null, values: {} }];
}

function attemptOf(attempts: readonly Attempt[], id: string): Attempt {
  const attempt = attempts.find((one) => one.id === id);
  if (attempt === undefined) throw new RangeError(`The tree has no attempt ${id}.`);
  return attempt;
}

/**
 * This function adds a first attempt, with no parent. The new attempt is the last of the list, and it is open.
 *
 * @param attempts - The attempts of the tree, or an empty list
 * @param choice - The strategy and the seed
 * @param from - The content hash of the start state. The default is `null`, the start of the problem.
 * @returns A new list with the attempt
 * @throws RangeError when the choice is bad, or when the tree has the same attempt
 */
export function startAttempt(attempts: readonly Attempt[], choice: AttemptChoice, from: string | null = null): Attempt[] {
  return added(attempts, null, from, choice);
}

/**
 * This function forks an attempt that ended: the new attempt starts from its last state. The new attempt is the last of the
 * list, and it is open. The attempt that it forks does not change, so it can have many forks.
 *
 * @param attempts - The attempts of the tree
 * @param parent - The id of the attempt to continue
 * @param choice - The strategy and the seed of the new attempt
 * @returns A new list with the fork
 * @throws RangeError when the parent is unknown or open, when the choice is bad, or when the tree has the same fork
 */
export function forkAttempt(attempts: readonly Attempt[], parent: string, choice: AttemptChoice): Attempt[] {
  const { state } = attemptOf(attempts, parent);
  if (state === null) throw new RangeError(`The attempt ${parent} is open. A fork starts from the state of an attempt that ended.`);
  return added(attempts, parent, state, choice);
}

/**
 * This function ends an open attempt with its last state and its values.
 *
 * @param attempts - The attempts of the tree
 * @param id - The id of the attempt
 * @param result - The content hash of the last state, and the value of each objective
 * @returns A new list with the attempt at the same place
 * @throws RangeError when the attempt is unknown, when it ended before, or when the state is empty
 */
export function endAttempt(attempts: readonly Attempt[], id: string, result: AttemptResult): Attempt[] {
  if (attemptOf(attempts, id).state !== null) throw new RangeError(`The attempt ${id} ended before. Fork it to continue.`);
  if (!isName(result.state)) throw new RangeError("The state of the result is empty.");
  const values = Object.fromEntries(Object.entries(result.values ?? {}).map(([name, value]) => [name, Number.isFinite(value) ? value : null]));
  return attempts.map((attempt) => (attempt.id === id ? { ...attempt, state: result.state, values } : attempt));
}

/**
 * This function gives the path of an attempt: the first attempt of its tree, then each fork, then the attempt. The strategies
 * of the path in this order tell how the work came to its state.
 *
 * @param attempts - The attempts of the tree
 * @param id - The id of the attempt
 * @returns The attempts of the path
 * @throws RangeError when an attempt of the path is not in the list, or when the path has a cycle
 */
export function attemptPath(attempts: readonly Attempt[], id: string): Attempt[] {
  const byId = new Map(attempts.map((attempt) => [attempt.id, attempt]));
  const path: Attempt[] = [];
  for (let next: string | null = id; next !== null; ) {
    const attempt = byId.get(next);
    if (attempt === undefined) throw new RangeError(`The tree has no attempt ${next}.`);
    if (path.length === byId.size) throw new RangeError(`The path of the attempt ${id} has a cycle.`);
    path.push(attempt);
    next = attempt.parent;
  }
  return path.reverse();
}

/** This function gives the attempts with no fork, in the order of the list. They are the ends of the work at this time. */
export function attemptLeaves(attempts: readonly Attempt[]): Attempt[] {
  const parents = new Set(attempts.map((attempt) => attempt.parent));
  return attempts.filter((attempt) => !parents.has(attempt.id));
}

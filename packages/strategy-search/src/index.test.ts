import { describe, expect, it } from "vitest";
import * as entry from "./index.ts";

describe("the entry", () => {
  it("exports the functions of the search", () => {
    expect(Object.keys(entry).sort()).toEqual(["EVOLVE_DEFAULTS", "GOALS", "STRATEGY_SEARCH_SCHEMA", "attemptLeaves", "attemptPath", "attemptProblems", "crowdingDistances", "dominates", "endAttempt", "evolve", "evolveProblems", "forkAttempt", "frontOf", "greedy", "greedyProblems", "halve", "halvingProblems", "isRead", "liveCounts", "objectiveProblems", "paretoRanks", "rankCells", "startAttempt", "survivalBound", "sweep"]);
  });
});

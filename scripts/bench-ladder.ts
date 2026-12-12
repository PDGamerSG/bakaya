/**
 * Writes the ladder benchmark (lib/benchmark.ts) to results/ladder-benchmark.{json,md}.
 *
 *   pnpm bench:ladder
 *
 * Deterministic. tests/benchmark.test.ts fails if the committed JSON no longer
 * matches what the code produces, so rerun this after changing the ladder or
 * the simulation.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { ladderBenchmark, renderBenchmark } from "../src/lib/benchmark";

const rs = ladderBenchmark();
mkdirSync("results", { recursive: true });
writeFileSync("results/ladder-benchmark.json", JSON.stringify(rs, null, 1) + "\n");
writeFileSync("results/ladder-benchmark.md", renderBenchmark(rs) + "\n");
console.log(renderBenchmark(rs));

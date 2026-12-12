type ScenarioInfo = { id: string; title: string; attack: string };
type Outcome = { blocked: boolean; evidence: string };
export type LabResult = ScenarioInfo & Outcome;
export type Scenario<C> = ScenarioInfo & {
  isolated?: boolean;
  run: (context: C) => Promise<Outcome>;
};

type Sandboxes<C> = {
  create: () => Promise<string>;
  load: (id: string) => Promise<C>;
  drop: (id: string) => Promise<void>;
};

/** Share one read-only snapshot per request. Writers own their copy until their check finishes. */
export async function runScenarios<C>(list: Scenario<C>[], db: Sandboxes<C>, report?: (result: LabResult) => void) {
  let sharedId: string | undefined;
  let shared: Promise<C> | undefined;
  async function loadShared() {
    sharedId = await db.create();
    return db.load(sharedId);
  }

  async function execute(scenario: Scenario<C>) {
    if (!scenario.isolated) return scenario.run(await (shared ??= loadShared()));
    const id = await db.create();
    try {
      return await scenario.run(await db.load(id));
    } finally {
      await db.drop(id);
    }
  }

  const results: LabResult[] = [];
  let next = 0;
  async function worker() {
    while (next < list.length) {
      const index = next++;
      const scenario = list[index];
      const { id, title, attack } = scenario;
      let outcome: Outcome;
      try {
        outcome = await execute(scenario);
      } catch (error) {
        outcome = { blocked: false, evidence: `Scenario error: ${error instanceof Error ? error.message : "Unknown error"}` };
      }
      results[index] = { id, title, attack, ...outcome };
      report?.(results[index]);
    }
  }

  try {
    // Wait for every reader before dropping the shared copy, even if reporting fails.
    const workers = await Promise.allSettled(Array.from({ length: Math.min(4, list.length) }, worker));
    for (const worker of workers) if (worker.status === "rejected") throw worker.reason;
    return results;
  } finally {
    if (sharedId) await db.drop(sharedId);
  }
}

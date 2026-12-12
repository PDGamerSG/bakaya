/**
 * Adaption pipeline for the intake dataset (Best Use of Adaption track).
 *
 *   ADAPTION_API_KEY=… pnpm adaption upload                 # upload train.adaption.jsonl → dataset_id
 *   ADAPTION_API_KEY=… pnpm adaption adapt <dataset_id> --estimate   # credit estimate only
 *   ADAPTION_API_KEY=… pnpm adaption adapt <dataset_id>     # optimise the dataset (dedupe, rephrase)
 *   ADAPTION_API_KEY=… pnpm adaption status <dataset_id>
 *   ADAPTION_API_KEY=… pnpm adaption models                 # base models AutoScientist can train
 *   ADAPTION_API_KEY=… pnpm adaption train <dataset_id> [model]   # AutoScientist fine-tune (≥1,000 rows)
 *   ADAPTION_API_KEY=… pnpm adaption run <run_id>           # training run status
 *
 * API: https://docs.adaptionlabs.ai/api (base https://api.prod.adaptionlabs.ai/api/v1, Bearer key).
 * Each step prints the raw JSON response; run ids are written to data/intake/adaption-runs.json.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";

const BASE = process.env.ADAPTION_BASE_URL || "https://api.prod.adaptionlabs.ai/api/v1";
const KEY = process.env.ADAPTION_API_KEY;
const FILE = "data/intake/train.adaption.jsonl";
const LOG = "data/intake/adaption-runs.json";

async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { Authorization: `Bearer ${KEY}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: unknown = text;
  try {
    data = JSON.parse(text);
  } catch {}
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status}: ${text.slice(0, 500)}`);
  return data as Record<string, unknown>;
}

function remember(entry: Record<string, unknown>) {
  const log = existsSync(LOG) ? JSON.parse(readFileSync(LOG, "utf8")) : [];
  log.push({ at: new Date().toISOString(), ...entry });
  writeFileSync(LOG, JSON.stringify(log, null, 2) + "\n");
}

async function main() {
  const [cmd, arg, extra] = process.argv.slice(2);
  if (!KEY) throw new Error("Set ADAPTION_API_KEY");
  switch (cmd) {
    case "upload": {
      const name = `bakaya-intake-${new Date().toISOString().slice(0, 10)}`;
      const init = await call("POST", "/datasets/upload/initiate", { name, file_format: "jsonl" });
      const uploadUrl = String(init.upload_url);
      const put = await fetch(uploadUrl, { method: "PUT", body: readFileSync(FILE) });
      if (!put.ok) throw new Error(`PUT upload_url → ${put.status}`);
      const done = await call("POST", "/datasets/upload/complete", {
        s3_key: init.s3_key ?? new URL(uploadUrl).pathname.replace(/^\//, ""),
        name,
        file_format: "jsonl",
        file_size_bytes: statSync(FILE).size,
      });
      console.log(done);
      remember({ step: "upload", ...done });
      break;
    }
    case "adapt": {
      const estimate = extra === "--estimate";
      const out = await call("POST", `/datasets/${arg}/adapt`, {
        column_mapping: { chat: "chat" },
        recipe_specification: { recipes: { deduplication: true, prompt_rephrase: true } },
        training_type: "instruction_dataset",
        job_specification: { idempotency_key: `bakaya-adapt-${arg}` },
        estimate,
      });
      console.log(out);
      remember({ step: estimate ? "adapt-estimate" : "adapt", dataset_id: arg, ...out });
      break;
    }
    case "status":
      console.log(await call("GET", `/datasets/${arg}/status`));
      break;
    case "models":
      console.log(JSON.stringify(await call("GET", "/autoscientist/models"), null, 2));
      break;
    case "train": {
      const out = await call("POST", "/autoscientist", {
        dataset_id: arg,
        ...(extra ? { model: extra } : {}),
        training_method: "instruction",
        data_format: "chat",
        max_iterations: 2,
        idempotency_key: `bakaya-train-${arg}`,
      });
      console.log(out);
      remember({ step: "train", dataset_id: arg, ...out });
      break;
    }
    case "run":
      console.log(await call("GET", `/autoscientist/${arg}`));
      break;
    default:
      console.log("commands: upload | adapt <dataset_id> [--estimate] | status <dataset_id> | models | train <dataset_id> [model] | run <run_id>");
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

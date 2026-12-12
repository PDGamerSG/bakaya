import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OPERATIONS, openApiDocument } from "@/lib/openapi";

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? routeFiles(p) : f === "route.ts" ? [p] : [];
  });
}

describe("OpenAPI document", () => {
  const root = join(__dirname, "..", "src", "app");
  const actual = routeFiles(join(root, "api")).flatMap((file) => {
    const path = file.slice(root.length).replace(/\/route\.ts$/, "").replace(/\[(\w+)\]/g, "{$1}");
    const src = readFileSync(file, "utf8");
    return [...src.matchAll(/export (?:const|async function) (GET|POST|PATCH|PUT|DELETE)\b/g)].map((m) => `${m[1].toLowerCase()} ${path}`);
  });
  const listed = OPERATIONS.map((o) => `${o.method} ${o.path}`);

  it("lists every route and method, and nothing else", () => {
    expect([...listed].sort()).toEqual([...actual].sort());
  });
  it("builds JSON schemas from the route validators", () => {
    const doc = openApiDocument("https://example.test");
    const inv = (doc.paths["/api/invoices"].post as { requestBody: { content: Record<string, { schema: { properties: Record<string, unknown>; required: string[] } }> } }).requestBody.content["application/json"].schema;
    expect(Object.keys(inv.properties)).toEqual(expect.arrayContaining(["items", "acceptance_date", "gst_rate"]));
    expect(inv.required).toContain("acceptance_date");
    expect(inv.required).not.toContain("gst_rate");
    expect(JSON.stringify(doc)).not.toMatch(/sk-|secret_/i);
  });
});

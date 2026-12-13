import { describe, expect, it } from "vitest";
import { ownerLangFromBusiness, ownerText, OWNER_LANGS } from "@/lib/owner-i18n";

describe("owner screens in three languages", () => {
  it("has every label in every language", async () => {
    const mod = await import("@/lib/owner-i18n");
    for (const { code } of OWNER_LANGS) {
      for (const key of ["ledger", "owed", "collectToday", "invoices", "paid"] as const) expect(mod.ownerText(code, key).length).toBeGreaterThan(0);
    }
    expect(ownerText("or", "ledger")).toBe("ଖାତା");
    expect(ownerText("hi", "collectToday")).toBe("आज वसूली करें");
  });
  it("maps business languages", () => {
    expect(ownerLangFromBusiness("od-IN")).toBe("or");
    expect(ownerLangFromBusiness("bn-IN")).toBe("en");
  });
});

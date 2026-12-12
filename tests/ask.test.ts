import { cashForecast } from "@/lib/insights";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { answerQuestion, routeQuestion } from "@/lib/ask-rules";
import { scriptLanguage, fallbackAnswer, matchBuyer, runTool, TOOL_INPUTS, type Snapshot } from "@/lib/ask-tools";

const inv = (o: Partial<Snapshot["invoices"][number]>) => ({ id: "i", number: "N", buyer_id: "b", buyer_name: "B", total: 100, balance: 100, amount_paid: 0, due_date: "2026-12-01", days_overdue: 0, status: "unpaid", interest_accrued: 0, promise_date: null, next_stage: null, next_date: null, open_action: null, ...o });

const snap: Snapshot = {
  today: "2026-12-12",
  business: { name: "Utkal Handloom Weavers" },
  kpis: { outstanding: 569100, overdue: 489300, overdue_count: 3, interest_accrued: 4210.5, recovered: 73500, actions_waiting: 2 },
  buyers: [
    { buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", outstanding: 327500, max_days_overdue: 45, invoices: 2, score: { grade: "C", score: 52, summary: "C: ..." } },
    { buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", outstanding: 161800, max_days_overdue: 5, invoices: 1, score: { grade: "B", score: 70, summary: "B: ..." } },
  ],
  cash_forecast: cashForecast([{ ...inv({ total: 100000, balance: 100000, due_date: "2026-12-20" }), buyer_score: 80 }], "2026-12-12"),
  invoices: [
    inv({ id: "1", number: "UHW/041", buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", total: 239500, balance: 239500, days_overdue: 45, open_action: "demand_letter" }),
    inv({ id: "2", number: "UHW/052", buyer_id: "buy_shreeram", buyer_name: "Shree Ram Textiles", total: 88000, balance: 88000, days_overdue: 25, next_stage: "odr_packet", next_date: "2026-12-16" }),
    inv({ id: "3", number: "UHW/058", buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", total: 161800, balance: 161800, days_overdue: 5 }),
    inv({ id: "4", number: "UHW/030", buyer_id: "buy_bharat", buyer_name: "Bharat Garments Pvt Ltd", total: 73500, balance: 0, status: "paid" }),
  ],
};

describe("Ask Bakaya tools", () => {
  it("summarises the business", () => {
    expect(runTool(snap, "business_summary", {})).toMatchObject({ outstanding: 569100, open_invoices: 3, overdue_invoices: 3, top_buyers: [{ buyer: "Shree Ram Textiles", grade: "C" }, { buyer: "Bharat Garments Pvt Ltd" }] });
  });
  it("lists overdue invoices for one buyer, worst first", () => {
    const out = runTool(snap, "list_invoices", { status: "overdue", buyer: "shree ram", limit: 5 }) as { count: number; invoices: { number: string }[] };
    expect(out.count).toBe(2);
    expect(out.invoices.map((i) => i.number)).toEqual(["UHW/041", "UHW/052"]);
    expect((runTool(snap, "list_invoices", { status: "paid", buyer: null, limit: 5 }) as { count: number }).count).toBe(1);
  });
  it("finds a buyer by part of the name and reports when it cannot", () => {
    expect(runTool(snap, "buyer_profile", { name: "Bharat" })).toMatchObject({ found: true, buyer: "Bharat Garments Pvt Ltd", owes: 161800, grade: "B" });
    expect(runTool(snap, "buyer_profile", { name: "Nobody Traders" })).toMatchObject({ found: false });
    expect(matchBuyer(snap.buyers, "Pvt Ltd")).toBeNull();
  });
  it("lists what waits for the owner and what is due this week", () => {
    expect(runTool(snap, "next_actions", {})).toEqual({
      waiting_for_owner: [{ invoice: "UHW/041", buyer: "Shree Ram Textiles", action: "demand_letter" }],
      due_this_week: [{ invoice: "UHW/052", buyer: "Shree Ram Textiles", step: "odr_packet", date: "2026-12-16" }],
    });
  });
  it("rejects bad tool input instead of guessing", () => {
    expect(runTool(snap, "list_invoices", { status: "everything", buyer: null, limit: 5 })).toMatchObject({ error: "invalid input" });
    expect(runTool(snap, "business_summary", { extra: 1 })).toMatchObject({ error: "invalid input" });
  });
  it("produces strict JSON schemas for every tool", () => {
    for (const s of Object.values(TOOL_INPUTS)) {
      const j = z.toJSONSchema(s, { io: "input" }) as { type: string; additionalProperties: boolean; properties?: object; required?: string[] };
      expect(j.type).toBe("object");
      expect(j.additionalProperties).toBe(false);
      expect((j.required ?? []).sort()).toEqual(Object.keys(j.properties ?? {}).sort());
    }
  });
  it("answers without a model in all four languages", () => {
    expect(fallbackAnswer(snap, "en-IN")).toContain("₹5,69,100");
    for (const l of ["hi-IN", "od-IN", "bn-IN"] as const) {
      const a = fallbackAnswer(snap, l);
      expect(a).toContain("₹5,69,100");
      expect(a).toContain("Shree Ram Textiles");
    }
  });
});

describe("question language", () => {
  it("detects Odia, Bengali and Devanagari script, and leaves Latin unspecified", () => {
    expect(scriptLanguage("କେତେ ଟଙ୍କା ବାକି?")).toBe("od-IN");
    expect(scriptLanguage("কত টাকা বাকি?")).toBe("bn-IN");
    expect(scriptLanguage("कितना बाकी है?")).toBe("hi-IN");
    expect(scriptLanguage("kitna paisa baaki hai")).toBeNull();
  });
});

describe("Ask without a provider", () => {
  it("answers the four dashboard examples with distinct facts, in the question's language", () => {
    const data = { ...snap, ageing: { buckets: [], beyond_45_days: 12345, dso_days: null, avg_days_to_pay: null, on_time_share: null } };
    const samples = [
      ["Who owes me the most?", "en-IN", "business_summary", "Shree Ram Textiles owes the most, ₹3,27,500"],
      ["କେତେ ଟଙ୍କା ବାକି ଅଛି?", "od-IN", "business_summary", "₹5,69,100"],
      ["इस हफ्ते क्या करना है?", "hi-IN", "next_actions", "मांग पत्र"],
      ["How much is more than 45 days late?", "en-IN", "receivables_ageing", "₹12,345"],
    ];
    const answers = samples.map(([question, language, name, fact]) => {
      const result = answerQuestion(data, question);
      expect(result).toMatchObject({ language, tool_calls: [{ name }], answer: expect.stringContaining(fact) });
      expect(scriptLanguage(result.answer) ?? "en-IN").toBe(language);
      return result.answer;
    });
    expect(new Set(answers).size).toBe(4);
  });

  it.each([
    ["Sabse zyada paisa kis par baki hai?", "top", "en-IN"],
    ["किस पर सबसे ज्यादा बकाया है?", "top", "hi-IN"],
    ["ସବୁଠୁ ଅଧିକ କିଏ ଦେବ?", "top", "od-IN"],
    ["কার কাছে সবচেয়ে বেশি বাকি?", "top", "bn-IN"],
    ["Kitna byaj hua?", "interest", "en-IN"],
    ["अब तक कितना ब्याज?", "interest", "hi-IN"],
    ["କେତେ ସୁଧ ହେଲା?", "interest", "od-IN"],
    ["কত সুদ হয়েছে?", "interest", "bn-IN"],
    ["କେଉଁ ବିଲ୍ ବିଳମ୍ବ ହୋଇଛି?", "overdue", "od-IN"],
    ["কত বিলের সময় পেরিয়ে গেছে?", "overdue", "bn-IN"],
    ["Aaj kya karna hai?", "actions", "en-IN"],
    ["আজ কী করব?", "actions", "bn-IN"],
    ["ଆଜି କଣ କରିବି?", "actions", "od-IN"],
    ["किसने वादा किया था?", "promises", "hi-IN"],
    ["ଟଙ୍କା ଦେବାର ପ୍ରତିଶ୍ରୁତି କିଏ ଦେଇଛି?", "promises", "od-IN"],
    ["কোন কোন বিবাদ আছে?", "disputes", "bn-IN"],
    ["कोई विवाद है?", "disputes", "hi-IN"],
    ["इस महीने कितना पैसा आएगा?", "forecast", "hi-IN"],
    ["এই সপ্তাহে কত টাকা আসবে?", "forecast", "bn-IN"],
    ["What can I expect this week?", "forecast", "en-IN"],
  ])("routes %s", (question, intent, lang) => {
    expect(routeQuestion(snap, question).intent).toBe(intent);
    const result = answerQuestion(snap, question);
    expect(result.language).toBe(lang);
    expect(scriptLanguage(result.answer) ?? "en-IN").toBe(lang);
    expect(result.tool_calls.length).toBeGreaterThan(0);
  });

  it("preserves paise and separates overdue from total outstanding", () => {
    expect(answerQuestion(snap, "Interest so far?").answer).toContain("₹4,210.50");
    expect(answerQuestion(snap, "What is overdue?").answer).toContain("₹4,89,300");
    expect(answerQuestion(snap, "Kitna paisa baaki hai?").answer).toContain("₹5,69,100");
  });

  it("uses every weighted row through the weekly cutoff and the forecast total for the month", () => {
    const by_date = [...Array(11).fill({ date: "2026-12-19", amount: 100, weighted: 50 }), ...snap.cash_forecast.by_date];
    const data = { ...snap, cash_forecast: { ...snap.cash_forecast, expected: 70550, by_date } };
    expect(answerQuestion(data, "Is hafte kitna aayega?").answer).toContain("₹550");
    expect(answerQuestion(data, "Cash this month?").answer).toContain("₹70,550");
  });

  it("matches a name in a sentence, includes paid history and never guesses on a shared name", () => {
    const b = answerQuestion(snap, "Bharat ka balance aur payment history?");
    expect(b.tool_calls).toEqual([{ name: "buyer_profile", input: { name: "Bharat Garments Pvt Ltd" } }]);
    expect(b.answer).toContain("₹1,61,800");
    expect(b.answer).toContain("1 of 2");
    const paid = inv({ buyer_id: "other", buyer_name: "Bharat Steel", status: "paid", balance: 0 });
    const data = { ...snap, invoices: [...snap.invoices, paid] };
    expect(answerQuestion(data, "Bharat Steel balance?").answer).toContain("₹0");
    expect(answerQuestion(data, "Bharat balance?").tool_calls).toEqual([]);
    expect(answerQuestion(data, "How much does Unknown Textiles owe?").answer).not.toContain("Shree Ram");
  });

  it("lists the earliest promises and disputes separately and respects today's date", () => {
    const invoices = [
      inv({ buyer_name: "Later", status: "promised", promise_date: "2026-12-18" }),
      inv({ buyer_name: "Now", status: "promised", promise_date: snap.today }),
      inv({ buyer_name: "Case", status: "disputed", balance: 120.25 }),
    ];
    const data = { ...snap, invoices };
    expect(answerQuestion(data, "Promises due?").answer).toMatch(/Now.*2026-12-12.*Later.*2026-12-18/);
    expect(answerQuestion(data, "Promises due today?").answer).not.toContain("Later");
    expect(answerQuestion(data, "Disputes?").answer).toMatch(/Case.*₹120.25/);
  });

  it("counts all due promises before limiting the spoken list", () => {
    const invoices = Array.from({ length: 24 }, (_, i) => inv({ buyer_name: `Buyer ${i}`, status: "promised", promise_date: snap.today }));
    const { answer } = answerQuestion({ ...snap, invoices }, "Promises due this week?");
    expect(answer).toContain("24");
    expect(answer).not.toContain("Buyer 3");
  });

  it("keeps paused reminders out of the action list and surfaces disputes once", () => {
    const followUp = { open_action: "voice_call", next_stage: "firm_reminder", next_date: snap.today };
    const invoices = [
      inv({ ...followUp, status: "promised", promise_date: snap.today }),
      inv({ ...followUp, status: "disputed", buyer_name: "Case" }),
      inv({ ...followUp, status: "stopped" }),
    ];
    const { answer } = answerQuestion({ ...snap, invoices }, "What should I do today?");
    expect(answer).toContain("Review dispute");
    expect(answer).not.toContain("Call");
    expect(answer).toContain("due now — 0");
  });

  it("reports unavailable data and an empty ledger honestly", () => {
    expect(answerQuestion(snap, "Over 45 days late?").answer).toContain("unavailable");
    expect(answerQuestion({ ...snap, buyers: [], invoices: [] }, "Who owes most?").answer).toContain("No buyer");
    expect(answerQuestion(snap, "What's the weather?").tool_calls).toEqual([]);
  });
});

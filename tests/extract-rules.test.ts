import { describe, expect, it } from "vitest";
import { extractByRules, reconcileWithRules, relativeDelivery, spokenNumbers } from "@/lib/extract-rules";

const buyers = [
  { id: "buy_puri", name: "Puri Saree Emporium" },
  { id: "buy_shreeram", name: "Shree Ram Textiles" },
];
const base = { today: "2026-12-12", buyers, defaultGst: 5, language: null };

describe("rules-based extraction (no model key)", () => {
  it("reads quantity, item, rate, GST, credit days and an existing buyer", () => {
    const x = extractByRules({
      ...base,
      transcript: "Sold 40 Bomkai silk sarees to Puri Saree Emporium at 6400 each, GST 5 percent, payment in 30 days",
    });
    expect(x.buyer_match_id).toBe("buy_puri");
    expect(x.buyer_name).toBe("Puri Saree Emporium");
    expect(x.items).toEqual([{ description: "Bomkai silk sarees", qty: 40, unit: "pcs", rate: 6400 }]);
    expect(x.gst_rate).toBe(5);
    expect(x.agreed_credit_days).toBe(30);
    expect(x.clarifying_question).toBeNull();
  });

  it("matches a buyer by a partial name and handles rupee signs, commas and units", () => {
    const x = extractByRules({ ...base, transcript: "80 metre khandua silk to shree ram @ ₹1,250 per metre, 18% GST" });
    expect(x.buyer_match_id).toBe("buy_shreeram");
    expect(x.items[0]).toMatchObject({ qty: 80, unit: "m", rate: 1250 });
    expect(x.gst_rate).toBe(18);
  });

  it("keeps a new buyer's name when nobody matches", () => {
    const x = extractByRules({ ...base, transcript: "Sold 12 steel brackets to Eastern Steel Structures at 900 each" });
    expect(x.buyer_match_id).toBeNull();
    expect(x.buyer_name).toBe("Eastern Steel Structures");
    expect(x.items[0]).toMatchObject({ description: "steel brackets", qty: 12, rate: 900 });
    expect(x.gst_rate).toBeNull();
  });

  it("reads lakh and thousand amounts and Indian-script digits", () => {
    const x = extractByRules({ ...base, transcript: "Puri Saree Emporium ko ୨୫ sarees 1.5 lakh total, 2 hazaar ka transport bhi nahi" });
    expect(x.buyer_match_id).toBe("buy_puri");
    expect(x.stated_total).toBe(150000);
  });

  it("asks a question instead of guessing when the rate is missing", () => {
    const x = extractByRules({ ...base, transcript: "Sent 20 dupattas to Shree Ram Textiles" });
    expect(x.items).toEqual([]);
    expect(x.clarifying_question).toMatch(/rate|price/i);
  });

  it("reads 'credit of 45 days' and a delivery of yesterday", () => {
    const x = extractByRules({ ...base, transcript: "Delivered yesterday 10 sarees at 2000 each to Puri Saree Emporium, credit of 45 days" });
    expect(x.delivery_date).toBe("2026-12-11");
    expect(x.agreed_credit_days).toBe(45);
  });

  it("reads Hindi, Odia and Bengali sentences and their own digits", () => {
    const hi = extractByRules({ ...base, transcript: "श्री राम टेक्सटाइल्स को 120 साड़ी 1850 रुपये प्रति साड़ी, जीएसटी 5%, 30 दिन" });
    expect(hi.buyer_name).toBe("श्री राम टेक्सटाइल्स");
    expect(hi.items).toEqual([{ description: "साड़ी", qty: 120, unit: "pcs", rate: 1850 }]);
    expect(hi.gst_rate).toBe(5);
    expect(hi.agreed_credit_days).toBe(30);
    expect(hi.buyer_language).toBe("hi-IN");

    const od = extractByRules({ ...base, transcript: "ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ, ୧୨୦ଟି ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ, ପ୍ରତି ଶାଢ଼ୀ ୧୮୫୦ ଟଙ୍କା, ୪୫ ଦିନ" });
    expect(od.buyer_name).toBe("ଶ୍ରୀରାମ ଟେକ୍ସଟାଇଲ୍ସ");
    expect(od.items).toEqual([{ description: "ସମ୍ବଲପୁରୀ ଶାଢ଼ୀ", qty: 120, unit: "pcs", rate: 1850 }]);
    expect(od.agreed_credit_days).toBe(45);
    expect(od.buyer_language).toBe("od-IN");

    const bn = extractByRules({ ...base, transcript: "ভারত গার্মেন্টস কে ২০০টি দোপাট্টা, প্রতিটি ৪২০ টাকা, জিএসটি ৫%" });
    expect(bn.buyer_name).toBe("ভারত গার্মেন্টস");
    expect(bn.items).toEqual([{ description: "দোপাট্টা", qty: 200, unit: "pcs", rate: 420 }]);
    expect(bn.gst_rate).toBe(5);
  });

  it("reads Hinglish 'ko ... rate pe' and skips GST and credit-day numbers", () => {
    const x = extractByRules({ ...base, transcript: "Shree Ram Textiles ko 120 saree 1850 rate pe, GST 5%, 30 din ka udhaar" });
    expect(x.buyer_match_id).toBe("buy_shreeram");
    expect(x.items).toEqual([{ description: "saree", qty: 120, unit: "pcs", rate: 1850 }]);
    expect(x.agreed_credit_days).toBe(30);
  });

  it("still asks when only one number is said", () => {
    const x = extractByRules({ ...base, transcript: "श्री राम टेक्सटाइल्स को 120 साड़ी" });
    expect(x.items).toEqual([]);
    expect(x.clarifying_question).toMatch(/quantity and the rate/);
  });

  it("reads two items in Odia, Bengali and Hindi, not just the first", () => {
    const od = extractByRules({ ...base, transcript: "କାଲି Bharat Garments କୁ 10 କିଲୋ ପିତ୍ତଳ ବାସନ, କିଲୋ ପିଛା 700 ଟଙ୍କା, 25 କିଲୋ ଏମଏସ ଆଙ୍ଗଲ, କିଲୋ ପିଛା 62 ଟଙ୍କା ପଠାଇଲି। GST 18 percent. 30 ଦିନ ଧାର।" });
    expect(od.buyer_name).toBe("Bharat Garments");
    expect(od.items.map((i) => [i.qty, i.unit, i.rate])).toEqual([[10, "kg", 700], [25, "kg", 62]]);
    expect(od.delivery_date).toBe("2026-12-11");
    expect(od.gst_rate).toBe(18);
    expect(od.agreed_credit_days).toBe(30);

    const bn = extractByRules({ ...base, transcript: "goto shoptahe Sai Krupa Enterprises ke 25 piece printed cartons, piece proti 18 taka, 2 piece fabricated gate, piece proti 22,000 taka pathiyechi. 15 diner dhaar. Total 44,450." });
    expect(bn.buyer_name).toBe("Sai Krupa Enterprises");
    expect(bn.items.map((i) => [i.qty, i.rate])).toEqual([[25, 18], [2, 22000]]);
    expect(bn.delivery_date).toBe("2026-12-05");
    expect(bn.agreed_credit_days).toBe(15);
    expect(bn.stated_total).toBe(44450);

    const hi = extractByRules({ ...base, transcript: "आज Maa Tarini Traders को 10 किलो पीतल के बर्तन, 650 रुपये किलो के भाव से, 120 पीस संबलपुरी कॉटन साड़ी, 2,200 रुपये पीस के भाव से भेजा। 12 प्रतिशत GST अलग से।" });
    expect(hi.buyer_name).toBe("Maa Tarini Traders");
    expect(hi.items.map((i) => [i.qty, i.unit, i.rate])).toEqual([[10, "kg", 650], [120, "pcs", 2200]]);
    expect(hi.gst_rate).toBe(12);
    expect(hi.delivery_date).toBe("2026-12-12");
  });

  it("reads amounts and quantities said as Hindi number words", () => {
    expect(spokenNumbers("chaar piece fabricated gate, saadhe atharah hazaar rupaye piece")).toBe("4 piece fabricated gate, 18500 rupaye piece");
    expect(spokenNumbers("dhaai sau piece, saadhe teen sau rupaye")).toBe("250 piece, 350 rupaye");
    expect(spokenNumbers("ek sau bees kilo, atharah sau pachaas rupaye")).toBe("120 kilo, 1850 rupaye");
    expect(spokenNumbers("sau piece terracotta pots")).toBe("100 piece terracotta pots");
    expect(spokenNumbers("Total pandrah hazaar.")).toBe("Total 15000.");
    // Ordinary words that are also numbers stay words when nothing is being counted.
    expect(spokenNumbers("unke saath do baat karo")).toBe("unke saath do baat karo");
  });

  it("reads relative delivery dates in every language and keeps them out of the buyer name", () => {
    expect(relativeDelivery("do din pehle Ganguly Packaging ko").daysAgo).toBe(2);
    expect(relativeDelivery("dui dina tale Utkal Cashew Exports ku").daysAgo).toBe(2);
    expect(relativeDelivery("দুদিন আগে Bharat Garments-কে").daysAgo).toBe(2);
    expect(relativeDelivery("ଗତ ସପ୍ତାହ Jagannath Stores କୁ").daysAgo).toBe(7);
    expect(relativeDelivery("Delivered three days ago").daysAgo).toBe(3);
    expect(relativeDelivery("Kalinga Builders ko").daysAgo).toBeNull();
    const x = extractByRules({ ...base, transcript: "दो दिन पहले Puri Saree Emporium को 6 पीस फैब्रिकेटेड गेट, 15,000 रुपये पीस के भाव से भेजा।" });
    expect(x.buyer_name).toBe("Puri Saree Emporium");
    expect(x.delivery_date).toBe("2026-12-10");
  });

  it("drops a GST rate nobody said and fills dates the model left empty", () => {
    const transcript = "goto shoptahe Ganguly Packaging ke 250 kg brass utensils, kg proti 760 taka pathiyechi. 45 diner dhaar.";
    const model = { ...extractByRules({ ...base, transcript }), gst_rate: 5, delivery_date: null, agreed_credit_days: null };
    const { value, adjusted } = reconcileWithRules(model, transcript, extractByRules({ ...base, transcript }));
    expect(value.gst_rate).toBeNull();
    expect(value.delivery_date).toBe("2026-12-05");
    expect(value.agreed_credit_days).toBe(45);
    expect(adjusted).toEqual(["gst_rate", "delivery_date", "agreed_credit_days"]);
  });

  it("keeps the model's values when they were said, and never touches quantities or rates", () => {
    const transcript = "आज Puri Saree Emporium को 200 पीस टेराकोटा गमले, 150 रुपये पीस के भाव से भेजा। 18 प्रतिशत GST अलग से।";
    const rules = extractByRules({ ...base, transcript });
    const model = { ...rules, gst_rate: 18, delivery_date: "2026-12-12", items: [{ description: "terracotta pots", qty: 200, unit: "pcs", rate: 151 }] };
    const { value, adjusted } = reconcileWithRules(model, transcript, rules);
    expect(value.gst_rate).toBe(18);
    expect(value.items[0].rate).toBe(151);
    expect(adjusted).toEqual([]);
  });
});


import { addDays, statutoryDueDate, statutoryInterest } from "./legal";
import { variantFor } from "./experiments";
import { ladderFor, type Stage } from "./ladder";
import { templateMessage, type Lang } from "./templates";
import { id, inr, payLink, todayIso, token } from "./util";

type Run = (sql: string, params?: unknown[]) => Promise<unknown[]>;

/**
 * Demo data. All businesses, buyers, numbers and UPI IDs are fictional.
 * Dates are relative to the real today, so the demo always looks current.
 */
export const SANDBOX_TEMPLATES = ["biz_utkal", "biz_kalinga"] as const;
export type SandboxTemplate = (typeof SANDBOX_TEMPLATES)[number];

/**
 * Seeds the demo businesses. With `only`, seeds just that template; with
 * `suffix`, every business and buyer id gets `_<suffix>` so a visitor gets a
 * private copy (a sandbox) that nobody else's clicks can change.
 */
export async function seed(run: Run, opts: { only?: SandboxTemplate; suffix?: string } = {}): Promise<void> {
  const T = todayIso();
  const sfx = opts.suffix ? `_${opts.suffix}` : "";

  const businesses = [
    {
      id: "biz_utkal",
      name: "Utkal Handloom Weavers",
      owner_name: "Sabita Behera",
      phone: "+91 90000 00001",
      email: "utkal.demo@example.com",
      address: "Plot 14, Weavers Colony, Nuapatna",
      city: "Cuttack",
      state: "Odisha",
      udyam_no: "UDYAM-OD-19-0012345",
      category: "micro",
      nic_code: "13121",
      gstin: "21ABCDE1234F1ZC",
      upi_id: "utkal.demo@upi",
      language: "od-IN",
    },
    {
      id: "biz_kalinga",
      name: "Kalinga Fab Works",
      owner_name: "Rakesh Mohanty",
      phone: "+91 90000 00002",
      email: "kalinga.demo@example.com",
      address: "Shed 7, Jagatpur Industrial Estate",
      city: "Cuttack",
      state: "Odisha",
      udyam_no: "UDYAM-OD-08-0067890",
      category: "small",
      nic_code: "25111",
      gstin: "21FGHIJ5678K1ZD",
      upi_id: "kalinga.demo@upi",
      language: "hi-IN",
    },
  ];
  for (const b of businesses) {
    if (opts.only && b.id !== opts.only) continue;
    await run(
      `INSERT INTO businesses (id,name,owner_name,phone,email,address,city,state,udyam_no,category,nic_code,gstin,upi_id,language,sandbox_of)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [b.id + sfx, b.name, b.owner_name, b.phone, b.email, b.address, b.city, b.state, b.udyam_no, b.category, b.nic_code, b.gstin, b.upi_id, b.language, sfx ? b.id : null],
    );
  }

  const buyers = [
    { id: "buy_shreeram", biz: "biz_utkal", name: "Shree Ram Textiles", contact: "Mahesh Agarwal", lang: "hi-IN", phone: "+91 90000 10001", gstin: "24AAACS1234B1Z6", address: "Ring Road, Surat, Gujarat" },
    { id: "buy_bharat", biz: "biz_utkal", name: "Bharat Garments Pvt Ltd", contact: "Subhash Ghosh", lang: "bn-IN", phone: "+91 90000 10002", gstin: "19AABCB5678C1ZN", address: "Burrabazar, Kolkata, West Bengal" },
    { id: "buy_puri", biz: "biz_utkal", name: "Puri Saree Emporium", contact: "Jagannath Das", lang: "od-IN", phone: "+91 90000 10003", gstin: "21AAFPD9012D1ZJ", address: "Grand Road, Puri, Odisha" },
    { id: "buy_steel", biz: "biz_kalinga", name: "Eastern Steel Structures", contact: "Vikram Singh", lang: "hi-IN", phone: "+91 90000 20001", gstin: "20AADCE3456E1Z7", address: "Adityapur, Jamshedpur, Jharkhand" },
  ];
  for (const b of buyers) {
    if (opts.only && b.biz !== opts.only) continue;
    await run(
      `INSERT INTO buyers (id,business_id,name,contact_name,phone,gstin,address,language) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [b.id + sfx, b.biz + sfx, b.name, b.contact, b.phone, b.gstin, b.address, b.lang],
    );
  }

  const invoices = [
    { n: "UHW/26-27/041", biz: "biz_utkal", buyer: "buy_shreeram", acc: -90, agreed: 45, items: [{ description: "Sambalpuri ikat cotton sarees", qty: 120, unit: "pcs", rate: 1850 }], gst: 5, paid: false },
    { n: "UHW/26-27/052", biz: "biz_utkal", buyer: "buy_shreeram", acc: -40, agreed: 15, items: [{ description: "Handloom dupattas", qty: 200, unit: "pcs", rate: 420 }], gst: 5, paid: false },
    { n: "UHW/26-27/058", biz: "biz_utkal", buyer: "buy_bharat", acc: -20, agreed: null, items: [{ description: "Khandua silk fabric", qty: 80, unit: "m", rate: 950 }], gst: 5, paid: false },
    { n: "UHW/26-27/063", biz: "biz_utkal", buyer: "buy_puri", acc: -5, agreed: 15, items: [{ description: "Bomkai silk sarees", qty: 25, unit: "pcs", rate: 6400 }], gst: 5, paid: false },
    { n: "UHW/26-27/030", biz: "biz_utkal", buyer: "buy_bharat", acc: -70, agreed: 30, items: [{ description: "Cotton gamcha bundles", qty: 500, unit: "pcs", rate: 140 }], gst: 5, paid: true },
    { n: "KFW/26-27/112", biz: "biz_kalinga", buyer: "buy_steel", acc: -35, agreed: 20, items: [{ description: "MS fabricated roof trusses", qty: 6, unit: "set", rate: 48500 }], gst: 18, paid: false },
  ];

  const bizById = Object.fromEntries(businesses.map((b) => [b.id, b]));
  const buyerById = Object.fromEntries(buyers.map((b) => [b.id, b]));

  for (const inv of invoices) {
    if (opts.only && inv.biz !== opts.only) continue;
    const invId = id("inv");
    const bizId = inv.biz + sfx;
    const buyerId = inv.buyer + sfx;
    const acceptance = addDays(T, inv.acc);
    const invoiceDate = acceptance;
    const agreed = inv.agreed === null ? null : addDays(acceptance, inv.agreed);
    const { dueDate } = statutoryDueDate(acceptance, agreed);
    const items = inv.items.map((i) => ({ ...i, amount: i.qty * i.rate }));
    const subtotal = items.reduce((s, i) => s + i.amount, 0);
    const gstAmount = Math.round(subtotal * inv.gst) / 100;
    const total = subtotal + gstAmount;
    const payTok = token();
    const paidAt = inv.paid ? addDays(dueDate, 9) : null;
    const buyer = buyerById[inv.buyer];
    const biz = bizById[inv.biz];
    await run(
      `INSERT INTO invoices (id,business_id,buyer_id,number,items,subtotal,gst_rate,gst_amount,total,doc_type,invoice_date,acceptance_date,agreed_due_date,due_date,status,pay_token,source,language,paid_at,paid_amount,payments)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'tax_invoice',$10,$11,$12,$13,$14,$15,'seed',$16,$17,$18,$19)`,
      [invId, bizId, buyerId, inv.n, JSON.stringify(items), subtotal, inv.gst, gstAmount, total, invoiceDate, acceptance, agreed, dueDate, inv.paid ? "paid" : "unpaid", payTok, biz.language, paidAt, inv.paid ? total : null, JSON.stringify(inv.paid ? [{ amount: total, date: paidAt, method: "upi_test" }] : [])],
    );

    const vars = { buyer: buyer.contact, supplier: biz.name, number: inv.n, amount: inr(total), due: dueDate, link: payLink(payTok) };
    const cutoff = paidAt ?? T;
    for (const step of ladderFor(invoiceDate, dueDate)) {
      const reached = step.trigger_date <= cutoff;
      let status = "pending";
      if (inv.paid) status = reached ? "done" : "skipped";
      else if (reached) {
        if (["invoice_sent", "pre_due_reminder", "due_day_reminder", "firm_reminder"].includes(step.stage)) status = "done";
        else if (step.stage === "voice_call") status = "ready";
        // demand_letter and odr_packet stay pending: the agent drafts them on the next tick.
      }
      await run(
        `INSERT INTO ladder_steps (id,business_id,invoice_id,stage,seq,trigger_date,status,done_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id("step"), bizId, invId, step.stage, step.seq, step.trigger_date, status, status === "done" ? new Date(`${step.trigger_date}T10:00:00Z`).toISOString() : null],
      );
      if (status === "done" && step.stage !== "voice_call") {
        const interest = step.stage === "firm_reminder" ? inr(statutoryInterest(total, dueDate, step.trigger_date).interest) : undefined;
        const body = templateMessage(step.stage as Stage, buyer.lang as Lang, { ...vars, interest });
        await run(
          `INSERT INTO messages (id,business_id,invoice_id,direction,channel,stage,language,body,created_at,variant,sent_on) VALUES ($1,$2,$3,'out','whatsapp',$4,$5,$6,$7,$8,$9)`,
          [id("msg"), bizId, invId, step.stage, buyer.lang, body, new Date(`${step.trigger_date}T10:00:00Z`).toISOString(), step.stage === "invoice_sent" ? null : variantFor(inv.buyer), step.trigger_date],
        );
      }
    }
    await run(`INSERT INTO audit_log (business_id,invoice_id,actor,action,detail,created_at) VALUES ($1,$2,'system','invoice.created',$3,$4)`, [
      bizId,
      invId,
      JSON.stringify({ number: inv.n, total, source: "seed" }),
      new Date(`${invoiceDate}T09:00:00Z`).toISOString(),
    ]);
    if (inv.paid) {
      await run(`INSERT INTO audit_log (business_id,invoice_id,actor,action,detail,created_at) VALUES ($1,$2,'payment_webhook','invoice.paid',$3,$4)`, [
        bizId,
        invId,
        JSON.stringify({ amount: total, mode: "test" }),
        new Date(`${paidAt}T12:00:00Z`).toISOString(),
      ]);
    }
  }
}

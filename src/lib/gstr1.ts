import { cell } from "./csv-export";

export type Gstr1Invoice = {
  number: string;
  invoice_date: string;
  buyer_gstin: string | null;
  buyer_address?: string | null;
  subtotal: number;
  gst_rate: number;
  gst_amount: number;
  total: number;
};

// Buyers without a GSTIN have only a free-text address. Match a whole state name,
// never a substring such as "Delhi" in "Delhi Road, Jaipur, Rajasthan".
const states = new Map(Object.entries({
  "jammu and kashmir": "01", "himachal pradesh": "02", punjab: "03", chandigarh: "04",
  uttarakhand: "05", haryana: "06", delhi: "07", "new delhi": "07", rajasthan: "08",
  "uttar pradesh": "09", bihar: "10", sikkim: "11", "arunachal pradesh": "12", nagaland: "13",
  manipur: "14", mizoram: "15", tripura: "16", meghalaya: "17", assam: "18", "west bengal": "19",
  jharkhand: "20", odisha: "21", orissa: "21", chhattisgarh: "22", "madhya pradesh": "23", gujarat: "24",
  "dadra and nagar haveli and daman and diu": "26", "dadra and nagar haveli": "26", "daman and diu": "26",
  maharashtra: "27", karnataka: "29", goa: "30", lakshadweep: "31", kerala: "32", "tamil nadu": "33",
  puducherry: "34", "andaman and nicobar islands": "35", telangana: "36", "andhra pradesh": "37", ladakh: "38",
}));

function addressState(address?: string | null) {
  for (const part of (address ?? "").toLowerCase().split(/[,\n]/).reverse()) {
    const state = states.get(part.replace(/\s*-?\s*\d{6}\s*$/, "").replaceAll("&", "and").trim());
    if (state) return state;
  }
}

/** Prefer the registered state. A free-text address may not identify a state. */
export function buyerState(gstin: string | null, address: string | null) {
  const code = gstin ? gstin.slice(0, 2) : addressState(address);
  const name = [...states].find(([, value]) => value === code)?.[0];
  return name?.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()).replaceAll(" And ", " and ") ?? null;
}

const paise = (amount: number) => Math.round(amount * 100);

function taxDetail(rt: number, taxable: number, tax: number, intra: boolean) {
  // Split in paise and put an odd paisa on the central side.
  const central = Math.ceil(tax / 2);
  const amounts = intra ? { camt: central / 100, samt: (tax - central) / 100 } : { iamt: tax / 100 };
  return { rt, txval: taxable / 100, ...amounts, csamt: 0 };
}

type B2BInvoice = {
  inum: string;
  idt: string;
  val: number;
  pos: string;
  rchrg: "N";
  inv_typ: "R";
  itms: [{ num: 1; itm_det: ReturnType<typeof taxDetail> }];
};

export function gstr1(business: { gstin: string }, invoices: Gstr1Invoice[], period: string) {
  const gstin = business.gstin.trim().toUpperCase();
  const supplier = gstin.slice(0, 2);
  const registered = new Map<string, B2BInvoice[]>();
  const retail = new Map<string, { pos: string; rt: number; taxable: number; tax: number }>();
  const assumedPos: string[] = [];
  let taxable = 0;
  let gst = 0;
  let total = 0;
  for (const i of invoices) {
    if (i.invoice_date.slice(0, 7) !== period) continue;
    const ctin = i.buyer_gstin?.trim().toUpperCase();
    const base = paise(i.subtotal);
    const tax = paise(i.gst_amount);
    const value = paise(i.total);
    taxable += base;
    gst += tax;
    total += value;
    if (ctin) {
      const pos = ctin.slice(0, 2);
      const inv = registered.get(ctin) ?? [];
      inv.push({
        inum: i.number, idt: i.invoice_date.split("-").reverse().join("-"), val: value / 100,
        pos, rchrg: "N", inv_typ: "R",
        itms: [{ num: 1, itm_det: taxDetail(i.gst_rate, base, tax, supplier === pos) }],
      });
      registered.set(ctin, inv);
    } else {
      const state = addressState(i.buyer_address);
      if (!state) assumedPos.push(i.number);
      const pos = state ?? supplier;
      const key = `${pos}/${i.gst_rate}`;
      const group = retail.get(key) ?? { pos, rt: i.gst_rate, taxable: 0, tax: 0 };
      group.taxable += base;
      group.tax += tax;
      retail.set(key, group);
    }
  }
  return {
    gstin,
    fp: period.slice(5) + period.slice(0, 4),
    b2b: Array.from(registered, ([ctin, inv]) => ({ ctin, inv })),
    b2cs: Array.from(retail.values(), ({ pos, rt, taxable, tax }) => ({
      sply_ty: supplier === pos ? "INTRA" : "INTER", typ: "OE", pos,
      ...taxDetail(rt, taxable, tax, supplier === pos),
    })),
    totals: { taxable: taxable / 100, gst: gst / 100, total: total / 100 },
    ...(assumedPos.length ? { warnings: [`Check the place of supply for ${assumedPos.join(", ")}. The buyer state was unclear, so this export uses supplier state ${supplier}.`] } : {}),
  };
}

export function gstr1Csv(data: ReturnType<typeof gstr1>) {
  const rows: unknown[][] = [["ctin", "inum", "idt", "val", "pos", "rchrg", "inv_typ", "rt", "txval", "iamt", "camt", "samt", "csamt"]];
  for (const { ctin, inv } of data.b2b) {
    for (const i of inv) {
      const d = i.itms[0].itm_det;
      rows.push([ctin, i.inum, i.idt, i.val.toFixed(2), i.pos, i.rchrg, i.inv_typ, d.rt, d.txval.toFixed(2),
        d.iamt?.toFixed(2), d.camt?.toFixed(2), d.samt?.toFixed(2), d.csamt.toFixed(2)]);
    }
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

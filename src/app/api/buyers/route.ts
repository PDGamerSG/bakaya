import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { createBuyer, listBuyers } from "@/lib/repo";

export const dynamic = "force-dynamic";

export const GET = route(async (_req, { biz }) => json({ buyers: await listBuyers(biz.id) }));

const BuyerInput = z.object({
  name: z.string().min(2).max(200),
  contact_name: z.string().max(120).nullish(),
  phone: z.string().max(30).nullish(),
  email: z.string().email().max(200).nullish(),
  address: z.string().max(400).nullish(),
  gstin: z.string().max(15).nullish(),
  language: z.enum(["hi-IN", "od-IN", "bn-IN", "en-IN"]).nullish(),
});

export const POST = route(async (req, { biz }) => {
  const input = await body(req, BuyerInput);
  return json({ buyer: await createBuyer(biz.id, input) }, 201);
});

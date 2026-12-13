import { body, json, publicRoute, rateLimit } from "@/lib/api";
import { addCaNote, businessForCa } from "@/lib/ca-share";
import { CaNoteBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** The accountant leaves a note for the owner; it goes into the audit log. */
export const POST = publicRoute<{ token: string }>(async (req, { params }) => {
  rateLimit(req, "ca-note", 10);
  const biz = await businessForCa(params.token);
  const { text } = await body(req, CaNoteBody);
  await addCaNote(biz, text);
  return json({ ok: true }, 201);
});

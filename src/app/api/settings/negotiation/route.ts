import { body, json, route } from "@/lib/api";
import { DEFAULT_LIMITS } from "@/lib/negotiate";
import { limitsOf, saveLimits } from "@/lib/negotiation";
import { NegotiationBody } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** The owner's negotiation limits: what the agent may offer without asking. */
export const GET = route(async (_req, { biz }) => json({ limits: limitsOf(biz), defaults: DEFAULT_LIMITS }));

export const POST = route(async (req, { biz }) => json({ limits: await saveLimits(biz, await body(req, NegotiationBody)) }));

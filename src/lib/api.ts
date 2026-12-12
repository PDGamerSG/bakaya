import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type z } from "zod";
import { currentBusiness } from "./auth";
import { HttpError, type Business } from "./repo";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

/** Same-origin check for state-changing requests (CSRF defence on top of SameSite cookies). */
function sameOrigin(req: NextRequest): boolean {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return true;
  const origin = req.headers.get("origin");
  if (!origin) return !!req.headers.get("sec-fetch-site") ? req.headers.get("sec-fetch-site") === "same-origin" : true;
  try {
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// Fixed-window rate limit per IP and bucket (in memory; one Render instance).
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(req: Pick<NextRequest, "headers">, bucket: string, limit: number, windowMs = 60_000) {
  const ip = (req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const cur = hits.get(key);
  if (!cur || cur.reset < now) {
    hits.set(key, { n: 1, reset: now + windowMs });
    return;
  }
  cur.n += 1;
  if (cur.n > limit) throw new HttpError(429, "Too many requests. Please slow down.");
}

type Handler<P> = (req: NextRequest, ctx: { params: P; biz: Business }) => Promise<Response>;
type PublicHandler<P> = (req: NextRequest, ctx: { params: P }) => Promise<Response>;

function fail(err: unknown) {
  if (err instanceof HttpError) return json({ error: err.message }, err.status);
  if (err instanceof ZodError) return json({ error: "Invalid input", issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, 400);
  console.error(err);
  return json({ error: "Something went wrong" }, 500);
}

/** Authenticated route: resolves the business from the signed session cookie. */
export function route<P = Record<string, string>>(fn: Handler<P>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      if (!sameOrigin(req)) return json({ error: "Cross-origin request blocked" }, 403);
      const biz = await currentBusiness();
      if (!biz) return json({ error: "Not signed in" }, 401);
      return await fn(req, { params: await ctx.params, biz });
    } catch (err) {
      return fail(err);
    }
  };
}

/** Public route (buyer payment page, health, webhooks). */
export function publicRoute<P = Record<string, string>>(fn: PublicHandler<P>, opts: { checkOrigin?: boolean } = { checkOrigin: true }) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      if (opts.checkOrigin !== false && !sameOrigin(req)) return json({ error: "Cross-origin request blocked" }, 403);
      return await fn(req, { params: await ctx.params });
    } catch (err) {
      return fail(err);
    }
  };
}

export async function body<S extends z.ZodType>(req: NextRequest, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "Body must be JSON");
  }
  return schema.parse(raw);
}

export const MAX_AUDIO_BYTES = 6 * 1024 * 1024;
export async function audioFromForm(req: NextRequest, field = "audio"): Promise<{ audio: Blob | null; form: FormData }> {
  const form = await req.formData();
  const f = form.get(field);
  if (f && typeof f !== "string") {
    if (f.size > MAX_AUDIO_BYTES) throw new HttpError(413, "Audio too large (max 6 MB, about 30 seconds)");
    return { audio: f, form };
  }
  return { audio: null, form };
}

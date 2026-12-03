/**
 * Webhook recovery for the ticket shop — re-drives a paid Stripe session whose
 * fulfilment never happened (webhook down, 500, DB outage).
 *
 * The gap this closes: `POST /api/tickets/webhook/stripe` is the ONLY path that
 * creates tickets. It is idempotent per `stripe_payment_intent`
 * (`already_fulfilled`), and the TACITo invoice side is covered separately by
 * the Vercel cron `/api/cron/tacito*` — but nothing ever asks Stripe "which
 * paid sessions have no rk_orders row yet". This route does exactly that:
 *
 *   1. list paid checkout sessions of the last LOOKBACK_DAYS whose
 *      `metadata.app === "rk"` (the ticket shop's marker);
 *   2. skip those whose `rk_orders` row does not exist (a session we created
 *      without inserting the row — see `recreated: true` in the output);
 *   3. hand the rest to `fulfilOrder` (with `line_items` expanded — list
 *      responses do not carry them), which no-ops when the order already has
 *      tickets.
 *
 * Auth: `?key=<ADMIN_API_KEY>` (same as every other admin route) or
 * `Authorization: Bearer $CRON_SECRET`.
 *
 * GET/POST /api/cron/recover-tickets[?dryRun=1][&session=cs_…]
 */
import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";

import { getStripeClient } from "@/lib/stripe-tickets";
import { getTicketDb } from "@/lib/ticket-db";
import { fulfilOrder } from "@/lib/ticket-fulfil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const LOOKBACK_DAYS = 10;

function authorized(req: NextRequest): boolean {
  const adminKey = process.env.ADMIN_API_KEY;
  if (adminKey && req.nextUrl.searchParams.get("key") === adminKey) return true;
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) return false;
  return req.headers.get("authorization") === `Bearer ${cronSecret}`;
}

type Outcome = {
  session: string;
  created: number;
  amount_huf: number;
  payment_intent: string | null;
  action: "would_fulfil" | "fulfilled" | "already" | "no_order_row" | "error";
  detail?: unknown;
};

async function run(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const dryRun = req.nextUrl.searchParams.get("dryRun") === "1";
  const only = req.nextUrl.searchParams.get("session");

  const stripe = getStripeClient();
  const db = getTicketDb();
  if (!stripe || !db) {
    return NextResponse.json({ error: "stripe or supabase not configured" }, { status: 503 });
  }

  const since = Math.floor(Date.now() / 1000) - LOOKBACK_DAYS * 86400;
  const sessions: Stripe.Checkout.Session[] = [];
  if (only) {
    sessions.push(
      await stripe.checkout.sessions.retrieve(only, { expand: ["line_items", "discounts.promotion_code"] }),
    );
  } else {
    let startingAfter: string | undefined;
    for (;;) {
      const page = await stripe.checkout.sessions.list({
        created: { gte: since },
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });
      sessions.push(...page.data);
      if (!page.has_more) break;
      startingAfter = page.data[page.data.length - 1]?.id;
      if (!startingAfter) break;
    }
  }

  const outcomes: Outcome[] = [];
  for (const session of sessions) {
    // Only ours, and only money that actually arrived.
    if (session.metadata?.app !== "rk") continue;
    if (session.payment_status !== "paid") continue;

    const pi =
      typeof session.payment_intent === "string"
        ? session.payment_intent
        : session.payment_intent?.id ?? null;
    const base: Outcome = {
      session: session.id,
      created: session.created,
      amount_huf: (session.amount_total ?? 0) / 100,
      payment_intent: pi,
      action: "would_fulfil",
    };

    // The order row must exist: `fulfilOrder` looks the order up by session id
    // and would otherwise report "no_order" without telling us the row is the
    // thing that is missing.
    const { data: order, error } = await db
      .from("rk_orders")
      .select("id,status,paid_at")
      .eq("stripe_session_id", session.id)
      .maybeSingle();
    if (error) {
      outcomes.push({ ...base, action: "error", detail: error.message });
      continue;
    }
    if (!order) {
      outcomes.push({ ...base, action: "no_order_row" });
      continue;
    }
    // A refunded/expired order needs no fulfilment.
    if (order.status === "refunded" || order.status === "expired") {
      outcomes.push({ ...base, action: "already", detail: order.status });
      continue;
    }

    if (dryRun) {
      outcomes.push(base);
      continue;
    }
    try {
      // List endpoints do not expand line items; the fulfilment needs them.
      const full = await stripe.checkout.sessions.retrieve(session.id, {
        expand: ["line_items", "discounts.promotion_code"],
      });
      const result = await fulfilOrder(full);
      outcomes.push({
        ...base,
        action: result.outcome === "already_fulfilled" ? "already" : "fulfilled",
        detail: { outcome: result.outcome, order_id: result.orderId },
      });
    } catch (err) {
      outcomes.push({
        ...base,
        action: "error",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const counts = outcomes.reduce<Record<string, number>>((acc, o) => {
    acc[o.action] = (acc[o.action] ?? 0) + 1;
    return acc;
  }, {});

  return NextResponse.json({ dryRun, lookbackDays: LOOKBACK_DAYS, counts, outcomes });
}

export async function GET(req: NextRequest) {
  return run(req);
}

export async function POST(req: NextRequest) {
  return run(req);
}

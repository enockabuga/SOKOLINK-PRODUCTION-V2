import "jsr:@supabase/functions-js/edge-runtime.d.ts";

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body.amount_kes !== "number" || body.amount_kes <= 0) {
    return Response.json({ error: "Invalid amount" }, { status: 400 });
  }
  if (body.environment !== "demo") {
    return Response.json({ error: "Live payments are not enabled" }, { status: 403 });
  }
  return Response.json({
    status: "Initiated",
    provider: "mock",
    provider_reference: `MOCK-${crypto.randomUUID()}`,
    amount_kes: body.amount_kes,
    notice: "Simulated transaction. No real money moved."
  });
});

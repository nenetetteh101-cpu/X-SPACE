import { computeQuote } from "@/lib/core/pricing";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }

  const { baseMonthlyRentMinor, months } = (body ?? {}) as {
    baseMonthlyRentMinor?: unknown;
    months?: unknown;
  };

  if (typeof baseMonthlyRentMinor !== "number" || typeof months !== "number") {
    return Response.json(
      { error: "baseMonthlyRentMinor and months are required numbers" },
      { status: 400 },
    );
  }

  try {
    const quote = computeQuote({ baseMonthlyRentMinor, months });
    return Response.json(quote);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "invalid input" },
      { status: 400 },
    );
  }
}

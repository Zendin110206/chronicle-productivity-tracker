/*
 * Supabase pauses free projects after a week without visitors. Vercel calls this
 * address a few times a day (see vercel.json), and it asks the database one tiny
 * question. So a holiday does not put Chronicle to sleep.
 *
 * The answer contains nothing private. It is kept for an hour, so nobody can use
 * this address to bother the database.
 */
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return Response.json({ awake: false }, { status: 503 });

  try {
    const response = await fetch(`${url}/rest/v1/rpc/signups_open`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: "{}",
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`The database answered with ${response.status}`);
    return Response.json(
      { awake: true },
      { headers: { "Cache-Control": "public, max-age=0, s-maxage=3600" } },
    );
  } catch (error) {
    console.error("The heartbeat did not reach the database.", error);
    return Response.json({ awake: false }, { status: 502 });
  }
}

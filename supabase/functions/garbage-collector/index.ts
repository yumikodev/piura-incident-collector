import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { hasInternalEdgeAccess } from "../shared/guards/internal-access-guard.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

async function garbageCollectorPipeline(req: Request) {
  const timeKey = "[Garbage Collector]";
  console.time(timeKey);
  try {
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Method Not Allowed",
        }),
        { headers: { "Content-Type": "application/json" }, status: 405 },
      );
    }
    const hasAccess = hasInternalEdgeAccess(req);

    if (!hasAccess) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Forbidden",
        }),
        { headers: { "Content-Type": "application/json" }, status: 403 },
      );
    }

    const cutoffDate = Temporal.Now.zonedDateTimeISO().subtract({ days: 7 })
      .toInstant().toString();

    console.timeLog(timeKey, `Deleting articles older than ${cutoffDate}`);

    const { count, error } = await supabase.from("articles").delete({
      count: "exact",
    }).lt(
      "created_at",
      cutoffDate,
    );

    if (error) {
      console.timeLog(timeKey, `Error deleting articles: ${error.message}`);
      return new Response(JSON.stringify({ ok: false, error: error.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }

    console.timeLog(
      timeKey,
      `Deleted ${count} articles older than ${cutoffDate}`,
    );

    return new Response(
      JSON.stringify({ ok: true, message: "Garbage collector executed" }),
      { headers: { "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { headers: { "Content-Type": "application/json" }, status: 500 },
    );
  } finally {
    console.timeEnd(timeKey);
  }
}

Deno.serve((req) => garbageCollectorPipeline(req));

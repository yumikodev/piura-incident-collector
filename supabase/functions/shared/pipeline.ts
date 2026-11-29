import { createClient } from "@supabase/supabase-js";
import { FilteredIncident } from "./types/scraper-types.ts";

export async function runIngestionPipeline(
  req: Request,
  sourceName: string,
  scrapeFn: () => Promise<FilteredIncident[]>,
) {
  const timeKey = `ScraperPipeline => ${sourceName}`;
  console.time(timeKey);
  try {
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({
          message: "Method Not Allowed",
        }),
        { headers: { "Content-Type": "application/json" }, status: 405 },
      );
    }
    const supabaseSource = req.headers.get("x-supabase-webhook-source");

    if (supabaseSource && supabaseSource !== "scraper-job") {
      return new Response(
        JSON.stringify({
          message: "Forbidden",
        }),
        { headers: { "Content-Type": "application/json" }, status: 403 },
      );
    }

    console.timeLog(timeKey, "Executing scrapeFn...");
    const posts = await scrapeFn();
    console.timeLog(timeKey, "Execution finished");

    if (posts.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, processed: posts.length }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { count, error } = await supabase
      .from("incidents")
      .upsert(
        posts.map((item) => ({
          external_id: `${sourceName}:${item.id}`,
          title: item.data.title,
          summary: item.data.leader,
          author: item.data.author,
          image_url: item.data.image,
          published_at: item.data.published,
          score: item.relevanceScore,
          categories: item.matchedCategories,
          locations: item.locations,
          post_url: item.data.postUrl,
        })),
        { onConflict: "external_id", ignoreDuplicates: true },
      );

    if (error) throw error;

    console.timeLog(timeKey, `Saved posts: ${count ?? 0}`);

    return new Response(
      JSON.stringify({ ok: true, processed: posts.length }),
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

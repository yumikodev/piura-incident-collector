import { postArticles } from "./services/ingestion-api.ts";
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

    const result = await postArticles(sourceName, posts);

    console.timeLog(timeKey, result);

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

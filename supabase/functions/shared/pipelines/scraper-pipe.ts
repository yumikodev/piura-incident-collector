import { createClient } from "@supabase/supabase-js";
import { ScrapedPost } from "../types/scraper-types.ts";
import { hasEdgeAccess } from "../guards/scraper-job-guard.ts";

export async function runScraperPipeline(
  req: Request,
  sourceName: string,
  scrapeFn: () => Promise<ScrapedPost[]>,
) {
  const timeKey = `ScraperPipeline => ${sourceName}`;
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
    const hasAccess = hasEdgeAccess(req);

    if (!hasAccess) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Forbidden",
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

    const { count, error } = await supabase.from("articles").upsert(
      posts.map((post) => ({
        external_id: `${sourceName}:${post.id}`,
        title: post.data.title,
        leader: post.data.leader,
        image_url: post.data.image,
        published_at: post.data.published,
        author: post.data.author,
        post_url: post.data.postUrl,
        status: "PENDING",
      })),
      {
        ignoreDuplicates: true,
        onConflict: "external_id",
        count: "exact",
      },
    );

    if (error) throw error;

    console.timeLog(timeKey, `New articles count: ${count ?? 0}`);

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

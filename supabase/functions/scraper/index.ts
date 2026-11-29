import "@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { scrapeNews } from "./scrape-news.ts";

Deno.serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response(
        JSON.stringify({
          message: "Method Not Allowed",
        }),
        { status: 405 },
      );
    }
    const supabaseSource = req.headers.get("x-supabase-webhook-source");

    if (supabaseSource && supabaseSource !== "scraper-job") {
      return new Response(
        JSON.stringify({
          message: "Forbidden",
        }),
        { status: 403 },
      );
    }

    const posts = await scrapeNews();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { error } = await supabase
      .from("incidents")
      .upsert(
        posts.map((item) => ({
          external_id: item.id,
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

    console.log("Scraper ejecutado con éxito");

    return new Response(
      JSON.stringify({ ok: true, processed: posts.length }),
      { headers: { "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: (err as Error).message }),
      { headers: { "Content-Type": "application/json" }, status: 500 },
    );
  }
});

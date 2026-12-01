import { createClient } from "@supabase/supabase-js";
import pLimit from "p-limit";
import { hasInternalEdgeAccess } from "../guards/internal-access-guard.ts";
import { IArticleEntity } from "../entities/article-entity.ts";
import { fetchPostDetails } from "../adapters/post-details.ts";
import { filterDisasterPosts } from "../utils/data-filters.ts";
import { DetailedScrapedPost } from "../types/scraper-types.ts";
import { postArticles } from "../services/ingestion-api.ts";

export async function runIngestionPipeline(
  req: Request,
) {
  const timeKey = "IngestionPipeline";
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
        JSON.stringify({ ok: false, error: "Forbidden" }),
        { headers: { "Content-Type": "application/json" }, status: 403 },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data, error } = await supabase.from("articles").select<
      "*",
      IArticleEntity
    >().eq(
      "status",
      "PENDING",
    ).limit(20);

    if (error) throw error;

    const limit = pLimit(5);

    const richArticles = await Promise.allSettled(
      data.map((article) =>
        limit(async () => {
          const postDetails = await fetchPostDetails(article.post_url);

          return {
            id: article.external_id,
            data: {
              title: postDetails.title || article.title,
              leader: postDetails.leader || article.leader,
              author: article.author || postDetails.author,
              image: article.image_url,
              postUrl: article.post_url,
              published: article.published_at,
              body: postDetails.body,
            },
          } satisfies DetailedScrapedPost;
        })
      ),
    );

    const passedArticles = richArticles.filter((a) => a.status === "fulfilled")
      .map((a) => a.value);

    const failedArticleCount = richArticles.filter((a) =>
      a.status === "rejected"
    ).length;

    const filteredPosts = filterDisasterPosts(passedArticles);

    const result = await postArticles(filteredPosts);

    console.timeLog(timeKey, result);

    console.timeLog(
      timeKey,
      `Filtered ${filteredPosts.length} posts from ${data.length} articles`,
    );
    console.timeLog(
      timeKey,
      `Failed to process ${failedArticleCount} articles`,
    );

    const filteredIds = filteredPosts.map((post) => post.id).filter((id) => {
      return !result.rejected.some((rejected) =>
        filteredPosts[rejected.index].id === id
      );
    });

    if (filteredIds.length > 0) {
      const { count, error } = await supabase.from("articles").update({
        status: "PROCESSED",
      }, { count: "exact" }).in(
        "external_id",
        filteredIds,
      );

      if (error) {
        console.timeLog(timeKey, "Error updating articles status to PROCESSED");
        throw error;
      }

      console.timeLog(timeKey, `Updated articles to PROCESSED: ${count}`);
    }

    const unfilteredIds = data.map((a) => a.external_id).filter((id) =>
      !filteredIds.includes(id)
    );

    if (unfilteredIds.length > 0) {
      const { count, error } = await supabase.from("articles").update({
        status: "IGNORED",
      }, { count: "exact" }).in(
        "external_id",
        unfilteredIds,
      );

      if (error) {
        console.timeLog(timeKey, "Error updating articles status to IGNORED");
        throw error;
      }

      console.timeLog(timeKey, `Updated articles to IGNORED: ${count}`);
    }

    console.timeLog(timeKey, "Ingestion pipeline completed successfully");

    return new Response(
      JSON.stringify({ ok: true }),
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

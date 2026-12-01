import "@supabase/functions-js/edge-runtime.d.ts";

import { scrapeNews } from "../shared/adapters/scrape-news.ts";
import { runScraperPipeline } from "../shared/pipelines/scraper-pipe.ts";
import { elRegionalPiuraAdapter } from "../shared/adapters/modules/el-regional-piura.ts";

Deno.serve((req) =>
  runScraperPipeline(
    req,
    "elRegional",
    () => scrapeNews(elRegionalPiuraAdapter),
  )
);

import "@supabase/functions-js/edge-runtime.d.ts";

import { scrapeNews } from "../shared/scrape-news.ts";
import { runIngestionPipeline } from "../shared/pipeline.ts";
import { elRegionalPiuraAdapter } from "../shared/adapters/modules/el-regional-piura.ts";

Deno.serve((req) =>
  runIngestionPipeline(
    req,
    "elRegional",
    () => scrapeNews(elRegionalPiuraAdapter),
  )
);

import "@supabase/functions-js/edge-runtime.d.ts";
import { runIngestionPipeline } from "../shared/pipelines/ingestion-pipe.ts";

Deno.serve((req) => runIngestionPipeline(req));

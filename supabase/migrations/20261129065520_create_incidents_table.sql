SET local check_function_bodies = off;

CREATE EXTENSION "pg_cron";

CREATE EXTENSION "pg_net" SCHEMA "extensions";

CREATE TABLE "public"."incidents" (
  "id"           uuid   NOT NULL DEFAULT gen_random_uuid(),
  "title"        text   NOT NULL,
  "summary"      text   NOT NULL,
  "author"       text   NOT NULL,
  "image_url"    text   NOT NULL,
  "published_at" date,
  "score"        bigint NOT NULL,
  "categories"   text[] NOT NULL,
  "locations"    text[] NOT NULL,
  "post_url"     text   NOT NULL,
  "external_id"  text   NOT NULL,
  CONSTRAINT "incidents_external_id_key" UNIQUE (external_id),
  CONSTRAINT "incidents_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."incidents"
  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Enable read access for all users" ON "public"."incidents"
  FOR SELECT
  TO PUBLIC
  USING (true);

COMMENT ON EXTENSION "pg_cron" IS 'Job scheduler for PostgreSQL';

COMMENT ON EXTENSION "pg_net" IS 'Async HTTP';

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."incidents" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."incidents" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."incidents" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."incidents" TO "service_role";

SELECT cron.schedule_in_database('scraper-job', '0 */6 * * *', 'select
  net.http_post(
      url:=''http://kong:8000/functions/v1/scraper'',
      headers:=''{"x-supabase-webhook-source":"scraper-job"}''::jsonb, 
      timeout_milliseconds:=''5000''
  );', 'postgres', NULL, true);

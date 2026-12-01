CREATE TABLE "public"."articles" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "title"        text                     NOT NULL,
  "leader"       text                     NOT NULL,
  "image_url"    text                     NOT NULL,
  "post_url"     text                     NOT NULL,
  "external_id"  text                     NOT NULL,
  "author"       text,
  "published_at" timestamp with time zone,
  "status"       text                     DEFAULT 'PENDING'::text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT (now() AT TIME ZONE 'utc'::text),
  CONSTRAINT "articles_external_id_key" UNIQUE (external_id),
  CONSTRAINT "articles_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."articles"
  ENABLE ROW LEVEL SECURITY;

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."articles" TO "anon", "authenticated";

REVOKE ALL ON TABLE "public"."articles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."articles" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."articles" TO "service_role";

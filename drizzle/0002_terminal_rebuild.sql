CREATE TABLE "disclosures" (
	"id" serial PRIMARY KEY NOT NULL,
	"ngx_id" text NOT NULL,
	"symbol" text,
	"company_id" integer,
	"company_name" text,
	"type" text NOT NULL,
	"category" text NOT NULL,
	"tone" text DEFAULT 'neutral' NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"published_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" serial PRIMARY KEY NOT NULL,
	"day" date NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"importance" integer DEFAULT 2 NOT NULL,
	"company_id" integer,
	"source_url" text,
	"ref" text
);
--> statement-breakpoint
CREATE TABLE "feed_runs" (
	"id" serial PRIMARY KEY NOT NULL,
	"feed" text NOT NULL,
	"ok" boolean NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"message" text,
	"ran_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kv" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "macro_facts" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" double precision,
	"text" text,
	"as_of" date NOT NULL,
	"source_url" text NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "macro_series" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"day" date NOT NULL,
	"value" double precision NOT NULL,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "scores" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"day" date NOT NULL,
	"score" double precision NOT NULL,
	"coverage" double precision NOT NULL,
	"drivers" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "isin" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "disclosures" ADD CONSTRAINT "disclosures_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scores" ADD CONSTRAINT "scores_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "disclosures_ngx" ON "disclosures" USING btree ("ngx_id");--> statement-breakpoint
CREATE INDEX "disclosures_company" ON "disclosures" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "disclosures_pub" ON "disclosures" USING btree ("published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "events_ref" ON "events" USING btree ("ref");--> statement-breakpoint
CREATE INDEX "events_day" ON "events" USING btree ("day");--> statement-breakpoint
CREATE INDEX "feed_runs_feed" ON "feed_runs" USING btree ("feed","ran_at");--> statement-breakpoint
CREATE UNIQUE INDEX "macro_fact_key_asof" ON "macro_facts" USING btree ("key","as_of");--> statement-breakpoint
CREATE UNIQUE INDEX "macro_key_day" ON "macro_series" USING btree ("key","day");--> statement-breakpoint
CREATE UNIQUE INDEX "scores_company_day" ON "scores" USING btree ("company_id","day");--> statement-breakpoint
CREATE INDEX "scores_day" ON "scores" USING btree ("day");
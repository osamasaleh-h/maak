CREATE TYPE "public"."hospital_status" AS ENUM('trial', 'active', 'inactive');--> statement-breakpoint
ALTER TYPE "public"."user_role" ADD VALUE 'super_admin';--> statement-breakpoint
CREATE TABLE "hospitals" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"status" "hospital_status" DEFAULT 'trial' NOT NULL,
	"floor_plan" text NOT NULL,
	"contact_ar" text NOT NULL,
	"contact_en" text NOT NULL,
	"next_visit_number" integer DEFAULT 101 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospitals_code_unique" UNIQUE("code"),
	CONSTRAINT "hospital_code_format" CHECK ("hospitals"."code" ~ '^[a-z0-9-]{2,20}$')
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" serial PRIMARY KEY NOT NULL,
	"hospital_id" integer NOT NULL,
	"map_key" text,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "rooms_hospital_id_id_unique" UNIQUE("hospital_id","id"),
	CONSTRAINT "rooms_hospital_id_map_key_unique" UNIQUE("hospital_id","map_key")
);
--> statement-breakpoint
CREATE TABLE "waiting_areas" (
	"id" serial PRIMARY KEY NOT NULL,
	"hospital_id" integer NOT NULL,
	"map_key" text,
	"name_ar" text NOT NULL,
	"name_en" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "waiting_areas_hospital_id_id_unique" UNIQUE("hospital_id","id"),
	CONSTRAINT "waiting_areas_hospital_id_map_key_unique" UNIQUE("hospital_id","map_key")
);
--> statement-breakpoint
ALTER TABLE "visits" DROP CONSTRAINT "visits_public_visit_number_unique";--> statement-breakpoint
ALTER TABLE "visits" DROP CONSTRAINT "room_range";--> statement-breakpoint
ALTER TABLE "call_events" ALTER COLUMN "room_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "call_events" ADD COLUMN "room_id" integer;--> statement-breakpoint
ALTER TABLE "call_events" ADD COLUMN "room_name_ar" text;--> statement-breakpoint
ALTER TABLE "call_events" ADD COLUMN "room_name_en" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "hospital_id" integer;--> statement-breakpoint
ALTER TABLE "visits" ADD COLUMN "hospital_id" integer;--> statement-breakpoint
ALTER TABLE "visits" ADD COLUMN "waiting_area_id" integer;--> statement-breakpoint
ALTER TABLE "visits" ADD COLUMN "room_id" integer;--> statement-breakpoint
-- Everything recorded so far belongs to the first hospital. Written by hand; the rest is generated.
INSERT INTO "hospitals" ("code", "name_ar", "name_en", "status", "floor_plan", "contact_ar", "contact_en", "next_visit_number")
SELECT 'hayat', 'مستشفى الحياة التجريبي', 'Al Hayat Demo Hospital', 'active', 'hayat',
	'نادِ أقرب موظف، أو توجّه إلى الاستقبال. إذا تغيّرت حالتك، تحدّث مع أقرب موظف فورًا.',
	'Call out to the nearest staff member, or go to reception. If your condition has changed, speak to the nearest staff member immediately.',
	CASE WHEN is_called THEN last_value + 1 ELSE last_value END
FROM "visit_number_seq";--> statement-breakpoint
INSERT INTO "rooms" ("hospital_id", "map_key", "name_ar", "name_en")
SELECT h."id", 'room-' || n, 'غرفة الفحص ' || n, 'Examination Room ' || n FROM "hospitals" h, generate_series(1, 3) n ORDER BY n;--> statement-breakpoint
INSERT INTO "waiting_areas" ("hospital_id", "map_key", "name_ar", "name_en")
SELECT h."id", 'waiting-' || lower(a), 'منطقة الانتظار ' || a, 'Waiting Area ' || a FROM "hospitals" h, unnest(array['A', 'B']) a ORDER BY a;--> statement-breakpoint
UPDATE "users" SET "hospital_id" = (SELECT "id" FROM "hospitals" WHERE "code" = 'hayat');--> statement-breakpoint
UPDATE "visits" v SET
	"hospital_id" = h."id",
	"room_id" = (SELECT r."id" FROM "rooms" r WHERE r."hospital_id" = h."id" AND r."map_key" = 'room-' || v."assigned_room"),
	"waiting_area_id" = (SELECT w."id" FROM "waiting_areas" w WHERE w."hospital_id" = h."id" AND w."map_key" = 'waiting-' || lower(v."waiting_area"::text))
FROM "hospitals" h WHERE h."code" = 'hayat';--> statement-breakpoint
UPDATE "call_events" c SET "room_id" = r."id", "room_name_ar" = r."name_ar", "room_name_en" = r."name_en"
FROM "rooms" r WHERE r."map_key" = 'room-' || c."room_number";--> statement-breakpoint
ALTER TABLE "visits" ALTER COLUMN "hospital_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "call_events" ALTER COLUMN "room_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "call_events" ALTER COLUMN "room_name_ar" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "call_events" ALTER COLUMN "room_name_en" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "waiting_areas" ADD CONSTRAINT "waiting_areas_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_hospital_id_hospitals_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "public"."hospitals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_own_room_fk" FOREIGN KEY ("hospital_id","room_id") REFERENCES "public"."rooms"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_own_waiting_area_fk" FOREIGN KEY ("hospital_id","waiting_area_id") REFERENCES "public"."waiting_areas"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_hospital_id_public_visit_number_unique" UNIQUE("hospital_id","public_visit_number");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "user_hospital" CHECK (("users"."role"::text = 'super_admin') = ("users"."hospital_id" is null));
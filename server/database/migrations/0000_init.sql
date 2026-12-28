CREATE TYPE "public"."alert_status" AS ENUM('submitted', 'acknowledged', 'under_review', 'reviewed');--> statement-breakpoint
CREATE TYPE "public"."feedback_category" AS ENUM('communication', 'clarity', 'accessibility', 'navigation', 'overall');--> statement-breakpoint
CREATE TYPE "public"."location_type" AS ENUM('entrance', 'reception', 'assessment', 'waiting', 'exam', 'department', 'restroom', 'exit', 'corridor');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('called', 'area_changed', 'report_acknowledged', 'report_reviewed');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('nurse', 'admin');--> statement-breakpoint
CREATE TYPE "public"."visit_status" AS ENUM('registered', 'assessed', 'waiting', 'called', 'in_examination', 'additional_tests', 'completed');--> statement-breakpoint
CREATE TYPE "public"."waiting_area" AS ENUM('A', 'B');--> statement-breakpoint
CREATE SEQUENCE "public"."visit_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 101 CACHE 1;--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"client_request_id" uuid NOT NULL,
	"status" "alert_status" DEFAULT 'submitted' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"acknowledged_at" timestamp with time zone,
	"acknowledged_by" integer,
	"review_started_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" integer,
	CONSTRAINT "alerts_visit_id_client_request_id_unique" UNIQUE("visit_id","client_request_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer,
	"visit_id" integer,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" integer,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "call_events" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"public_visit_number" text NOT NULL,
	"room_number" integer NOT NULL,
	"called_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "faq" (
	"id" serial PRIMARY KEY NOT NULL,
	"question_ar" text NOT NULL,
	"question_en" text NOT NULL,
	"answer_ar" text NOT NULL,
	"answer_en" text NOT NULL,
	"category" text NOT NULL,
	"keywords" text[] DEFAULT '{}'::text[] NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feedback" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"rating" integer NOT NULL,
	"category" "feedback_category",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_visit_id_unique" UNIQUE("visit_id"),
	CONSTRAINT "rating_range" CHECK ("feedback"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "hospital_edges" (
	"from_id" text NOT NULL,
	"to_id" text NOT NULL,
	CONSTRAINT "hospital_edges_from_id_to_id_pk" PRIMARY KEY("from_id","to_id")
);
--> statement-breakpoint
CREATE TABLE "hospital_locations" (
	"id" text PRIMARY KEY NOT NULL,
	"location_name_ar" text NOT NULL,
	"location_name_en" text NOT NULL,
	"location_type" "location_type" NOT NULL,
	"map_coordinates" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"notification_type" "notification_type" NOT NULL,
	"message_ar" text NOT NULL,
	"message_en" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "patient_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"expiry" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expiry" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_updates" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_id" integer NOT NULL,
	"previous_status" "visit_status",
	"new_status" "visit_status" NOT NULL,
	"updated_by" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" "user_role" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"id" serial PRIMARY KEY NOT NULL,
	"public_visit_number" text NOT NULL,
	"access_token_hash" text,
	"token_expiry" timestamp with time zone NOT NULL,
	"current_status" "visit_status" DEFAULT 'registered' NOT NULL,
	"staff_assigned_priority" integer,
	"waiting_area" "waiting_area",
	"assigned_room" integer,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"waiting_started_at" timestamp with time zone,
	"called_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visits_public_visit_number_unique" UNIQUE("public_visit_number"),
	CONSTRAINT "visits_access_token_hash_unique" UNIQUE("access_token_hash"),
	CONSTRAINT "priority_range" CHECK ("visits"."staff_assigned_priority" between 1 and 5),
	CONSTRAINT "room_range" CHECK ("visits"."assigned_room" between 1 and 3)
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_acknowledged_by_users_id_fk" FOREIGN KEY ("acknowledged_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "call_events" ADD CONSTRAINT "call_events_called_by_users_id_fk" FOREIGN KEY ("called_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_edges" ADD CONSTRAINT "hospital_edges_from_id_hospital_locations_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."hospital_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hospital_edges" ADD CONSTRAINT "hospital_edges_to_id_hospital_locations_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."hospital_locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patient_sessions" ADD CONSTRAINT "patient_sessions_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_updates" ADD CONSTRAINT "status_updates_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "status_updates" ADD CONSTRAINT "status_updates_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerts_status_index" ON "alerts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "audit_logs_visit_id_index" ON "audit_logs" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "call_events_created_at_index" ON "call_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "call_events_visit_id_index" ON "call_events" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "notifications_visit_id_index" ON "notifications" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "patient_sessions_visit_id_index" ON "patient_sessions" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "status_updates_visit_id_index" ON "status_updates" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "visits_current_status_index" ON "visits" USING btree ("current_status");--> statement-breakpoint
CREATE INDEX "visits_registered_at_index" ON "visits" USING btree ("registered_at");
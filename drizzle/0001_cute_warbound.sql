CREATE TYPE "public"."business_category" AS ENUM('Food & Beverage', 'Retail', 'Services', 'Health & Wellness', 'Beauty & Personal Care', 'Education', 'Automotive', 'Agriculture', 'Technology', 'Others');--> statement-breakpoint
CREATE TYPE "public"."business_status" AS ENUM('Pending', 'Processing', 'Verified', 'Rejected');--> statement-breakpoint
CREATE TYPE "public"."complaint_category" AS ENUM('Noise', 'Sanitation', 'Public Safety', 'Traffic', 'Infrastructure', 'Water/Electricity', 'Domestic', 'Environment', 'Others');--> statement-breakpoint
CREATE TYPE "public"."complaint_priority" AS ENUM('Low', 'Medium', 'High', 'Urgent');--> statement-breakpoint
CREATE TYPE "public"."complaint_status" AS ENUM('Pending', 'In Progress', 'Resolved', 'Dismissed');--> statement-breakpoint
CREATE TYPE "public"."court_reservation_status" AS ENUM('Pending', 'Approved', 'Rejected');--> statement-breakpoint
CREATE TYPE "public"."document_request_status" AS ENUM('Pending', 'Processing', 'Ready for Pickup', 'Claimed', 'Expired', 'Rejected');--> statement-breakpoint
CREATE TYPE "public"."document_request_type" AS ENUM('Barangay Clearance', 'Additional Transactions', 'Certificate of Residency', 'Certificate of No Objection', 'Certificate of Indigency', 'Solo Parent Certification', 'Medical / Lab Assistance');--> statement-breakpoint
CREATE TYPE "public"."news_category" AS ENUM('Announcement', 'Event', 'Emergency');--> statement-breakpoint
CREATE TYPE "public"."news_reaction_type" AS ENUM('like', 'dislike');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('document-request', 'community-hub', 'court-reservation', 'complaint');--> statement-breakpoint
CREATE TYPE "public"."official_section" AS ENUM('barangay', 'sk');--> statement-breakpoint
CREATE TYPE "public"."resident_civil_status" AS ENUM('Single', 'Married', 'Live-in', 'Widowed', 'Annulled', 'Separated');--> statement-breakpoint
CREATE TYPE "public"."resident_sex" AS ENUM('Male', 'Female');--> statement-breakpoint
CREATE TYPE "public"."resident_valid_id_type" AS ENUM('National ID', 'TIN', 'Pag-IBIG', 'Police Clearance', 'NBI Clearance');--> statement-breakpoint
CREATE TYPE "public"."theme_preference" AS ENUM('light', 'dark');--> statement-breakpoint
CREATE TYPE "public"."transparency_category" AS ENUM('Infrastructure', 'Health', 'Education', 'Livelihood', 'Social Welfare', 'Peace and Order', 'Environment', 'Others');--> statement-breakpoint
CREATE TYPE "public"."transparency_reaction_type" AS ENUM('like', 'dislike');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"actorId" varchar(255) NOT NULL,
	"actorRole" varchar(32),
	"action" varchar(32) NOT NULL,
	"entityType" varchar(32) NOT NULL,
	"entityId" varchar(255) NOT NULL,
	"summary" text NOT NULL,
	"changes" json DEFAULT '[]'::json NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "barangay_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"gcashNumber" varchar(20) NOT NULL,
	"clearancePurposeFees" json NOT NULL,
	"additionalTransactionsPurposeFees" json NOT NULL,
	"courtDayRate" integer NOT NULL,
	"courtNightRate" integer NOT NULL,
	"goal" text DEFAULT 'To build a united, safe, and self-reliant Barangay Maduya by improving public services, livelihood, health, and the environment for all residents.' NOT NULL,
	"mission" text DEFAULT 'To deliver responsive, transparent, and inclusive public service that uplifts the lives of every resident of Barangay Maduya.' NOT NULL,
	"vision" text DEFAULT 'A safe, progressive, and God-loving community where every resident thrives through good governance and active participation.' NOT NULL,
	"hotline1" varchar(20) DEFAULT '(046) 412 4977' NOT NULL,
	"hotline2" varchar(20) DEFAULT '(046) 412 7218' NOT NULL,
	"email" varchar(255) DEFAULT 'barangay9maduya@gmail.com' NOT NULL,
	"address" text DEFAULT 'Barangay Hall, Maduya, City of Carmona, Cavite' NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "businesses_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"category" "business_category" NOT NULL,
	"customCategory" varchar(80),
	"contactNumber" varchar(20) NOT NULL,
	"socialMediaLink" varchar(255),
	"operatingHours" json NOT NULL,
	"photos" json DEFAULT '[]'::json NOT NULL,
	"permit" json DEFAULT '[]'::json NOT NULL,
	"location" json,
	"ownerId" varchar(255) NOT NULL,
	"status" "business_status" DEFAULT 'Pending' NOT NULL,
	"handlerId" varchar(255),
	"rejectionReason" text,
	"rejectionAttachments" json DEFAULT '[]'::json NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complaint_followers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "complaint_followers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"complaintId" integer NOT NULL,
	"userId" varchar(255) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "complaints" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "complaints_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"complainantId" varchar(255) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"description" text NOT NULL,
	"location" json NOT NULL,
	"evidence" json DEFAULT '[]'::json NOT NULL,
	"category" "complaint_category" NOT NULL,
	"priority" "complaint_priority" NOT NULL,
	"status" "complaint_status" DEFAULT 'Pending' NOT NULL,
	"handlerId" varchar(255),
	"resolutionMessage" text,
	"resolutionAttachments" json DEFAULT '[]'::json NOT NULL,
	"dismissalReason" text,
	"dismissalAttachments" json DEFAULT '[]'::json NOT NULL,
	"aiInsight" json,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "court_reservations" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "court_reservations_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"requesterId" varchar(255) NOT NULL,
	"date" date NOT NULL,
	"startTime" integer NOT NULL,
	"durationHours" integer NOT NULL,
	"purpose" varchar(255) NOT NULL,
	"totalAmount" numeric(10, 2) NOT NULL,
	"gcashPayment" json DEFAULT '[]'::json NOT NULL,
	"status" "court_reservation_status" DEFAULT 'Pending' NOT NULL,
	"handlerId" varchar(255),
	"rejectionReason" text,
	"rejectionAttachments" json DEFAULT '[]'::json NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_requests" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "document_requests_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"documentType" "document_request_type" NOT NULL,
	"requesterId" varchar(255) NOT NULL,
	"purpose" varchar(255) NOT NULL,
	"otherPurpose" varchar(255),
	"situationDescription" text,
	"paymentReceipt" json DEFAULT '[]'::json NOT NULL,
	"supportingDocuments" json DEFAULT '[]'::json NOT NULL,
	"proofOfEligibility" json DEFAULT '[]'::json NOT NULL,
	"eligibleForFreeCertification" boolean DEFAULT false NOT NULL,
	"receiveVia" varchar(255) NOT NULL,
	"preferredClaimAt" timestamp,
	"status" "document_request_status" DEFAULT 'Pending' NOT NULL,
	"handlerId" varchar(255),
	"readyForPickupAt" timestamp,
	"pickupMessage" text,
	"pickupAttachments" json DEFAULT '[]'::json NOT NULL,
	"rejectionReason" text,
	"rejectionAttachments" json DEFAULT '[]'::json NOT NULL,
	"claimedAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_base_chunks" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "knowledge_base_chunks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"documentId" integer NOT NULL,
	"chunkIndex" integer NOT NULL,
	"content" text NOT NULL,
	"embedding" vector(1536) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knowledge_base_documents" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "knowledge_base_documents_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"fileName" varchar(255) NOT NULL,
	"fileKey" varchar(512) NOT NULL,
	"chunkCount" integer DEFAULT 0 NOT NULL,
	"uploadedBy" varchar(255) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_comments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "news_comments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"newsId" integer NOT NULL,
	"parentId" integer,
	"userId" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_reactions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "news_reactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"newsId" integer NOT NULL,
	"userId" varchar(255) NOT NULL,
	"type" "news_reaction_type" NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "news_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" varchar(255) NOT NULL,
	"category" "news_category" NOT NULL,
	"content" text NOT NULL,
	"media" json DEFAULT '[]'::json NOT NULL,
	"attachments" json DEFAULT '[]'::json NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"authorId" varchar(255) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notifications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userId" varchar(255) NOT NULL,
	"type" "notification_type" NOT NULL,
	"referenceId" integer NOT NULL,
	"status" varchar(64) NOT NULL,
	"message" text NOT NULL,
	"readAt" timestamp,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "officials" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "officials_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"section" "official_section" NOT NULL,
	"name" varchar(255) NOT NULL,
	"position" varchar(255) NOT NULL,
	"photo" json DEFAULT '[]'::json NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "push_subscriptions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"userId" varchar(255) NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rbim_records_staging" (
	"import_id" varchar(36) NOT NULL,
	"row_index" integer NOT NULL,
	"email" text NOT NULL,
	"first_name" text,
	"middle_name" text,
	"last_name" text,
	"name_suffix" text,
	"residential_address" text,
	"date_of_birth" date,
	"sex" text,
	"civil_status" text,
	"sector_code" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "rbim_records_staging_import_id_row_index_pk" PRIMARY KEY("import_id","row_index")
);
--> statement-breakpoint
CREATE TABLE "rbim_records" (
	"email" text NOT NULL,
	"first_name" text,
	"middle_name" text,
	"last_name" text,
	"name_suffix" text,
	"residential_address" text,
	"date_of_birth" date,
	"sex" text,
	"civil_status" text,
	"sector_code" text
);
--> statement-breakpoint
CREATE TABLE "rbim_registry" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"fileKey" varchar(512) NOT NULL,
	"fileName" varchar(255) NOT NULL,
	"uploadedBy" varchar(255) NOT NULL,
	"uploadedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "resident_profiles" (
	"userId" varchar(255) PRIMARY KEY NOT NULL,
	"firstName" varchar(255) NOT NULL,
	"middleName" varchar(255),
	"lastName" varchar(255) NOT NULL,
	"birthdate" date NOT NULL,
	"sex" "resident_sex" NOT NULL,
	"civilStatus" "resident_civil_status" NOT NULL,
	"contactNumber" varchar(20) NOT NULL,
	"address" text NOT NULL,
	"validIdType" "resident_valid_id_type" NOT NULL,
	"validIdFront" json DEFAULT '[]'::json NOT NULL,
	"validIdBack" json DEFAULT '[]'::json NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transparency_project_comments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transparency_project_comments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"projectId" integer NOT NULL,
	"parentId" integer,
	"userId" varchar(255) NOT NULL,
	"content" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transparency_project_reactions" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transparency_project_reactions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"projectId" integer NOT NULL,
	"userId" varchar(255) NOT NULL,
	"type" "transparency_reaction_type" NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transparency_projects" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "transparency_projects_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"title" varchar(255) NOT NULL,
	"category" "transparency_category" NOT NULL,
	"description" text NOT NULL,
	"budget" numeric(12, 2),
	"location" json,
	"media" json DEFAULT '[]'::json NOT NULL,
	"attachments" json DEFAULT '[]'::json NOT NULL,
	"authorId" varchar(255) NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"userId" varchar(255) PRIMARY KEY NOT NULL,
	"theme" "theme_preference" DEFAULT 'light' NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_snapshots" (
	"userId" varchar(255) PRIMARY KEY NOT NULL,
	"fullName" varchar(255) NOT NULL,
	"email" varchar(255) NOT NULL,
	"role" varchar(32),
	"joinedAt" timestamp NOT NULL,
	"updatedAt" timestamp DEFAULT now() NOT NULL,
	"deletedAt" timestamp
);
--> statement-breakpoint
ALTER TABLE "complaint_followers" ADD CONSTRAINT "complaint_followers_complaintId_complaints_id_fk" FOREIGN KEY ("complaintId") REFERENCES "public"."complaints"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knowledge_base_chunks" ADD CONSTRAINT "knowledge_base_chunks_documentId_knowledge_base_documents_id_fk" FOREIGN KEY ("documentId") REFERENCES "public"."knowledge_base_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_comments" ADD CONSTRAINT "news_comments_newsId_news_id_fk" FOREIGN KEY ("newsId") REFERENCES "public"."news"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_comments" ADD CONSTRAINT "news_comments_parentId_news_comments_id_fk" FOREIGN KEY ("parentId") REFERENCES "public"."news_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_reactions" ADD CONSTRAINT "news_reactions_newsId_news_id_fk" FOREIGN KEY ("newsId") REFERENCES "public"."news"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_project_comments" ADD CONSTRAINT "transparency_project_comments_projectId_transparency_projects_id_fk" FOREIGN KEY ("projectId") REFERENCES "public"."transparency_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_project_comments" ADD CONSTRAINT "transparency_project_comments_parentId_transparency_project_comments_id_fk" FOREIGN KEY ("parentId") REFERENCES "public"."transparency_project_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transparency_project_reactions" ADD CONSTRAINT "transparency_project_reactions_projectId_transparency_projects_id_fk" FOREIGN KEY ("projectId") REFERENCES "public"."transparency_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "complaint_followers_complaint_id_user_id_idx" ON "complaint_followers" USING btree ("complaintId","userId");--> statement-breakpoint
CREATE UNIQUE INDEX "news_reactions_news_id_user_id_idx" ON "news_reactions" USING btree ("newsId","userId");--> statement-breakpoint
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications" USING btree ("userId","createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint_idx" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions" USING btree ("userId");--> statement-breakpoint
CREATE INDEX "rbim_records_staging_created_at_idx" ON "rbim_records_staging" USING btree ("createdAt");--> statement-breakpoint
CREATE UNIQUE INDEX "transparency_project_reactions_project_id_user_id_idx" ON "transparency_project_reactions" USING btree ("projectId","userId");
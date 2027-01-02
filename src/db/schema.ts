import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  json,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
  vector,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { MediaItem } from "@/components/file-uploader";
import type { LocationValue } from "@/components/map-picker";
import { VALID_ID_TYPES } from "@/schemas/resident-profile-schema";
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  type ComplaintAiInsight,
} from "@/schemas/complaint-schema";
import { TRANSPARENCY_CATEGORIES } from "@/schemas/transparency-schema";
import { BUSINESS_CATEGORIES, BUSINESS_STATUSES, type OperatingHours } from "@/schemas/business-schema";
import { COURT_RESERVATION_STATUSES } from "@/schemas/court-reservation-schema";
import type { ExcessRefund } from "@/schemas/excess-refund-schema";
import {
  AYUDA_BENEFICIARY_STATUSES,
  AYUDA_PROGRAM_STATUSES,
  AYUDA_RECIPIENTS,
  AYUDA_VERIFICATION_METHODS,
  type AyudaCriteria,
} from "@/schemas/ayuda-schema";
import {
  barangayAddress,
  barangayEmail,
  barangayGoal,
  barangayHotline1,
  barangayHotline2,
  barangayMission,
  barangayVision,
  DEFAULT_GCASH_ACCOUNT_NAME,
} from "@/lib/barangay-data";
import type { ClearancePurposeFees } from "@/schemas/clearance-document-request-schema";
import type { AdditionalTransactionsPurposeFees } from "@/schemas/additional-transactions-document-request-schema";
import { KNOWLEDGE_BASE_EMBEDDING_DIMENSIONS } from "@/features/assistant/context/knowledge-base";
import type { AuditAction, AuditChange, AuditEntityType } from "@/lib/pages/audit-logs";

export const newsCategoryEnum = pgEnum("news_category", ["Announcement", "Event", "Emergency"]);
export const newsReactionTypeEnum = pgEnum("news_reaction_type", ["like", "dislike"]);

export const newsTable = pgTable("news", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: varchar({ length: 255 }).notNull(),
  category: newsCategoryEnum().notNull(),
  content: text().notNull(),
  media: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  attachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  pinned: boolean().notNull().default(false),
  authorId: varchar({ length: 255 }).notNull(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type News = typeof newsTable.$inferSelect;

export const newsReactionsTable = pgTable(
  "news_reactions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    newsId: integer()
      .notNull()
      .references(() => newsTable.id, { onDelete: "cascade" }),
    userId: varchar({ length: 255 }).notNull(),
    type: newsReactionTypeEnum().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [uniqueIndex("news_reactions_news_id_user_id_idx").on(table.newsId, table.userId)]
);

export type NewsReaction = typeof newsReactionsTable.$inferSelect;

export const newsCommentsTable = pgTable("news_comments", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  newsId: integer()
    .notNull()
    .references(() => newsTable.id, { onDelete: "cascade" }),
  parentId: integer().references((): AnyPgColumn => newsCommentsTable.id, { onDelete: "cascade" }),
  userId: varchar({ length: 255 }).notNull(),
  content: text().notNull(),
  createdAt: timestamp().notNull().defaultNow(),
});

export type NewsComment = typeof newsCommentsTable.$inferSelect;

export const residentValidIdTypeEnum = pgEnum("resident_valid_id_type", VALID_ID_TYPES);
export const residentProfileStatusEnum = pgEnum("resident_profile_status", [
  "Verified",
  "Unverified",
  "Deleted",
]);

// The fields of the "Registry of Barangay Inhabitants & Migrants (RBIM)" form, in the form's order. The
// email and mobile number aren't on it: residents are verified by their email, and ayuda and court
// reservations use the number. A verified resident's RBIM record is copied into their profile, so both
// tables share these columns. Checkbox fields that allow several answers hold a comma-separated list.
const rbimFormColumns = {
  region: text("region"),
  province: text("province"),
  householdNumber: text("household_number"),
  familyNumber: text("family_number"),
  cityMunicipality: text("city_municipality"),
  barangay: text("barangay"),
  householdMemberCount: text("number_of_household_members"),
  // Personal information
  philsysCard: text("with_philsys_card"),
  lastName: text("last_name"),
  firstName: text("first_name"),
  middleName: text("middle_name"),
  extensionName: text("extension_name"),
  email: text("email").notNull(),
  mobileNumber: text("mobile_number"),
  relationshipToHouseholdHead: text("relationship_to_household_head"),
  houseNumber: text("house_number"),
  streetName: text("street_name"),
  subdivisionOrPurok: text("subdivision_or_purok"),
  dateOfBirth: date("date_of_birth"),
  birthPlace: text("birth_place"),
  sex: text("sex"),
  registeredVoter: text("registered_voter"),
  civilStatus: text("civil_status"),
  nationality: text("nationality"),
  religion: text("religion"),
  ethnicity: text("ethnicity"),
  sectorCode: text("sector_code"),
  // Education and skills development
  currentlyStudying: text("currently_studying"),
  schoolType: text("school_type"),
  placeOfSchool: text("place_of_school"),
  currentSchoolLevel: text("current_school_level"),
  highestEducationalAttainment: text("highest_educational_attainment"),
  skillsTrainingInterest: text("skills_training_interest"),
  skills: text("skills"),
  // Employment and income
  occupation: text("occupation"),
  placeOfWork: text("place_of_work"),
  workSchedule: text("work_schedule"),
  monthlyIncome: text("monthly_income"),
  incomeSource: text("income_source"),
  workStatus: text("work_status"),
  memberships: text("memberships"),
  // Migration information
  lengthOfStay: text("length_of_stay"),
  residentType: text("resident_type"),
  residenceFiveYearsAgo: text("residence_5_years_ago"),
  residenceSixMonthsAgo: text("residence_6_months_ago"),
  // Only the month and year, e.g. "June 2020".
  dateOfTransfer: text("date_of_transfer"),
  reasonForLeaving: text("reason_for_leaving"),
  reasonForTransferring: text("reason_for_transferring"),
  planToReturn: text("plan_to_return"),
  residenceInFiveYears: text("residence_in_5_years"),
  // Health and family planning
  healthFacilityVisited: text("health_facility_visited"),
  healthVisitReason: text("health_visit_reason"),
  disabilityType: text("disability_type"),
  withPwdId: text("with_pwd_id"),
  pregnancyCount: text("number_of_pregnancies"),
  livingChildrenCount: text("number_of_living_children"),
  familyPlanningMethod: text("family_planning_method"),
  familyPlanningSource: text("family_planning_source"),
  familyPlanningIntention: text("family_planning_intention"),
  // Certification
  dateAccomplished: date("date_accomplished"),
};

export const residentProfilesTable = pgTable("resident_profiles", {
  userId: varchar({ length: 255 }).primaryKey(),
  ...rbimFormColumns,
  validIdType: residentValidIdTypeEnum().notNull(),
  status: residentProfileStatusEnum().notNull().default("Unverified"),
  validIdFront: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  validIdBack: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type ResidentProfile = typeof residentProfilesTable.$inferSelect;

// People without an account whom an admin encoded a submission for. `id` ("walkin_…") goes in the
// submission's requesterId, complainantId or ownerId, in place of a Clerk userId. The details are copied
// from the RBIM each time one is encoded for them, since its records have no id and every upload replaces
// them (see src/lib/walk-ins.ts).
export const walkInResidentsTable = pgTable(
  "walk_in_residents",
  {
    id: varchar({ length: 255 }).primaryKey(),
    // See getPersonKey in src/lib/pages/ayuda.ts.
    personKey: text().notNull(),
    firstName: text().notNull(),
    middleName: text(),
    lastName: text().notNull(),
    extensionName: text(),
    email: text(),
    mobileNumber: text(),
    dateOfBirth: date(),
    sex: text(),
    civilStatus: text(),
    sectorCode: text(),
    address: text().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [uniqueIndex("walk_in_residents_person_key_idx").on(table.personKey)]
);

export type WalkInResident = typeof walkInResidentsTable.$inferSelect;

export const officialSectionEnum = pgEnum("official_section", ["barangay", "sk"]);

export const officialsTable = pgTable("officials", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  section: officialSectionEnum().notNull(),
  name: varchar({ length: 255 }).notNull(),
  position: varchar({ length: 255 }).notNull(),
  photo: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  // Display order within the section, set by dragging in Barangay Settings.
  sortOrder: integer().notNull().default(0),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type Official = typeof officialsTable.$inferSelect;

export const documentRequestTypeEnum = pgEnum("document_request_type", [
  "Barangay Clearance",
  "Additional Transactions",
  "Certificate of Residency",
  "Certificate of No Objection",
  "Certificate of Indigency",
  "Solo Parent Certification",
  "Medical / Lab Assistance",
]);

export const documentRequestStatusEnum = pgEnum("document_request_status", [
  "Pending",
  "Processing",
  "Ready for Pickup",
  "Claimed",
  "Expired",
  "Rejected",
]);

export const documentRequestsTable = pgTable(
  "document_requests",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    documentType: documentRequestTypeEnum().notNull(),
    requesterId: varchar({ length: 255 }).notNull(),
    // The admin who encoded it for a walk-in resident. Null if it was submitted online.
    encodedBy: varchar({ length: 255 }),
    // Only set when a walk-in resident paid in cash. One official receipt can cover several submissions.
    officialReceiptNumber: varchar({ length: 40 }),
    cashAmount: numeric({ precision: 10, scale: 2 }),
    purpose: varchar({ length: 255 }).notNull(),
    otherPurpose: varchar({ length: 255 }),
    situationDescription: text(),
    paymentReceipt: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    // Read from the receipt by the AI. Null without a receipt, and on requests from before it was read.
    paymentReferenceNumber: varchar({ length: 40 }),
    // Problems the AI found on the receipt, for admins only. Empty if it found none, and null if it
    // didn't check (see src/lib/receipt-check.ts).
    receiptIssues: json().$type<string[]>(),
    // The excess of an overpayment that the barangay sent back. The status stays the same.
    excessRefund: json().$type<ExcessRefund>(),
    supportingDocuments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    proofOfEligibility: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    eligibleForFreeCertification: boolean().notNull().default(false),
    receiveVia: varchar({ length: 255 }).notNull(),
    // Only set for "Pickup at Barangay Hall".
    status: documentRequestStatusEnum().notNull().default("Pending"),
    handlerId: varchar({ length: 255 }),
    readyForPickupAt: timestamp(),
    pickupMessage: text(),
    pickupAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    rejectionReason: text(),
    rejectionAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    // Only set while the status is "Claimed".
    claimedAt: timestamp(),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    // A payment can't be used twice. Rejected ones don't count (see findPaymentReferenceUse).
    uniqueIndex("document_requests_payment_reference_number_idx")
      .on(table.paymentReferenceNumber)
      .where(sql`${table.status} <> 'Rejected'`),
  ]
);

export type DocumentRequest =typeof documentRequestsTable.$inferSelect;

export const complaintCategoryEnum = pgEnum("complaint_category", COMPLAINT_CATEGORIES);
export const complaintPriorityEnum = pgEnum("complaint_priority", COMPLAINT_PRIORITIES);
export const complaintStatusEnum = pgEnum("complaint_status", COMPLAINT_STATUSES);

export const complaintsTable = pgTable("complaints", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  complainantId: varchar({ length: 255 }).notNull(),
  // The admin who encoded it for a walk-in resident. Null if it was submitted online.
  encodedBy: varchar({ length: 255 }),
  subject: varchar({ length: 255 }).notNull(),
  description: text().notNull(),
  location: json().$type<LocationValue>().notNull(),
  evidence: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  category: complaintCategoryEnum().notNull(),
  priority: complaintPriorityEnum().notNull(),
  status: complaintStatusEnum().notNull().default("Pending"),
  handlerId: varchar({ length: 255 }),
  resolutionMessage: text(),
  resolutionAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  dismissalReason: text(),
  dismissalAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  aiInsight: json().$type<ComplaintAiInsight | null>(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type Complaint = typeof complaintsTable.$inferSelect;

// Residents who confirmed, while filing, that an existing complaint is the same issue. The
// complaint shows up in their My Complaints (read-only, without the complainant's details) and
// they're notified of its status changes alongside the complainant.
export const complaintFollowersTable = pgTable(
  "complaint_followers",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    complaintId: integer()
      .notNull()
      .references(() => complaintsTable.id, { onDelete: "cascade" }),
    userId: varchar({ length: 255 }).notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("complaint_followers_complaint_id_user_id_idx").on(table.complaintId, table.userId),
  ]
);

export const transparencyCategoryEnum = pgEnum("transparency_category", TRANSPARENCY_CATEGORIES);

export const transparencyProjectsTable = pgTable("transparency_projects", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  title: varchar({ length: 255 }).notNull(),
  category: transparencyCategoryEnum().notNull(),
  description: text().notNull(),
  budget: numeric({ precision: 12, scale: 2 }),
  location: json().$type<LocationValue | null>(),
  media: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  attachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  authorId: varchar({ length: 255 }).notNull(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type TransparencyProject = typeof transparencyProjectsTable.$inferSelect;

export const transparencyReactionTypeEnum = pgEnum("transparency_reaction_type", ["like", "dislike"]);

export const transparencyProjectReactionsTable = pgTable(
  "transparency_project_reactions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    projectId: integer()
      .notNull()
      .references(() => transparencyProjectsTable.id, { onDelete: "cascade" }),
    userId: varchar({ length: 255 }).notNull(),
    type: transparencyReactionTypeEnum().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("transparency_project_reactions_project_id_user_id_idx").on(
      table.projectId,
      table.userId
    ),
  ]
);

export type TransparencyProjectReaction = typeof transparencyProjectReactionsTable.$inferSelect;

export const transparencyProjectCommentsTable = pgTable("transparency_project_comments", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  projectId: integer()
    .notNull()
    .references(() => transparencyProjectsTable.id, { onDelete: "cascade" }),
  parentId: integer().references(
    (): AnyPgColumn => transparencyProjectCommentsTable.id,
    { onDelete: "cascade" }
  ),
  userId: varchar({ length: 255 }).notNull(),
  content: text().notNull(),
  createdAt: timestamp().notNull().defaultNow(),
});

export type TransparencyProjectComment = typeof transparencyProjectCommentsTable.$inferSelect;

export const businessCategoryEnum = pgEnum("business_category", BUSINESS_CATEGORIES);
export const businessStatusEnum = pgEnum("business_status", BUSINESS_STATUSES);

export const businessesTable = pgTable("businesses", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull(),
  description: text().notNull(),
  category: businessCategoryEnum().notNull(),
  customCategory: varchar({ length: 80 }),
  contactNumber: varchar({ length: 20 }).notNull(),
  socialMediaLink: varchar({ length: 255 }),
  operatingHours: json().$type<OperatingHours>().notNull(),
  photos: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  permit: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  location: json().$type<LocationValue | null>(),
  ownerId: varchar({ length: 255 }).notNull(),
  // The admin who encoded it for a walk-in resident. Null if it was submitted online.
  encodedBy: varchar({ length: 255 }),
  status: businessStatusEnum().notNull().default("Pending"),
  handlerId: varchar({ length: 255 }),
  rejectionReason: text(),
  rejectionAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type Business = typeof businessesTable.$inferSelect;

export const courtReservationStatusEnum = pgEnum("court_reservation_status", COURT_RESERVATION_STATUSES);

export const courtReservationsTable = pgTable(
  "court_reservations",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    requesterId: varchar({ length: 255 }).notNull(),
    // The admin who encoded it for a walk-in resident. Null if it was submitted online.
    encodedBy: varchar({ length: 255 }),
    // Only set when a walk-in resident paid in cash. One official receipt can cover several submissions.
    officialReceiptNumber: varchar({ length: 40 }),
    cashAmount: numeric({ precision: 10, scale: 2 }),
    date: date().notNull(),
    // Minutes after midnight (0-1439); the reservation runs for `durationHours` whole hours
    // from there and must end by 10:00 PM (see src/lib/court-reservations.ts).
    startTime: integer().notNull(),
    durationHours: integer().notNull(),
    purpose: varchar({ length: 255 }).notNull(),
    totalAmount: numeric({ precision: 10, scale: 2 }).notNull(),
    gcashPayment: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    // Read from the receipt by the AI. Null for admins, who don't pay, and on reservations from before it was read.
    paymentReferenceNumber: varchar({ length: 40 }),
    // Problems the AI found on the receipt, for admins only. Empty if it found none, and null if it
    // didn't check (see src/lib/receipt-check.ts).
    receiptIssues: json().$type<string[]>(),
    // The excess of an overpayment that the barangay sent back. The status stays the same.
    excessRefund: json().$type<ExcessRefund>(),
    // Pending ones become Expired when their date passes (see the expire-court-reservations cron route).
    // An Expired one that was paid waits for an admin to refund it.
    status: courtReservationStatusEnum().notNull().default("Pending"),
    handlerId: varchar({ length: 255 }),
    rejectionReason: text(),
    rejectionAttachments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    refundNote: text(),
    refundReceipt: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    // A payment can't be used twice. Rejected ones don't count (see findPaymentReferenceUse).
    uniqueIndex("court_reservations_payment_reference_number_idx")
      .on(table.paymentReferenceNumber)
      .where(sql`${table.status} <> 'Rejected'`),
  ]
);

export type CourtReservation = typeof courtReservationsTable.$inferSelect;

export const ayudaProgramStatusEnum = pgEnum("ayuda_program_status", AYUDA_PROGRAM_STATUSES);
export const ayudaBeneficiaryStatusEnum = pgEnum("ayuda_beneficiary_status", AYUDA_BENEFICIARY_STATUSES);
export const ayudaRecipientEnum = pgEnum("ayuda_recipient", AYUDA_RECIPIENTS);
export const ayudaVerificationMethodEnum = pgEnum("ayuda_verification_method", AYUDA_VERIFICATION_METHODS);

// One distribution of assistance (ayuda). The schedule can be blank only while it's a Draft.
export const ayudaProgramsTable = pgTable("ayuda_programs", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: varchar({ length: 255 }).notNull(),
  // What each stub is for, e.g. "5 kg of rice".
  assistance: varchar({ length: 255 }).notNull(),
  description: text().notNull().default(""),
  // The filters last used to list people from the RBIM.
  criteria: json().$type<AyudaCriteria>(),
  givenTo: ayudaRecipientEnum().notNull().default("Person"),
  distributionDate: date(),
  // 24-hour "HH:MM".
  startTime: varchar({ length: 5 }),
  endTime: varchar({ length: 5 }),
  venue: varchar({ length: 255 }),
  // The venue on the map. Blank when there's no single place, such as a house-to-house distribution.
  location: json().$type<LocationValue | null>(),
  claimDeadline: date(),
  status: ayudaProgramStatusEnum().notNull().default("Draft"),
  cancellationReason: text(),
  // The last stub number given out. Numbers are never used again, even after a stub is cancelled.
  lastStubNumber: integer().notNull().default(0),
  authorId: varchar({ length: 255 }).notNull(),
  createdAt: timestamp().notNull().defaultNow(),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type AyudaProgram = typeof ayudaProgramsTable.$inferSelect;

// Someone in the same household or family as the person listed.
export type AyudaMember = {
  name: string;
  personKey: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string | null;
  relationship: string | null;
  mobileNumber: string | null;
  email: string;
};

// A program's masterlist, with one row for each stub. For a household or family, the row is its head
// and the rest are in `members`. The details are copied from the RBIM when the person is listed, since
// every RBIM upload replaces its records, and this has to stay as it was for auditing. A resident's
// account is found by email and name (see src/lib/ayuda.ts), so there's no userId here.
export const ayudaBeneficiariesTable = pgTable(
  "ayuda_beneficiaries",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    programId: integer()
      .notNull()
      .references(() => ayudaProgramsTable.id, { onDelete: "cascade" }),
    // Keeps a person from being listed twice (see getPersonKey in src/lib/pages/ayuda.ts).
    personKey: text().notNull(),
    lastName: text().notNull(),
    firstName: text().notNull(),
    middleName: text(),
    extensionName: text(),
    dateOfBirth: date(),
    address: text().notNull(),
    purok: text(),
    householdNumber: text(),
    familyNumber: text(),
    // Keeps a household or family from being listed twice (see getGroupKey). Null for a person, or
    // without the numbers in the RBIM.
    groupKey: text(),
    members: json().$type<AyudaMember[]>().notNull().default([]),
    sectorCode: text(),
    mobileNumber: text(),
    email: text(),
    status: ayudaBeneficiaryStatusEnum().notNull().default("Unclaimed"),
    removalReason: text(),
    // Null until the program is published, and while the person is removed.
    stubNumber: integer(),
    // Cancelled stubs: lost ones that were reissued, and those of removed people.
    previousStubNumbers: json().$type<number[]>().notNull().default([]),
    // The rest is only set while the status is "Claimed".
    claimedAt: timestamp(),
    releasedBy: varchar({ length: 255 }),
    verificationMethod: ayudaVerificationMethodEnum(),
    verificationNote: text(),
    // Only set when a listed member claimed.
    claimedByMember: varchar({ length: 255 }),
    // Only set when someone outside the list claimed for the beneficiary.
    representativeName: varchar({ length: 255 }),
    representativeReason: text(),
    approvedBy: varchar({ length: 255 }),
    authorizationDocuments: json().$type<Omit<MediaItem, "file">[]>().notNull().default([]),
    createdAt: timestamp().notNull().defaultNow(),
    updatedAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ayuda_beneficiaries_program_id_person_key_idx").on(table.programId, table.personKey),
    uniqueIndex("ayuda_beneficiaries_program_id_group_key_idx").on(table.programId, table.groupKey),
    uniqueIndex("ayuda_beneficiaries_program_id_stub_number_idx").on(table.programId, table.stubNumber),
  ]
);

export type AyudaBeneficiary = typeof ayudaBeneficiariesTable.$inferSelect;

export const notificationTypeEnum = pgEnum("notification_type", [
  "document-request",
  "community-hub",
  "court-reservation",
  "complaint",
  "ayuda",
]);

// Sent to a resident when an admin changes the status of one of their submissions or deletes
// it (see notifyStatusChange and notifyDeletion in src/lib/notify.ts). `referenceId` is the id
// of the row in the table matching `type`; it has no FK since it points at one of several
// tables, and a deleted submission's notifications are kept. For "ayuda" it's the program's id. `message` and `status` are
// snapshots taken when the notification was sent (`status` is "Deleted" for a deletion).
export const notificationsTable = pgTable(
  "notifications",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: varchar({ length: 255 }).notNull(),
    type: notificationTypeEnum().notNull(),
    referenceId: integer().notNull(),
    status: varchar({ length: 64 }).notNull(),
    message: text().notNull(),
    readAt: timestamp(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [index("notifications_user_id_created_at_idx").on(table.userId, table.createdAt)]
);

export type Notification = typeof notificationsTable.$inferSelect;

// A browser that turned on phone notifications, so each notification is also sent to it as a
// Web Push (sendPushNotifications in src/lib/push.ts). `endpoint` is the push service URL that
// identifies the browser, and `p256dh`/`auth` are the keys the payload is encrypted with. A
// browser belongs to the user who last opened the portal in it (PushSubscriptionSync), so a
// shared phone gets only the current user's notifications. The row is deleted when the push
// service says the subscription is gone.
export const pushSubscriptionsTable = pgTable(
  "push_subscriptions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: varchar({ length: 255 }).notNull(),
    endpoint: text().notNull(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("push_subscriptions_endpoint_idx").on(table.endpoint),
    index("push_subscriptions_user_id_idx").on(table.userId),
  ]
);

// Mirror of Clerk users, kept in sync via the `user.created`/`user.updated` webhooks
// so a last-known snapshot is available when `user.deleted` fires (Clerk's delete
// webhook payload only contains the user id, nothing else). `deletedAt` is the
// status: null for live users, set when the user is deleted from Clerk.
export const userSnapshotsTable = pgTable("user_snapshots", {
  userId: varchar({ length: 255 }).primaryKey(),
  fullName: varchar({ length: 255 }).notNull(),
  email: varchar({ length: 255 }).notNull(),
  role: varchar({ length: 32 }),
  joinedAt: timestamp().notNull(),
  updatedAt: timestamp().notNull().defaultNow(),
  deletedAt: timestamp(),
});

export type UserSnapshot = typeof userSnapshotsTable.$inferSelect;

// The AI assistant's RAG knowledge base: one row per PDF admins upload in Barangay Settings
// (src/actions/knowledge-base.ts). The chat searches every document's chunks together, and
// deleting a document deletes its chunks (cascade).
export const knowledgeBaseDocumentsTable = pgTable("knowledge_base_documents", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  fileName: varchar({ length: 255 }).notNull(),
  fileKey: varchar({ length: 512 }).notNull(),
  chunkCount: integer().notNull().default(0),
  uploadedBy: varchar({ length: 255 }).notNull(),
  createdAt: timestamp().notNull().defaultNow(),
});

export type KnowledgeBaseDocument = typeof knowledgeBaseDocumentsTable.$inferSelect;

// Chunked text + pgvector embedding per document. Similarity is ranked in Postgres via
// drizzle-orm's cosineDistance() (see src/app/api/chat/route.ts) rather than in memory.
export const knowledgeBaseChunksTable = pgTable("knowledge_base_chunks", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  documentId: integer()
    .notNull()
    .references(() => knowledgeBaseDocumentsTable.id, { onDelete: "cascade" }),
  chunkIndex: integer().notNull(),
  content: text().notNull(),
  embedding: vector({ dimensions: KNOWLEDGE_BASE_EMBEDDING_DIMENSIONS }).notNull(),
  createdAt: timestamp().notNull().defaultNow(),
});

export type KnowledgeBaseChunk = typeof knowledgeBaseChunksTable.$inferSelect;

// Singleton row (id is always 1) holding admin-editable barangay-wide config, e.g. the
// GCash number and per-purpose clearance fees shown on resident-facing request forms.
export const barangaySettingsTable = pgTable("barangay_settings", {
  id: integer().primaryKey().default(1),
  gcashNumber: varchar({ length: 20 }).notNull(),
  gcashAccountName: varchar({ length: 100 }).notNull().default(DEFAULT_GCASH_ACCOUNT_NAME),
  clearancePurposeFees: json().$type<ClearancePurposeFees>().notNull(),
  additionalTransactionsPurposeFees: json().$type<AdditionalTransactionsPurposeFees>().notNull(),
  courtDayRate: integer().notNull(),
  courtNightRate: integer().notNull(),
  goal: text().notNull().default(barangayGoal),
  mission: text().notNull().default(barangayMission),
  vision: text().notNull().default(barangayVision),
  hotline1: varchar({ length: 20 }).notNull().default(barangayHotline1),
  // Empty when the barangay has only one hotline.
  hotline2: varchar({ length: 20 }).notNull().default(barangayHotline2),
  email: varchar({ length: 255 }).notNull().default(barangayEmail),
  address: text().notNull().default(barangayAddress),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type BarangaySettings = typeof barangaySettingsTable.$inferSelect;

// Singleton row (id is always 1) holding the current RBIM registry and its upload metadata.
export const rbimRegistryTable = pgTable("rbim_registry", {
  id: integer().primaryKey().default(1),
  fileKey: varchar({ length: 512 }).notNull(),
  fileName: varchar({ length: 255 }).notNull(),
  uploadedBy: varchar({ length: 255 }).notNull(),
  uploadedAt: timestamp().notNull().defaultNow(),
});

export const rbimRecordsTable = pgTable("rbim_records", rbimFormColumns);

export type NewRBIMRecord = typeof rbimRecordsTable.$inferInsert;

export const themePreferenceEnum = pgEnum("theme_preference", ["light", "dark"]);

// Per-user portal settings keyed by Clerk userId. The theme is also kept in localStorage
// by next-themes; this row lets it follow the user across devices (see ThemePreferenceSync).
export const userPreferencesTable = pgTable("user_preferences", {
  userId: varchar({ length: 255 }).primaryKey(),
  theme: themePreferenceEnum().notNull().default("light"),
  updatedAt: timestamp().notNull().defaultNow(),
});

export type UserPreferences = typeof userPreferencesTable.$inferSelect;
export type ThemePreference = UserPreferences["theme"];

// Who changed what, written by logAudit (src/lib/audit.ts) after an admin's action and shown on
// the super admins' Audit Logs page. Entries are never edited or deleted, not with their record
// and not by deleteAllUserData, so `entityId` has no FK. `summary` and `changes` are snapshots
// taken when the action happened. `action` and `entityType` are plain varchar rather than enums
// so that logging a new kind of action doesn't need a DB change.
export const auditLogsTable = pgTable(
  "audit_logs",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    actorId: varchar({ length: 255 }).notNull(),
    // The actor's role at the time of the action.
    actorRole: varchar({ length: 32 }),
    action: varchar({ length: 32 }).$type<AuditAction>().notNull(),
    entityType: varchar({ length: 32 }).$type<AuditEntityType>().notNull(),
    // The record's id, or the Clerk userId for "user".
    entityId: varchar({ length: 255 }).notNull(),
    summary: text().notNull(),
    changes: json().$type<AuditChange[]>().notNull().default([]),
    createdAt: timestamp().notNull().defaultNow(),
  },
  (table) => [index("audit_logs_created_at_idx").on(table.createdAt)]
);

export type AuditLog = typeof auditLogsTable.$inferSelect;

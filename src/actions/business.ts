"use server";

import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, like, lte, ne, or, sql, type SQL } from "drizzle-orm";
import { getAuthRole, requireAdmin, requireSubmitter } from "@/lib/auth";
import { notifyDeletion, notifyStatusChange } from "@/lib/notify";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { getAuditChanges, logAudit } from "@/lib/audit";
import { censorFields } from "@/lib/profanity";
import { formatReferenceNumber, referenceNumberSearchPattern } from "@/lib/pages/business";
import {
  buildReviewQueue,
  CHANGED_WHILE_SAVING_ERROR,
  getChangedSinceSeenError,
  type ReviewQueue,
} from "@/lib/review-queue";
import { db } from "@/db/config";
import { businessesTable, type Business } from "@/db/schema";
import { assertOwnUploads, deleteStoredFiles } from "@/lib/submission-files";
import { resolveWalkInAuthor, WALK_IN_NOT_FOUND_ERROR } from "@/lib/walk-ins";
import { getBusinessFormSchema, type BusinessFormValues } from "@/schemas/business-schema";
import { getWalkInStatusError, type WalkInStatus } from "@/schemas/walk-in-schema";
import type { MediaItem } from "@/components/file-uploader";

type CreateBusinessInput = Omit<BusinessFormValues, "photos" | "permit"> & {
  photos: Omit<MediaItem, "file">[];
  permit: Omit<MediaItem, "file">[];
};

export async function createBusiness(input: CreateBusinessInput) {
  const { userId, isAdmin } = await requireSubmitter();
  // Admins add one with encodeBusiness, which records who owns it.
  if (isAdmin) throw new Error("Forbidden");
  await insertBusiness(input, userId, { ownerId: userId });
}

// Saves a business for a resident who came to the barangay hall, chosen from the RBIM by their
// key (see getPersonKey).
export async function encodeBusiness(
  personKey: string,
  input: CreateBusinessInput,
  walkInStatus: WalkInStatus<"business">
) {
  const userId = await requireAdmin();
  const statusError = getWalkInStatusError("business", walkInStatus);
  if (statusError) return { error: statusError };
  const { status, message } = censorFields(walkInStatus, ["message"]);
  const author = await resolveWalkInAuthor(personKey);
  if (!author) return { error: WALK_IN_NOT_FOUND_ERROR };

  const { id, name } = await insertBusiness(input, userId, {
    ownerId: author.id,
    encodedBy: userId,
    status,
    handlerId: status === "Pending" ? null : userId,
    rejectionReason: status === "Rejected" ? message : null,
  });
  await logAudit({
    action: "created",
    entityType: "business",
    entityId: id,
    summary: `Encoded ${formatReferenceNumber(id)} "${name}" as ${status} for walk-in resident ${author.name}`,
  });
}

// `uploaderId` is who uploaded the files.
async function insertBusiness(
  input: CreateBusinessInput,
  uploaderId: string,
  owner: Pick<typeof businessesTable.$inferInsert, "ownerId" | "encodedBy" | "status" | "handlerId" | "rejectionReason">
) {
  const { photos = [], permit, ...data } = getBusinessFormSchema(!!owner.encodedBy).parse(
    censorFields(input, ["name", "description", "customCategory"])
  );
  assertOwnUploads(photos, "community-hub/photos", uploaderId);
  assertOwnUploads(permit, "community-hub/permits", uploaderId);

  const [created] = await db.insert(businessesTable).values({
    name: data.name,
    description: data.description,
    category: data.category,
    customCategory: data.category === "Others" ? data.customCategory?.trim() || null : null,
    contactNumber: data.contactNumber,
    socialMediaLink: data.socialMediaLink || null,
    operatingHours: data.operatingHours,
    photos,
    permit,
    location: data.location || null,
    ...owner,
  }).returning({ id: businessesTable.id, name: businessesTable.name });
  return created;
}

export type BusinessWithOwner = Business & {
  ownerName: string;
  ownerEmail: string;
  handlerName: string | null;
  encoderName: string | null;
};

const BUSINESSES_PAGE_SIZE = 20;

export type BusinessesPage = {
  items: BusinessWithOwner[];
  nextOffset: number | null;
};

async function fetchBusinessesPage(
  conditions: Parameters<typeof and>,
  offset: number,
  orderFn: typeof asc | typeof desc = desc,
  // Rows matching this condition sort ahead of the rest (e.g. the viewer's own businesses).
  pinFirst?: SQL
): Promise<BusinessesPage> {
  const businesses = await db
    .select()
    .from(businessesTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      ...(pinFirst ? [desc(pinFirst)] : []),
      orderFn(businessesTable.createdAt),
      orderFn(businessesTable.id)
    )
    .limit(BUSINESSES_PAGE_SIZE)
    .offset(offset);

  if (businesses.length === 0) return { items: [], nextOffset: null };

  // Owner/handler display info lives in Clerk, not the DB, so batch-fetch and join in memory.
  const uniqueOwnerIds = [...new Set(businesses.map((b) => b.ownerId))];
  const uniqueHandlerIds = [...new Set(businesses.map((b) => b.handlerId).filter((id) => id !== null))];
  const encoderIds = businesses.flatMap((b) => b.encodedBy ?? []);
  const displayMap = await getUserDisplayInfoMap([...uniqueOwnerIds, ...uniqueHandlerIds, ...encoderIds]);

  return {
    items: businesses.map((business) => {
      const info = displayMap.get(business.ownerId)!;
      const handlerName = business.handlerId
        ? displayMap.get(business.handlerId)!.fullName
        : null;
      return {
        ...business,
        ownerName: info.fullName,
        ownerEmail: info.email,
        handlerName,
        encoderName: business.encodedBy ? displayMap.get(business.encodedBy)!.fullName : null,
      };
    }),
    nextOffset: businesses.length < BUSINESSES_PAGE_SIZE ? null : offset + businesses.length,
  };
}

// Residents see each other's verified businesses, but not what only the owner and the barangay need.
function hideOwnerDetails(business: BusinessWithOwner): BusinessWithOwner {
  return {
    ...business,
    ownerEmail: "",
    permit: [],
    handlerId: null,
    handlerName: null,
    encodedBy: null,
    encoderName: null,
    rejectionReason: null,
    rejectionAttachments: [],
  };
}

export async function getBusinesses({
  offset = 0,
  search,
  categories,
  statuses,
  dateFrom,
  dateTo,
  sortOrder = "newest",
  handledByMe = false,
  ownedByMe = false,
}: {
  offset?: number;
  search?: string;
  categories?: Business["category"][];
  statuses?: (Business["status"] | "unverified")[];
  dateFrom?: string;
  dateTo?: string;
  sortOrder?: "newest" | "oldest";
  handledByMe?: boolean;
  ownedByMe?: boolean;
} = {}): Promise<BusinessesPage> {
  const adminId = await requireAdmin();

  const conditions = [];

  if (handledByMe) {
    conditions.push(eq(businessesTable.handlerId, adminId));
  }
  if (ownedByMe) {
    conditions.push(eq(businessesTable.ownerId, adminId));
  }

  if (categories?.length) {
    conditions.push(inArray(businessesTable.category, categories));
  }
  if (statuses?.length) {
    if (statuses.includes("unverified")) {
      if (!statuses.includes("Verified")) {
        conditions.push(ne(businessesTable.status, "Verified"));
      }
    } else {
      const selectedStatuses = statuses.filter(
        (status): status is Business["status"] => status !== "unverified"
      );
      if (selectedStatuses.length) {
        conditions.push(inArray(businessesTable.status, selectedStatuses));
      }
    }
  }
  if (dateFrom) {
    conditions.push(gte(businessesTable.createdAt, new Date(`${dateFrom}T00:00:00+08:00`)));
  }
  if (dateTo) {
    conditions.push(lte(businessesTable.createdAt, new Date(`${dateTo}T23:59:59.999+08:00`)));
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    // A reference number matches its business's id.
    const referencePattern = referenceNumberSearchPattern(trimmedSearch);
    const nameMatch = ilike(businessesTable.name, `%${trimmedSearch}%`);

    conditions.push(
      referencePattern === null
        ? nameMatch
        : or(nameMatch, like(sql`${businessesTable.id}::text`, referencePattern))!
    );
  }

  const orderFn = sortOrder === "oldest" ? asc : desc;

  return fetchBusinessesPage(conditions, offset, orderFn);
}

export async function getBusinessesByUser(
  userId: string,
  { offset = 0 }: { offset?: number } = {}
): Promise<BusinessesPage> {
  const { userId: authUserId, isAdmin } = await getAuthRole();
  if (!authUserId) throw new Error("Unauthorized");
  if (authUserId !== userId && !isAdmin) throw new Error("Forbidden");

  return fetchBusinessesPage([eq(businessesTable.ownerId, userId)], offset);
}

// Backs the `?view=<id>` deep link: the admin page's (e.g. from the home page's Needs Attention
// queue) and the resident page's (from a notification), so residents only get their own.
export async function getBusinessById(id: number): Promise<BusinessWithOwner | null> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const conditions = [eq(businessesTable.id, id)];
  if (!isAdmin) conditions.push(eq(businessesTable.ownerId, userId));

  const { items } = await fetchBusinessesPage(conditions, 0);
  return items[0] ?? null;
}

// Backs the `?business=<id>` link (the AI assistant's business buttons), which opens a business's
// details. Anyone signed in can see the same businesses as in the Community Hub list: verified
// ones and their own. Admins see any.
export async function getVerifiedBusinessById(id: number): Promise<BusinessWithOwner | null> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const conditions = [eq(businessesTable.id, id)];
  if (!isAdmin) conditions.push(or(eq(businessesTable.ownerId, userId), eq(businessesTable.status, "Verified"))!);

  const { items } = await fetchBusinessesPage(conditions, 0);
  const business = items[0];
  if (!business) return null;
  return isAdmin || business.ownerId === userId ? business : hideOwnerDetails(business);
}

export async function getVerifiedBusinesses({
  offset = 0,
  search,
  category,
  ownedByMe = false,
}: {
  offset?: number;
  search?: string;
  category?: Business["category"] | "all";
  ownedByMe?: boolean;
} = {}): Promise<BusinessesPage> {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  // Residents can see their own businesses in any status (the card badges unverified ones),
  // pinned to the top of the list; everyone else's are only listed once verified.
  const isOwn = eq(businessesTable.ownerId, userId);
  const conditions = [ownedByMe ? isOwn : or(isOwn, eq(businessesTable.status, "Verified"))];

  if (category && category !== "all") {
    conditions.push(eq(businessesTable.category, category));
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    conditions.push(ilike(businessesTable.name, `%${trimmedSearch}%`));
  }

  const page = await fetchBusinessesPage(conditions, offset, desc, isOwn);
  if (isAdmin) return page;
  return {
    ...page,
    items: page.items.map((business) => (business.ownerId === userId ? business : hideOwnerDetails(business))),
  };
}

// Backs the admin page's banner and stat cards. An admin's queue has every Pending business, and
// only the Processing ones they're handling, oldest first.
export async function getBusinessQueue(seenIds: number[] = []): Promise<ReviewQueue<BusinessWithOwner>> {
  const adminId = await requireAdmin();

  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(businessesTable),
    db
      .select({ id: businessesTable.id, status: businessesTable.status })
      .from(businessesTable)
      .where(
        or(
          eq(businessesTable.status, "Pending"),
          and(
            eq(businessesTable.status, "Processing"),
            // Without a handler, theirs is no longer an admin (see releaseSubmissions).
            or(eq(businessesTable.handlerId, adminId), isNull(businessesTable.handlerId))
          )
        )
      )
      .orderBy(businessesTable.createdAt, businessesTable.id),
  ]);

  return buildReviewQueue({ total, rows, seenIds, getById: getBusinessById });
}

export type BusinessRejectionDetails = {
  reason: string;
  attachments?: Omit<MediaItem, "file">[];
};

// Messages the admin should read are returned as `{ error }` instead of thrown (see createCourtReservation).
export async function setBusinessStatus(
  id: number,
  status: Business["status"],
  details?: BusinessRejectionDetails,
  // The `updatedAt` of the business the admin was looking at, to refuse the change if someone else
  // changed it since.
  seenUpdatedAt?: Date
) {
  const handlerId = await requireAdmin();
  details = details && censorFields(details, ["reason"]);

  const [existing] = await db.select().from(businessesTable).where(eq(businessesTable.id, id));
  if (!existing) return { error: "This business was deleted, so its status can't be changed." };
  const changedError = getChangedSinceSeenError("business", existing, seenUpdatedAt);
  if (changedError) return { error: changedError };
  if (existing.status === status) return;

  const [updated] = await db
    .update(businessesTable)
    .set({
      status,
      handlerId: status === "Pending" ? null : handlerId,
      ...(status === "Rejected"
        ? details
          ? { rejectionReason: details.reason, rejectionAttachments: details.attachments ?? [] }
          : {}
        : { rejectionReason: null, rejectionAttachments: [] }),
      updatedAt: new Date(),
    })
    .where(and(eq(businessesTable.id, id), eq(businessesTable.status, existing.status)))
    .returning({ id: businessesTable.id });
  if (!updated) return { error: CHANGED_WHILE_SAVING_ERROR };

  await notifyStatusChange({
    userId: existing.ownerId,
    actorId: handlerId,
    type: "community-hub",
    referenceId: id,
    subject: `business "${existing.name}"`,
    previousStatus: existing.status,
    status,
  });

  await logAudit({
    action: "status-changed",
    entityType: "business",
    entityId: id,
    summary: `Changed ${formatReferenceNumber(id)} "${existing.name}" from ${existing.status} to ${status}`,
    changes: details ? [{ label: "Message", from: null, to: details.reason }] : [],
  });
}

// The fields an admin's edit is logged with. Photos, the permit, the hours and the location aren't compared.
const BUSINESS_AUDIT_LABELS = {
  name: "Name",
  description: "Description",
  category: "Category",
  customCategory: "Custom Category",
  contactNumber: "Contact Number",
  socialMediaLink: "Social Media Link",
};

// Returns the business, the user and whether they're an admin, whose changes are logged.
async function requireBusinessOwnerOrAdmin(id: number) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const [business] = await db.select().from(businessesTable).where(eq(businessesTable.id, id));
  if (!business) throw new Error("Business not found");
  if (business.ownerId !== userId && !isAdmin) throw new Error("Forbidden");

  return { business, userId, isAdmin };
}

export async function updateBusiness(id: number, input: CreateBusinessInput) {
  await requireSubmitter();
  const { business, userId, isAdmin } = await requireBusinessOwnerOrAdmin(id);
  const { photos = [], permit, ...data } = getBusinessFormSchema(!!business.encodedBy).parse(
    censorFields(input, ["name", "description", "customCategory"])
  );
  assertOwnUploads(photos, "community-hub/photos", userId, business.photos);
  assertOwnUploads(permit, "community-hub/permits", userId, business.permit);

  await db
    .update(businessesTable)
    .set({
      name: data.name,
      description: data.description,
      category: data.category,
      customCategory: data.category === "Others" ? data.customCategory?.trim() || null : null,
      contactNumber: data.contactNumber,
      socialMediaLink: data.socialMediaLink || null,
      operatingHours: data.operatingHours,
      photos,
      permit,
      location: data.location || null,
      // A resident's edit is a resubmission: it goes back to Pending for review, and its submission
      // date becomes now so it's listed first in the admin's newest-first list.
      ...(isAdmin
        ? {}
        : {
            status: "Pending" as const,
            handlerId: null,
            rejectionReason: null,
            rejectionAttachments: [],
            createdAt: new Date(),
          }),
      updatedAt: new Date(),
    })
    .where(eq(businessesTable.id, id));

  // The barangay's files, which the owner can't delete from the browser.
  if (!isAdmin) await deleteStoredFiles(business.rejectionAttachments);

  if (isAdmin) {
    await logAudit({
      action: "updated",
      entityType: "business",
      entityId: id,
      summary: `Edited ${formatReferenceNumber(id)} "${data.name}"`,
      changes: getAuditChanges(
        business,
        {
          ...data,
          customCategory: data.category === "Others" ? data.customCategory?.trim() || null : null,
        },
        BUSINESS_AUDIT_LABELS
      ),
    });
  }
}

export async function deleteBusiness(id: number) {
  const { business, userId, isAdmin } = await requireBusinessOwnerOrAdmin(id);

  await db.delete(businessesTable).where(eq(businessesTable.id, id));
  // The barangay's files, which the owner can't delete from the browser.
  await deleteStoredFiles(business.rejectionAttachments);
  await notifyDeletion({
    userId: business.ownerId,
    actorId: userId,
    type: "community-hub",
    referenceId: id,
    subject: `business "${business.name}"`,
  });

  if (isAdmin) {
    const owner = await getUserDisplayInfo(business.ownerId);
    await logAudit({
      action: "deleted",
      entityType: "business",
      entityId: id,
      summary: `Deleted ${formatReferenceNumber(id)} "${business.name}" (${business.status}) owned by ${owner.fullName}`,
      changes: getAuditChanges(business, {}, BUSINESS_AUDIT_LABELS),
    });
  }
}

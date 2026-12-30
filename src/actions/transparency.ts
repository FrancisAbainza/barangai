"use server";

import { auth } from "@clerk/nextjs/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getAuthRole, requireAdmin, requireVerified } from "@/lib/auth";
import { COMMENT_MAX_LENGTH } from "@/lib/comments";
import { getAuditChanges, logAudit } from "@/lib/audit";
import { censorFields, censorProfanity } from "@/lib/profanity";
import { getUserDisplayInfo, getUserDisplayInfoMap } from "@/lib/clerk-users";
import { db } from "@/db/config";
import {
  transparencyProjectCommentsTable,
  transparencyProjectReactionsTable,
  transparencyProjectsTable,
  type TransparencyProject,
  type TransparencyProjectComment,
} from "@/db/schema";
import type { TransparencyProjectFormValues } from "@/schemas/transparency-schema";
import type { MediaItem } from "@/components/file-uploader";

type CreateTransparencyProjectInput = Omit<TransparencyProjectFormValues, "media" | "attachments"> & {
  media: Omit<MediaItem, "file">[];
  attachments: Omit<MediaItem, "file">[];
};

export type TransparencyProjectWithAuthor = TransparencyProject & {
  authorName: string;
  authorImageUrl: string;
  authorRole: string;
  likeCount: number;
  dislikeCount: number;
  userReaction: "like" | "dislike" | null;
  commentCount: number;
};

export type TransparencyProjectCommentWithAuthor = TransparencyProjectComment & {
  authorName: string;
  authorImageUrl: string;
};

// The fields a project's audit log entries keep. The location, media and attachments aren't compared.
const TRANSPARENCY_AUDIT_LABELS = {
  title: "Title",
  category: "Category",
  description: "Description",
  budget: "Budget",
};

// The budget as the numeric column returns it ("1500.00"), so an unchanged one compares equal.
function toAuditValues(data: CreateTransparencyProjectInput) {
  return { ...data, budget: data.budget?.toFixed(2) };
}

export async function createTransparencyProject(data: CreateTransparencyProjectInput) {
  const authorId = await requireAdmin();
  data = censorFields(data, ["title", "description"]);

  const [project] = await db
    .insert(transparencyProjectsTable)
    .values({
      title: data.title,
      category: data.category,
      description: data.description,
      budget: data.budget !== undefined ? data.budget.toString() : null,
      location: data.location || null,
      media: data.media,
      attachments: data.attachments,
      authorId,
    })
    .returning({ id: transparencyProjectsTable.id });

  await logAudit({
    action: "created",
    entityType: "transparency-project",
    entityId: project.id,
    summary: `Posted project "${data.title}"`,
    changes: getAuditChanges({}, toAuditValues(data), TRANSPARENCY_AUDIT_LABELS),
  });
}

export async function updateTransparencyProject(id: number, data: CreateTransparencyProjectInput) {
  const { userId, isAdmin, isSuperAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  // An author who is no longer an admin can't change their old posts.
  if (!isAdmin) throw new Error("Forbidden");

  const [existing] = await db
    .select()
    .from(transparencyProjectsTable)
    .where(eq(transparencyProjectsTable.id, id));
  if (!existing) throw new Error("Project not found");
  if (existing.authorId !== userId && !isSuperAdmin) throw new Error("Forbidden");
  data = censorFields(data, ["title", "description"]);

  await db
    .update(transparencyProjectsTable)
    .set({
      title: data.title,
      category: data.category,
      description: data.description,
      budget: data.budget !== undefined ? data.budget.toString() : null,
      location: data.location || null,
      media: data.media,
      attachments: data.attachments,
      updatedAt: new Date(),
    })
    .where(eq(transparencyProjectsTable.id, id));

  await logAudit({
    action: "updated",
    entityType: "transparency-project",
    entityId: id,
    summary: `Edited project "${data.title}"`,
    changes: getAuditChanges(existing, toAuditValues(data), TRANSPARENCY_AUDIT_LABELS),
  });
}

export async function deleteTransparencyProject(id: number) {
  const { userId, isAdmin, isSuperAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  // An author who is no longer an admin can't change their old posts.
  if (!isAdmin) throw new Error("Forbidden");

  const [existing] = await db
    .select()
    .from(transparencyProjectsTable)
    .where(eq(transparencyProjectsTable.id, id));
  if (!existing) throw new Error("Project not found");
  if (existing.authorId !== userId && !isSuperAdmin) throw new Error("Forbidden");

  await db.delete(transparencyProjectsTable).where(eq(transparencyProjectsTable.id, id));

  await logAudit({
    action: "deleted",
    entityType: "transparency-project",
    entityId: id,
    summary: `Deleted project "${existing.title}"`,
    changes: getAuditChanges(existing, {}, TRANSPARENCY_AUDIT_LABELS),
  });
}

const TRANSPARENCY_PAGE_SIZE = 5;

export type TransparencyProjectPage = {
  items: TransparencyProjectWithAuthor[];
  nextPage: number | null;
};

export async function getTransparencyProjects({
  page = 0,
  search,
  category,
  authorId,
}: {
  page?: number;
  search?: string;
  category?: TransparencyProject["category"] | "all";
  // Narrows the list to one admin's projects, for their profile.
  authorId?: string;
} = {}): Promise<TransparencyProjectPage> {
  const conditions = [];

  if (authorId) {
    conditions.push(eq(transparencyProjectsTable.authorId, authorId));
  }
  if (category && category !== "all") {
    conditions.push(eq(transparencyProjectsTable.category, category));
  }

  const trimmedSearch = search?.trim();
  if (trimmedSearch) {
    conditions.push(
      or(
        ilike(transparencyProjectsTable.title, `%${trimmedSearch}%`),
        ilike(transparencyProjectsTable.description, `%${trimmedSearch}%`)
      )!
    );
  }

  const projects = await db
    .select()
    .from(transparencyProjectsTable)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(transparencyProjectsTable.createdAt), desc(transparencyProjectsTable.id))
    .limit(TRANSPARENCY_PAGE_SIZE)
    .offset(page * TRANSPARENCY_PAGE_SIZE);

  if (projects.length === 0) return { items: [], nextPage: null };

  // Author info lives in Clerk, not the DB, so fetch it separately and join in memory.
  const uniqueAuthorIds = [...new Set(projects.map((p) => p.authorId))];
  const displayMap = await getUserDisplayInfoMap(uniqueAuthorIds);

  // One grouped query for all items' reaction totals, split into like/dislike counts below.
  const reactionCounts = await db
    .select({
      projectId: transparencyProjectReactionsTable.projectId,
      type: transparencyProjectReactionsTable.type,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(transparencyProjectReactionsTable)
    .groupBy(transparencyProjectReactionsTable.projectId, transparencyProjectReactionsTable.type);

  const countsMap = new Map<number, { likeCount: number; dislikeCount: number }>();
  for (const row of reactionCounts) {
    const entry = countsMap.get(row.projectId) ?? { likeCount: 0, dislikeCount: 0 };
    if (row.type === "like") entry.likeCount = row.count;
    else entry.dislikeCount = row.count;
    countsMap.set(row.projectId, entry);
  }

  const commentCounts = await db
    .select({
      projectId: transparencyProjectCommentsTable.projectId,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(transparencyProjectCommentsTable)
    .groupBy(transparencyProjectCommentsTable.projectId);

  const commentCountMap = new Map(commentCounts.map((row) => [row.projectId, row.count]));

  // Only look up the viewer's own reactions when signed in (guests have none to show).
  const { userId } = await auth();
  const userReactionMap = new Map<number, "like" | "dislike">();
  if (userId) {
    const userReactions = await db
      .select({ projectId: transparencyProjectReactionsTable.projectId, type: transparencyProjectReactionsTable.type })
      .from(transparencyProjectReactionsTable)
      .where(eq(transparencyProjectReactionsTable.userId, userId));
    for (const reaction of userReactions) {
      userReactionMap.set(reaction.projectId, reaction.type);
    }
  }

  return {
    items: projects.map((item) => {
      const info = displayMap.get(item.authorId)!;
      return {
        ...item,
        authorName: info.fullName,
        authorImageUrl: info.imageUrl,
        authorRole: info.role,
        likeCount: countsMap.get(item.id)?.likeCount ?? 0,
        dislikeCount: countsMap.get(item.id)?.dislikeCount ?? 0,
        userReaction: userReactionMap.get(item.id) ?? null,
        commentCount: commentCountMap.get(item.id) ?? 0,
      };
    }),
    nextPage: projects.length < TRANSPARENCY_PAGE_SIZE ? null : page + 1,
  };
}

export async function getTransparencyProjectById(id: number): Promise<TransparencyProjectWithAuthor | null> {
  const [item] = await db.select().from(transparencyProjectsTable).where(eq(transparencyProjectsTable.id, id));
  if (!item) return null;

  const author = await getUserDisplayInfo(item.authorId);

  const reactionCounts = await db
    .select({ type: transparencyProjectReactionsTable.type, count: sql<number>`count(*)`.mapWith(Number) })
    .from(transparencyProjectReactionsTable)
    .where(eq(transparencyProjectReactionsTable.projectId, id))
    .groupBy(transparencyProjectReactionsTable.type);

  let likeCount = 0;
  let dislikeCount = 0;
  for (const row of reactionCounts) {
    if (row.type === "like") likeCount = row.count;
    else dislikeCount = row.count;
  }

  const [commentRow] = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(transparencyProjectCommentsTable)
    .where(eq(transparencyProjectCommentsTable.projectId, id));

  const { userId } = await auth();
  let userReaction: "like" | "dislike" | null = null;
  if (userId) {
    const [reaction] = await db
      .select({ type: transparencyProjectReactionsTable.type })
      .from(transparencyProjectReactionsTable)
      .where(
        and(
          eq(transparencyProjectReactionsTable.projectId, id),
          eq(transparencyProjectReactionsTable.userId, userId)
        )
      );
    userReaction = reaction?.type ?? null;
  }

  return {
    ...item,
    authorName: author.fullName,
    authorImageUrl: author.imageUrl,
    authorRole: author.role,
    likeCount,
    dislikeCount,
    userReaction,
    commentCount: commentRow?.count ?? 0,
  };
}

export async function setTransparencyProjectReaction(projectId: number, type: "like" | "dislike") {
  const { userId } = await requireVerified();

  const [existing] = await db
    .select()
    .from(transparencyProjectReactionsTable)
    .where(
      and(
        eq(transparencyProjectReactionsTable.projectId, projectId),
        eq(transparencyProjectReactionsTable.userId, userId)
      )
    );

  if (existing && existing.type === type) {
    await db.delete(transparencyProjectReactionsTable).where(eq(transparencyProjectReactionsTable.id, existing.id));
    return;
  }

  if (existing) {
    await db
      .update(transparencyProjectReactionsTable)
      .set({ type })
      .where(eq(transparencyProjectReactionsTable.id, existing.id));
    return;
  }

  await db.insert(transparencyProjectReactionsTable).values({ projectId, userId, type });
}

export async function getTransparencyProjectComments(
  projectId: number
): Promise<TransparencyProjectCommentWithAuthor[]> {
  const comments = await db
    .select()
    .from(transparencyProjectCommentsTable)
    .where(eq(transparencyProjectCommentsTable.projectId, projectId))
    .orderBy(transparencyProjectCommentsTable.createdAt);

  if (comments.length === 0) return [];

  const uniqueAuthorIds = [...new Set(comments.map((c) => c.userId))];
  const displayMap = await getUserDisplayInfoMap(uniqueAuthorIds);

  return comments.map((comment) => {
    const info = displayMap.get(comment.userId)!;
    return {
      ...comment,
      authorName: info.fullName,
      authorImageUrl: info.imageUrl,
    };
  });
}

export async function addTransparencyProjectComment(
  projectId: number,
  content: string,
  parentId?: number
) {
  const { userId } = await requireVerified();

  const trimmed = censorProfanity(content.trim());
  if (!trimmed) throw new Error("Comment cannot be empty");
  if (trimmed.length > COMMENT_MAX_LENGTH) throw new Error("Comment is too long");

  if (parentId !== undefined) {
    const [parent] = await db
      .select()
      .from(transparencyProjectCommentsTable)
      .where(eq(transparencyProjectCommentsTable.id, parentId));
    if (!parent || parent.projectId !== projectId) throw new Error("Comment not found");
    if (parent.parentId !== null) throw new Error("Replies cannot be replied to");
  }

  await db
    .insert(transparencyProjectCommentsTable)
    .values({ projectId, userId, content: trimmed, parentId: parentId ?? null });
}

export async function deleteTransparencyProjectComment(id: number) {
  const { userId, isAdmin } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");

  const [existing] = await db.select().from(transparencyProjectCommentsTable).where(eq(transparencyProjectCommentsTable.id, id));
  if (!existing) throw new Error("Comment not found");
  if (existing.userId !== userId && !isAdmin) throw new Error("Forbidden");

  await db.delete(transparencyProjectCommentsTable).where(eq(transparencyProjectCommentsTable.id, id));
  if (existing.userId === userId) return;

  const [[project], author] = await Promise.all([
    db.select({ title: transparencyProjectsTable.title }).from(transparencyProjectsTable).where(eq(transparencyProjectsTable.id, existing.projectId)),
    getUserDisplayInfo(existing.userId),
  ]);
  await logAudit({
    action: "deleted",
    entityType: "transparency-project",
    entityId: existing.projectId,
    summary: `Deleted ${author.fullName}'s comment on project "${project?.title}"`,
    changes: [{ label: "Comment", from: existing.content, to: null }],
  });
}

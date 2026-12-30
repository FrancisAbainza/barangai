"use server";

import { and, asc, desc, eq, exists, ilike, inArray, ne, or, sql, type SQL } from "drizzle-orm";
import type { MediaItem } from "@/components/file-uploader";
import { db } from "@/db/config";
import {
  ayudaBeneficiariesTable,
  ayudaProgramsTable,
  rbimRecordsTable,
  type AyudaBeneficiary,
  type AyudaMember,
  type AyudaProgram,
} from "@/db/schema";
import { getAuditChanges, logAudit } from "@/lib/audit";
import { censorFields, censorProfanity } from "@/lib/profanity";
import { requireAdmin, getAuthRole } from "@/lib/auth";
import { isGuardError, requireInBatch } from "@/lib/batch-guard";
import { getAyudaOfUser, type MyAyuda } from "@/lib/ayuda";
import { getUserDisplayInfoMap } from "@/lib/clerk-users";
import { normalizeEmail, normalizeName } from "@/lib/normalization";
import { notifyAyudaBeneficiaries } from "@/lib/notify";
import {
  formatBeneficiaryName,
  formatDay,
  formatMemberNames,
  formatRecipientName,
  formatSchedule,
  formatStubNumber,
  getGroupNoun,
  getPersonKey,
  getScheduleError,
  getSeparateHouseholds,
  groupPeople,
  isOpenProgram,
  getCombinedIncome,
  matchesCriteria,
  matchesIncomes,
  parseStubSearch,
  splitSectors,
  type PersonGroup,
} from "@/lib/pages/ayuda";
import { formatResidentialAddress } from "@/lib/resident-address";
import { getPhilippineTime } from "@/lib/utils";
import {
  ayudaCriteriaSchema,
  ayudaProgramFormSchema,
  ayudaReasonSchema,
  ayudaReleaseSchema,
  type AyudaCriteria,
  type AyudaProgramFormValues,
  type AyudaReleaseValues,
} from "@/schemas/ayuda-schema";

// Refusals are returned rather than thrown, since production hides the messages of thrown errors.
type ActionResult = { error: string } | undefined;

export type AyudaProgramWithCounts = AyudaProgram & { listed: number; claimed: number; removed: number };

export type AyudaBeneficiaryRow = AyudaBeneficiary & { releasedByName: string | null };

const PROGRAM_NOT_FOUND = "This program no longer exists.";
const PROGRAM_CLOSED = "This program is closed, so its masterlist can't change.";
const PROGRAM_CHANGED = "This program was changed by someone else. Refresh the page and try again.";
const BENEFICIARY_CHANGED = "This beneficiary was changed by someone else. Check the updated list and try again.";

// Postgres allows 65,535 parameters per query, and each beneficiary uses about 20.
const INSERT_CHUNK_SIZE = 1_000;
const BENEFICIARIES_PAGE_SIZE = 50;
const PREVIEW_LIMIT = 100;

// The fields a program's audit log entries keep. The map location isn't compared.
const PROGRAM_AUDIT_LABELS = {
  name: "Name",
  assistance: "Assistance",
  description: "Description",
  givenTo: "Given To",
  distributionDate: "Distribution Date",
  startTime: "Start Time",
  endTime: "End Time",
  venue: "Venue",
  claimDeadline: "Claim Deadline",
};

const beneficiaryCounts = {
  listed: sql<number>`count(*) filter (where ${ayudaBeneficiariesTable.status} <> 'Removed')`.mapWith(Number),
  claimed: sql<number>`count(*) filter (where ${ayudaBeneficiariesTable.status} = 'Claimed')`.mapWith(Number),
  removed: sql<number>`count(*) filter (where ${ayudaBeneficiariesTable.status} = 'Removed')`.mapWith(Number),
};

async function getProgram(id: number) {
  const [program] = await db.select().from(ayudaProgramsTable).where(eq(ayudaProgramsTable.id, id));
  return program;
}

async function getBeneficiary(id: number) {
  const [row] = await db
    .select({ beneficiary: ayudaBeneficiariesTable, program: ayudaProgramsTable })
    .from(ayudaBeneficiariesTable)
    .innerJoin(ayudaProgramsTable, eq(ayudaProgramsTable.id, ayudaBeneficiariesTable.programId))
    .where(eq(ayudaBeneficiariesTable.id, id));
  return row;
}

function getActiveBeneficiaries(programId: number) {
  return db
    .select()
    .from(ayudaBeneficiariesTable)
    .where(and(eq(ayudaBeneficiariesTable.programId, programId), ne(ayudaBeneficiariesTable.status, "Removed")));
}

function programHasStatus(programId: number, status: AyudaProgram["status"]) {
  return exists(
    db
      .select({ id: ayudaProgramsTable.id })
      .from(ayudaProgramsTable)
      .where(and(eq(ayudaProgramsTable.id, programId), eq(ayudaProgramsTable.status, status)))
  );
}

// Locks the program for the rest of a batch, and undoes the batch if it no longer has `status`. Without
// it, people added while another admin publishes would end up with no stub number.
function requireProgramStatus(programId: number, status: AyudaProgram["status"]) {
  const program = db
    .select({ id: ayudaProgramsTable.id })
    .from(ayudaProgramsTable)
    .where(and(eq(ayudaProgramsTable.id, programId), eq(ayudaProgramsTable.status, status)))
    .for("update");
  return requireInBatch(sql`(select count(*) from ${program} locked) = 1`);
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Two families can have the same last name, so the audit log also names the person it's listed under.
function auditName({ givenTo }: AyudaProgram, beneficiary: AyudaBeneficiary) {
  const person = formatBeneficiaryName(beneficiary);
  return givenTo === "Person" ? person : `the ${formatRecipientName(givenTo, beneficiary)} (${person})`;
}

// "your ayuda" or "your family's ayuda"
function yourAyuda({ givenTo }: AyudaProgram) {
  const group = getGroupNoun(givenTo);
  return group ? `your ${group}'s ayuda` : "your ayuda";
}

// Takes the program's next `count` stub numbers and returns the first. Each call gets its own, even
// when two admins add people at the same time.
async function takeStubNumbers(programId: number, count: number) {
  const [{ last }] = await db
    .update(ayudaProgramsTable)
    .set({ lastStubNumber: sql`${ayudaProgramsTable.lastStubNumber} + ${count}` })
    .where(eq(ayudaProgramsTable.id, programId))
    .returning({ last: ayudaProgramsTable.lastStubNumber });
  return last - count + 1;
}

function listedMessage(program: AyudaProgram, stubNumber: number | null) {
  const stub = stubNumber ? ` Your stub number is ${formatStubNumber(program.id, stubNumber)}.` : "";
  const group = getGroupNoun(program.givenTo);
  const subject = group ? `Your ${group} is` : "You're";
  return `${subject} a beneficiary of ${program.name}.${stub} Claim it on ${formatSchedule(program)} at ${program.venue}. Bring a valid ID.`;
}

/* ---------------------------------------------------------------- Programs */

export async function getAyudaPrograms(): Promise<AyudaProgramWithCounts[]> {
  await requireAdmin();

  const [programs, counts] = await Promise.all([
    db.select().from(ayudaProgramsTable).orderBy(desc(ayudaProgramsTable.createdAt), desc(ayudaProgramsTable.id)),
    db
      .select({
        programId: ayudaBeneficiariesTable.programId,
        ...beneficiaryCounts,
      })
      .from(ayudaBeneficiariesTable)
      .groupBy(ayudaBeneficiariesTable.programId),
  ]);

  const countMap = new Map(counts.map((row) => [row.programId, row]));
  return programs.map((program) => ({
    ...program,
    listed: countMap.get(program.id)?.listed ?? 0,
    claimed: countMap.get(program.id)?.claimed ?? 0,
    removed: countMap.get(program.id)?.removed ?? 0,
  }));
}

export async function getAyudaProgram(id: number): Promise<AyudaProgramWithCounts | null> {
  await requireAdmin();

  const [program, [counts]] = await Promise.all([
    getProgram(id),
    db
      .select({
        ...beneficiaryCounts,
      })
      .from(ayudaBeneficiariesTable)
      .where(eq(ayudaBeneficiariesTable.programId, id)),
  ]);
  return program ? { ...program, ...counts } : null;
}

function toProgramColumns(values: AyudaProgramFormValues) {
  return {
    ...values,
    distributionDate: values.distributionDate || null,
    startTime: values.startTime || null,
    endTime: values.endTime || null,
    venue: values.venue || null,
    claimDeadline: values.claimDeadline || null,
  };
}

export async function createAyudaProgram(values: AyudaProgramFormValues): Promise<{ error: string } | { id: number }> {
  const authorId = await requireAdmin();

  const parsed = ayudaProgramFormSchema.safeParse(
    censorFields(values, ["name", "assistance", "description", "venue"])
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = toProgramColumns(parsed.data);

  const [program] = await db
    .insert(ayudaProgramsTable)
    .values({ ...data, authorId })
    .returning({ id: ayudaProgramsTable.id });

  await logAudit({
    action: "created",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Created ayuda program "${data.name}"`,
    changes: getAuditChanges({}, data, PROGRAM_AUDIT_LABELS),
  });
  return { id: program.id };
}

export async function updateAyudaProgram(id: number, values: AyudaProgramFormValues): Promise<ActionResult> {
  await requireAdmin();

  const parsed = ayudaProgramFormSchema.safeParse(
    censorFields(values, ["name", "assistance", "description", "venue"])
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const data = toProgramColumns(parsed.data);

  const existing = await getProgram(id);
  if (!existing) return { error: PROGRAM_NOT_FOUND };
  if (!isOpenProgram(existing.status)) return { error: "This program is closed, so it can't be edited." };
  if (existing.status === "Scheduled") {
    const scheduleError = getScheduleError(data);
    if (scheduleError) return { error: scheduleError };
    // A deadline that already passed can stay, so the rest of the program can still be edited.
    if (data.claimDeadline !== existing.claimDeadline && data.claimDeadline! < getPhilippineTime().date) {
      return { error: "The claim deadline can't be in the past." };
    }
  }
  if (existing.givenTo !== data.givenTo) {
    // The entries were grouped by it. Removed ones count too, since they can be put back.
    const [listed] = await db
      .select({ id: ayudaBeneficiariesTable.id })
      .from(ayudaBeneficiariesTable)
      .where(eq(ayudaBeneficiariesTable.programId, id))
      .limit(1);
    if (listed) return { error: "Clear the masterlist first to change who this is given to." };
  }

  const [program] = await db
    .update(ayudaProgramsTable)
    .set({ ...data, updatedAt: new Date() })
    .where(and(eq(ayudaProgramsTable.id, id), eq(ayudaProgramsTable.status, existing.status)))
    .returning();
  if (!program) return { error: PROGRAM_CHANGED };

  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: id,
    summary: `Edited ayuda program "${data.name}"`,
    changes: getAuditChanges(existing, data, PROGRAM_AUDIT_LABELS),
  });

  const isRescheduled = (["distributionDate", "startTime", "endTime", "venue", "claimDeadline"] as const).some(
    (field) => existing[field] !== program[field]
  );
  if (program.status === "Scheduled" && isRescheduled) {
    const beneficiaries = await getActiveBeneficiaries(id);
    await notifyAyudaBeneficiaries({
      programId: id,
      status: "Scheduled",
      beneficiaries: beneficiaries.filter(({ status }) => status === "Unclaimed"),
      getMessage: () =>
        `The schedule of ${program.name} changed. Claim it on ${formatSchedule(program)} at ${program.venue}, or until ${formatDay(program.claimDeadline!)}.`,
    });
  }
}

export async function deleteAyudaProgram(id: number): Promise<ActionResult> {
  await requireAdmin();

  // A published program is a record of who received ayuda, so it can only be cancelled.
  const [program] = await db
    .delete(ayudaProgramsTable)
    .where(and(eq(ayudaProgramsTable.id, id), eq(ayudaProgramsTable.status, "Draft")))
    .returning();
  if (!program) return { error: "Only a draft can be deleted." };

  await logAudit({
    action: "deleted",
    entityType: "ayuda-program",
    entityId: id,
    summary: `Deleted ayuda program "${program.name}"`,
    changes: getAuditChanges(program, {}, PROGRAM_AUDIT_LABELS),
  });
}

async function logStatusChange(program: AyudaProgram, from: AyudaProgram["status"], reason?: string) {
  await logAudit({
    action: "status-changed",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Changed ayuda program "${program.name}" from ${from} to ${program.status}`,
    changes: [
      { label: "Status", from, to: program.status },
      ...(reason ? [{ label: "Reason", from: null, to: reason }] : []),
    ],
  });
}

// Gives everyone on the masterlist a stub number, in order of surname, and tells those with accounts.
export async function publishAyudaProgram(id: number): Promise<ActionResult> {
  await requireAdmin();

  const existing = await getProgram(id);
  if (!existing) return { error: PROGRAM_NOT_FOUND };
  if (existing.status !== "Draft") return { error: "This program is already published." };
  const scheduleError = getScheduleError(existing);
  if (scheduleError) return { error: scheduleError };
  if (existing.claimDeadline! < getPhilippineTime().date) return { error: "The claim deadline has already passed." };

  const [listed] = await getActiveBeneficiaries(id).limit(1);
  if (!listed) return { error: "Add at least one beneficiary first." };

  // One transaction. If two admins publish at once, the second waits, then finds no draft and changes
  // nothing. The lock is for insertBeneficiaries.
  const [, , [program]] = await db.batch([
    db.select({ id: ayudaProgramsTable.id }).from(ayudaProgramsTable).where(eq(ayudaProgramsTable.id, id)).for("update"),
    db
      .update(ayudaBeneficiariesTable)
      .set({
        stubNumber: sql`(
          select numbered.position from (
            select b.id, row_number() over (order by lower(b."lastName"), lower(b."firstName"), b.id)::int as position
            from ayuda_beneficiaries b
            where b."programId" = ${id} and b.status <> 'Removed'
          ) numbered where numbered.id = ${ayudaBeneficiariesTable}."id"
        )`,
      })
      .where(
        and(
          eq(ayudaBeneficiariesTable.programId, id),
          ne(ayudaBeneficiariesTable.status, "Removed"),
          programHasStatus(id, "Draft")
        )
      ),
    db
      .update(ayudaProgramsTable)
      .set({
        status: "Scheduled",
        lastStubNumber: sql`(select coalesce(max(b."stubNumber"), 0) from ayuda_beneficiaries b where b."programId" = ${id})`,
        updatedAt: new Date(),
      })
      .where(and(eq(ayudaProgramsTable.id, id), eq(ayudaProgramsTable.status, "Draft")))
      .returning(),
  ]);
  if (!program) return { error: "This program is already published." };

  await logStatusChange(program, "Draft");
  await notifyAyudaBeneficiaries({
    programId: id,
    status: "Scheduled",
    beneficiaries: await getActiveBeneficiaries(id),
    getMessage: ({ stubNumber }) => listedMessage(program, stubNumber),
  });
}

export async function completeAyudaProgram(id: number): Promise<ActionResult> {
  await requireAdmin();

  const [program] = await db
    .update(ayudaProgramsTable)
    .set({ status: "Completed", updatedAt: new Date() })
    .where(and(eq(ayudaProgramsTable.id, id), eq(ayudaProgramsTable.status, "Scheduled")))
    .returning();
  if (!program) return { error: "Only a scheduled program can be completed." };

  await logStatusChange(program, "Scheduled");
}

export async function cancelAyudaProgram(id: number, reason: string): Promise<ActionResult> {
  await requireAdmin();

  const parsed = ayudaReasonSchema.safeParse({ reason: censorProfanity(reason) });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const [program] = await db
    .update(ayudaProgramsTable)
    .set({ status: "Cancelled", cancellationReason: parsed.data.reason, updatedAt: new Date() })
    .where(and(eq(ayudaProgramsTable.id, id), eq(ayudaProgramsTable.status, "Scheduled")))
    .returning();
  if (!program) return { error: "Only a scheduled program can be cancelled." };

  await logStatusChange(program, "Scheduled", parsed.data.reason);
  const beneficiaries = await getActiveBeneficiaries(id);
  await notifyAyudaBeneficiaries({
    programId: id,
    status: "Cancelled",
    beneficiaries: beneficiaries.filter(({ status }) => status === "Unclaimed"),
    getMessage: () => `${program.name} was cancelled. Reason: ${parsed.data.reason}`,
  });
}

export async function remindUnclaimedAyuda(id: number): Promise<ActionResult> {
  await requireAdmin();

  const program = await getProgram(id);
  if (!program) return { error: PROGRAM_NOT_FOUND };
  if (program.status !== "Scheduled") return { error: "Only a scheduled program has reminders." };
  if (program.claimDeadline! < getPhilippineTime().date) {
    return { error: "The claim deadline has passed. Edit the program to extend it first." };
  }

  const beneficiaries = await getActiveBeneficiaries(id);
  await notifyAyudaBeneficiaries({
    programId: id,
    status: "Unclaimed",
    beneficiaries: beneficiaries.filter(({ status }) => status === "Unclaimed"),
    getMessage: () =>
      `You haven't claimed ${yourAyuda(program)} from ${program.name} yet. The deadline is ${formatDay(program.claimDeadline!)}.`,
  });
  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: id,
    summary: `Reminded the unclaimed beneficiaries of "${program.name}"`,
  });
}

/* -------------------------------------------------------------- Masterlist */

type RbimMatch = Awaited<ReturnType<typeof getRbimPeople>>[number];

async function getRbimPeople() {
  // Not the whole record, which also has details such as their health.
  const records = await db
    .select({
      firstName: rbimRecordsTable.firstName,
      middleName: rbimRecordsTable.middleName,
      lastName: rbimRecordsTable.lastName,
      extensionName: rbimRecordsTable.extensionName,
      email: rbimRecordsTable.email,
      mobileNumber: rbimRecordsTable.mobileNumber,
      dateOfBirth: rbimRecordsTable.dateOfBirth,
      relationshipToHouseholdHead: rbimRecordsTable.relationshipToHouseholdHead,
      householdNumber: rbimRecordsTable.householdNumber,
      familyNumber: rbimRecordsTable.familyNumber,
      sectorCode: rbimRecordsTable.sectorCode,
      monthlyIncome: rbimRecordsTable.monthlyIncome,
      houseNumber: rbimRecordsTable.houseNumber,
      streetName: rbimRecordsTable.streetName,
      subdivisionOrPurok: rbimRecordsTable.subdivisionOrPurok,
      barangay: rbimRecordsTable.barangay,
      cityMunicipality: rbimRecordsTable.cityMunicipality,
      province: rbimRecordsTable.province,
    })
    .from(rbimRecordsTable);
  return records
    .filter((record) => record.firstName && record.lastName)
    .map((record) => {
      const address = formatResidentialAddress(record);
      const person = { ...record, firstName: record.firstName!, lastName: record.lastName!, address };
      return { ...person, key: getPersonKey(person) };
    });
}

export type AyudaCriteriaOptions = { sectors: string[]; puroks: string[] };

function uniqueSorted(values: string[]) {
  const unique = new Map(values.map((value) => [normalizeName(value), value.trim()]));
  unique.delete("");
  return [...unique.values()].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
}

export async function getAyudaCriteriaOptions(): Promise<AyudaCriteriaOptions> {
  await requireAdmin();

  const records = await db
    .select({ sectorCode: rbimRecordsTable.sectorCode, purok: rbimRecordsTable.subdivisionOrPurok })
    .from(rbimRecordsTable);
  const sectors = records.flatMap(({ sectorCode }) => splitSectors(sectorCode));
  // Seniors are also found by age, so it's offered even if no record has the sector.
  if (!sectors.some((sector) => normalizeName(sector).startsWith("senior"))) sectors.push("Senior");
  return { sectors: uniqueSorted(sectors), puroks: uniqueSorted(records.map(({ purok }) => purok ?? "")) };
}

type RbimGroup = PersonGroup<RbimMatch>;

async function getRbimGroups({ givenTo }: AyudaProgram) {
  const people = await getRbimPeople();
  return groupPeople([...new Map(people.map((person) => [person.key, person])).values()], givenTo);
}

// Tells whether the masterlist already covers someone in the group, including in a removed entry. The
// people are compared too, since an RBIM upload can change the household and family numbers.
async function getListedGroupChecker(programId: number) {
  const rows = await db.select().from(ayudaBeneficiariesTable).where(eq(ayudaBeneficiariesTable.programId, programId));
  const groupKeys = new Set(rows.map(({ groupKey }) => groupKey));
  const personKeys = new Set(
    rows.flatMap(({ personKey, members }) => [personKey, ...members.map((member) => member.personKey)])
  );
  return ({ key, listed, members }: RbimGroup) =>
    (key !== null && groupKeys.has(key)) || [listed, ...members].some((person) => personKeys.has(person.key));
}

// The people, households or families the criteria would add, without those already on the masterlist
// or removed from it. A household or family matches if anyone in it does, and their combined income does.
async function findRbimMatches(program: AyudaProgram, criteria: AyudaCriteria) {
  const [groups, isListed] = await Promise.all([getRbimGroups(program), getListedGroupChecker(program.id)]);

  const { date: today } = getPhilippineTime();
  const matches = groups.filter(({ listed, members }) => {
    const people = [listed, ...members];
    return people.some((person) => matchesCriteria(person, criteria, today)) && matchesIncomes(people, criteria.incomes);
  });
  const toAdd = matches.filter((group) => !isListed(group));
  toAdd.sort(
    ({ listed: a }, { listed: b }) => a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName)
  );
  return { matched: matches.length, toAdd };
}

export type AyudaRbimPreview = {
  matched: number;
  toAdd: number;
  // In a program for households or families, those the RBIM has no number for.
  withoutNumber: number;
  // How many of those to add have the searched name, and the first ones to choose from.
  found: number;
  groups: {
    key: string;
    name: string;
    address: string;
    sectorCode: string | null;
    memberNames: string;
    // An estimate, only for a household or family.
    combinedIncome: number | null;
    households: string[];
  }[];
};

export async function previewAyudaFromRbim(
  programId: number,
  criteria: AyudaCriteria,
  search = ""
): Promise<{ error: string } | AyudaRbimPreview> {
  await requireAdmin();

  const parsed = ayudaCriteriaSchema.safeParse(criteria);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const program = await getProgram(programId);
  if (!program) return { error: PROGRAM_NOT_FOUND };

  const { matched, toAdd } = await findRbimMatches(program, parsed.data);
  const words = normalizeName(search).split(/[\s,]+/).filter(Boolean);
  const found = toAdd.filter(({ listed, members }) => {
    const names = [formatRecipientName(program.givenTo, listed), ...[listed, ...members].map(formatBeneficiaryName)];
    return words.every((word) => normalizeName(names.join(" ")).includes(word));
  });
  return {
    matched,
    toAdd: toAdd.length,
    withoutNumber: program.givenTo === "Person" ? 0 : toAdd.filter(({ key }) => !key).length,
    found: found.length,
    groups: found.slice(0, PREVIEW_LIMIT).map((group) => ({
      key: group.listed.key,
      name: formatRecipientName(program.givenTo, group.listed),
      address: group.listed.address,
      sectorCode: group.listed.sectorCode,
      memberNames: program.givenTo === "Person" ? "" : formatMemberNames([group.listed, ...group.members].map(toMember)),
      combinedIncome: program.givenTo === "Person" ? null : getCombinedIncome([group.listed, ...group.members]),
      households: program.givenTo === "Family" ? getSeparateHouseholds([group.listed, ...group.members]) : [],
    })),
  };
}

function toMember(person: RbimMatch): AyudaMember {
  return {
    name: formatBeneficiaryName(person),
    personKey: person.key,
    firstName: person.firstName,
    lastName: person.lastName,
    dateOfBirth: person.dateOfBirth,
    relationship: person.relationshipToHouseholdHead,
    mobileNumber: person.mobileNumber,
    // getAyudaOfUser looks for this exact value.
    email: normalizeEmail(person.email),
  };
}

type NewBeneficiary = Omit<typeof ayudaBeneficiariesTable.$inferInsert, "programId" | "stubNumber">;

function toBeneficiary({ key, listed: person, members }: RbimGroup): NewBeneficiary {
  return {
    personKey: person.key,
    lastName: person.lastName,
    firstName: person.firstName,
    middleName: person.middleName,
    extensionName: person.extensionName,
    dateOfBirth: person.dateOfBirth,
    address: person.address,
    purok: person.subdivisionOrPurok,
    householdNumber: person.householdNumber,
    familyNumber: person.familyNumber,
    groupKey: key,
    members: members.map(toMember),
    sectorCode: person.sectorCode,
    mobileNumber: person.mobileNumber,
    email: person.email,
  };
}

// Returns null if the program was published or closed since `program` was read. Skips anyone (or any
// household or family) another admin just added. Once the program is published, new people also get stubs
// and are told.
async function insertBeneficiaries(program: AyudaProgram, people: NewBeneficiary[]) {
  const isPublished = program.status === "Scheduled";
  const firstStubNumber = isPublished ? await takeStubNumbers(program.id, people.length) : null;
  const rows = people.map((person, index) => ({
    ...person,
    programId: program.id,
    stubNumber: firstStubNumber === null ? null : firstStubNumber + index,
  }));

  const inserts = [];
  for (let i = 0; i < rows.length; i += INSERT_CHUNK_SIZE) {
    inserts.push(
      db
        .insert(ayudaBeneficiariesTable)
        .values(rows.slice(i, i + INSERT_CHUNK_SIZE))
        .onConflictDoNothing()
        .returning()
    );
  }

  let inserted: AyudaBeneficiary[];
  try {
    const [, ...results] = await db.batch([requireProgramStatus(program.id, program.status), ...inserts]);
    inserted = results.flat();
  } catch (error) {
    if (isGuardError(error)) return null;
    throw error;
  }

  if (isPublished) {
    await notifyAyudaBeneficiaries({
      programId: program.id,
      status: "Scheduled",
      beneficiaries: inserted,
      getMessage: ({ stubNumber }) => listedMessage(program, stubNumber),
    });
  }
  return inserted;
}

function describeCriteria({ sectors, puroks, incomes, minAge, maxAge }: AyudaCriteria) {
  const ages =
    minAge !== null && maxAge !== null ? `${minAge} to ${maxAge}` : minAge !== null ? `${minAge} and up` : maxAge !== null ? `up to ${maxAge}` : null;
  return [
    { label: "Sectors", from: null, to: sectors.join(", ") || "All" },
    { label: "Puroks", from: null, to: puroks.join(", ") || "All" },
    { label: "Monthly Incomes", from: null, to: incomes.join("; ") || "All" },
    { label: "Ages", from: null, to: ages ?? "All" },
  ];
}

// Adds everyone the criteria match, or only the chosen ones among them (their `key` in the preview).
export async function addAyudaFromRbim(
  programId: number,
  criteria: AyudaCriteria,
  chosenKeys: string[] | null = null
): Promise<{ error: string } | { added: number }> {
  await requireAdmin();

  const parsed = ayudaCriteriaSchema.safeParse(criteria);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const program = await getProgram(programId);
  if (!program) return { error: PROGRAM_NOT_FOUND };
  if (!isOpenProgram(program.status)) return { error: PROGRAM_CLOSED };

  // Matched again here instead of taking the list from the browser.
  const matches = await findRbimMatches(program, parsed.data);
  const toAdd = chosenKeys ? matches.toAdd.filter(({ listed }) => chosenKeys.includes(listed.key)) : matches.toAdd;
  if (toAdd.length === 0) {
    return { error: chosenKeys ? "They're already on the masterlist." : "No one new matches these filters." };
  }

  const inserted = await insertBeneficiaries(program, toAdd.map(toBeneficiary));
  if (!inserted) return { error: PROGRAM_CHANGED };
  await db.update(ayudaProgramsTable).set({ criteria: parsed.data }).where(eq(ayudaProgramsTable.id, programId));
  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: programId,
    summary: `Added ${inserted.length} from the RBIM to the masterlist of "${program.name}"`,
    changes: chosenKeys
      ? [{ label: "Added", from: null, to: inserted.map((row) => auditName(program, row)).join("; ") }]
      : describeCriteria(parsed.data),
  });
  return { added: inserted.length };
}

// Deletes every entry of a draft, including removed ones, to start its masterlist over. A published
// masterlist is a record of who got stubs, so it can't be cleared.
export async function clearAyudaMasterlist(programId: number): Promise<ActionResult> {
  await requireAdmin();

  const program = await getProgram(programId);
  if (!program) return { error: PROGRAM_NOT_FOUND };
  if (program.status !== "Draft") return { error: "Only a draft's masterlist can be cleared." };

  const deleted = await db
    .delete(ayudaBeneficiariesTable)
    .where(and(eq(ayudaBeneficiariesTable.programId, programId), programHasStatus(programId, "Draft")))
    .returning({ id: ayudaBeneficiariesTable.id });
  if (deleted.length === 0) return { error: "The masterlist is already empty." };
  await db.update(ayudaProgramsTable).set({ criteria: null }).where(eq(ayudaProgramsTable.id, programId));

  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: programId,
    summary: `Cleared the masterlist of "${program.name}" (${deleted.length} ${deleted.length === 1 ? "entry" : "entries"})`,
  });
}

export async function removeAyudaBeneficiary(id: number, reason: string): Promise<ActionResult> {
  await requireAdmin();

  const parsed = ayudaReasonSchema.safeParse({ reason: censorProfanity(reason) });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const row = await getBeneficiary(id);
  if (!row) return { error: "This beneficiary no longer exists." };
  const { program, beneficiary } = row;
  if (!isOpenProgram(program.status)) return { error: PROGRAM_CLOSED };

  const [removed] = await db
    .update(ayudaBeneficiariesTable)
    .set({
      status: "Removed",
      removalReason: parsed.data.reason,
      stubNumber: null,
      previousStubNumbers: cancelledStubNumbers(beneficiary),
      updatedAt: new Date(),
    })
    .where(and(eq(ayudaBeneficiariesTable.id, id), isUnclaimedWithStub(beneficiary.stubNumber)))
    .returning();
  if (!removed) return { error: BENEFICIARY_CHANGED };

  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Removed ${auditName(program, beneficiary)} from the masterlist of "${program.name}"`,
    changes: [{ label: "Reason", from: null, to: parsed.data.reason }],
  });
  if (program.status === "Scheduled") {
    await notifyAyudaBeneficiaries({
      programId: program.id,
      status: "Removed",
      beneficiaries: [removed],
      getMessage: () =>
        `Your stub for ${program.name} was cancelled. Contact the Barangay Hall if you have questions.`,
    });
  }
}

export async function restoreAyudaBeneficiary(id: number): Promise<ActionResult> {
  await requireAdmin();

  const row = await getBeneficiary(id);
  if (!row) return { error: "This beneficiary no longer exists." };
  const { program, beneficiary } = row;
  if (!isOpenProgram(program.status)) return { error: PROGRAM_CLOSED };

  const stubNumber = program.status === "Scheduled" ? await takeStubNumbers(program.id, 1) : null;
  const [restored] = await db
    .update(ayudaBeneficiariesTable)
    .set({ status: "Unclaimed", removalReason: null, stubNumber, updatedAt: new Date() })
    .where(
      and(
        eq(ayudaBeneficiariesTable.id, id),
        eq(ayudaBeneficiariesTable.status, "Removed"),
        programHasStatus(program.id, program.status)
      )
    )
    .returning();
  if (!restored) return { error: BENEFICIARY_CHANGED };

  await logAudit({
    action: "updated",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Put ${auditName(program, beneficiary)} back on the masterlist of "${program.name}"`,
  });
  if (program.status === "Scheduled") {
    await notifyAyudaBeneficiaries({
      programId: program.id,
      status: "Scheduled",
      beneficiaries: [restored],
      getMessage: () => listedMessage(program, stubNumber),
    });
  }
}

/* ---------------------------------------------------------- Distribution day */

function cancelledStubNumbers({ previousStubNumbers, stubNumber }: AyudaBeneficiary) {
  return stubNumber === null ? previousStubNumbers : [...previousStubNumbers, stubNumber];
}

// Also checks the stub, so an action on a list loaded before a reissue doesn't go through.
function isUnclaimedWithStub(stubNumber: number | null) {
  return and(
    eq(ayudaBeneficiariesTable.status, "Unclaimed"),
    sql`${ayudaBeneficiariesTable.stubNumber} is not distinct from ${stubNumber}::int`
  );
}

export async function reissueAyudaStub(id: number, reason: string): Promise<ActionResult> {
  await requireAdmin();

  const parsed = ayudaReasonSchema.safeParse({ reason: censorProfanity(reason) });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const row = await getBeneficiary(id);
  if (!row) return { error: "This beneficiary no longer exists." };
  const { program, beneficiary } = row;
  if (program.status !== "Scheduled") return { error: "Only a scheduled program has active stubs." };
  if (beneficiary.status !== "Unclaimed") return { error: BENEFICIARY_CHANGED };

  const stubNumber = await takeStubNumbers(program.id, 1);
  const [reissued] = await db
    .update(ayudaBeneficiariesTable)
    .set({ stubNumber, previousStubNumbers: cancelledStubNumbers(beneficiary), updatedAt: new Date() })
    .where(and(eq(ayudaBeneficiariesTable.id, id), isUnclaimedWithStub(beneficiary.stubNumber)))
    .returning();
  if (!reissued) return { error: BENEFICIARY_CHANGED };

  const stub = formatStubNumber(program.id, stubNumber);
  await logAudit({
    action: "reissued",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Reissued the stub of ${auditName(program, beneficiary)} for "${program.name}"`,
    changes: [
      {
        label: "Stub Number",
        from: beneficiary.stubNumber === null ? null : formatStubNumber(program.id, beneficiary.stubNumber),
        to: stub,
      },
      { label: "Reason", from: null, to: parsed.data.reason },
    ],
  });
  await notifyAyudaBeneficiaries({
    programId: program.id,
    status: "Reissued",
    beneficiaries: [reissued],
    getMessage: () => `Your new stub number for ${program.name} is ${stub}. Your old stub is no longer valid.`,
  });
}

type ReleaseInput = Omit<AyudaReleaseValues, "authorizationDocuments"> & {
  // The stub the admin saw when they opened the form.
  stubNumber: number | null;
  authorizationDocuments: Omit<MediaItem, "file">[];
};

export async function releaseAyuda(id: number, { stubNumber, ...values }: ReleaseInput): Promise<ActionResult> {
  const userId = await requireAdmin();

  const parsed = ayudaReleaseSchema.safeParse(
    censorFields(values, ["verificationNote", "representativeReason"])
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { claimant, ...data } = parsed.data;
  const byRepresentative = claimant === "representative";
  const row = await getBeneficiary(id);
  if (!row) return { error: "This beneficiary no longer exists." };
  const { program } = row;
  const member = /^\d+$/.test(claimant) ? row.beneficiary.members[Number(claimant)] : null;
  if (member === undefined) return { error: BENEFICIARY_CHANGED };

  // The conditions are in the update itself, so two staff can't both release the same stub.
  const [released] = await db
    .update(ayudaBeneficiariesTable)
    .set({
      status: "Claimed",
      claimedAt: new Date(),
      releasedBy: userId,
      verificationMethod: data.verificationMethod,
      verificationNote: data.verificationNote || null,
      claimedByMember: member?.name ?? null,
      representativeName: byRepresentative ? data.representativeName : null,
      representativeReason: byRepresentative ? data.representativeReason : null,
      approvedBy: byRepresentative ? data.approvedBy : null,
      authorizationDocuments: byRepresentative ? values.authorizationDocuments : [],
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ayudaBeneficiariesTable.id, id),
        isUnclaimedWithStub(stubNumber),
        programHasStatus(program.id, "Scheduled")
      )
    )
    .returning();
  if (!released) {
    if (program.status !== "Scheduled") return { error: "Ayuda can only be released while the program is scheduled." };
    const latest = await getBeneficiary(id);
    return {
      error:
        latest?.beneficiary.status === "Claimed"
          ? "This stub was already claimed. Don't release the ayuda again."
          : BENEFICIARY_CHANGED,
    };
  }

  const name = auditName(program, released);
  await logAudit({
    action: "released",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Released the ayuda of ${name} (${formatStubNumber(program.id, stubNumber!)}) from "${program.name}"`,
    changes: getAuditChanges({}, released, {
      verificationMethod: "Verified By",
      verificationNote: "Verification Note",
      claimedByMember: "Claimed By",
      representativeName: "Representative",
      representativeReason: "Reason",
      approvedBy: "Approved By",
    }),
  });
  // Tells the beneficiary even when someone else claimed, so they can report a wrong claim.
  const claimedBy = released.representativeName ?? released.claimedByMember;
  await notifyAyudaBeneficiaries({
    programId: program.id,
    status: "Claimed",
    beneficiaries: [released],
    getMessage: () =>
      claimedBy
        ? `${claimedBy} claimed ${yourAyuda(program)} from ${program.name}. If you didn't allow this, contact the Barangay Hall.`
        : `${capitalize(yourAyuda(program))} from ${program.name} was marked as claimed. If you didn't receive it, contact the Barangay Hall.`,
  });
}

// For a release marked on the wrong person. The caller deletes the authorization documents.
export async function undoAyudaRelease(id: number, reason: string): Promise<ActionResult> {
  await requireAdmin();

  const parsed = ayudaReasonSchema.safeParse({ reason: censorProfanity(reason) });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const row = await getBeneficiary(id);
  if (!row) return { error: "This beneficiary no longer exists." };
  const { program, beneficiary } = row;

  const [undone] = await db
    .update(ayudaBeneficiariesTable)
    .set({
      status: "Unclaimed",
      claimedAt: null,
      releasedBy: null,
      verificationMethod: null,
      verificationNote: null,
      claimedByMember: null,
      representativeName: null,
      representativeReason: null,
      approvedBy: null,
      authorizationDocuments: [],
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(ayudaBeneficiariesTable.id, id),
        eq(ayudaBeneficiariesTable.status, "Claimed"),
        programHasStatus(program.id, "Scheduled")
      )
    )
    .returning();
  if (!undone) return { error: BENEFICIARY_CHANGED };

  await logAudit({
    action: "status-changed",
    entityType: "ayuda-program",
    entityId: program.id,
    summary: `Undid the release to ${auditName(program, beneficiary)} from "${program.name}"`,
    changes: [
      { label: "Status", from: "Claimed", to: "Unclaimed" },
      { label: "Claimed By", from: beneficiary.claimedByMember, to: null },
      { label: "Representative", from: beneficiary.representativeName, to: null },
      { label: "Reason", from: null, to: parsed.data.reason },
    ].filter((change) => change.from !== change.to),
  });
  await notifyAyudaBeneficiaries({
    programId: program.id,
    status: "Unclaimed",
    beneficiaries: [undone],
    getMessage: () =>
      `${capitalize(yourAyuda(program))} from ${program.name} is marked as unclaimed again. It was marked as claimed by mistake.`,
  });
}

/* ------------------------------------------------------------------- Lists */

function byStubThenName() {
  return [
    sql`${ayudaBeneficiariesTable.stubNumber} asc nulls last`,
    asc(sql`lower(${ayudaBeneficiariesTable.lastName})`),
    asc(sql`lower(${ayudaBeneficiariesTable.firstName})`),
    asc(ayudaBeneficiariesTable.id),
  ];
}

export async function getAyudaBeneficiaries({
  programId,
  offset = 0,
  search = "",
  status = "listed",
}: {
  programId: number;
  offset?: number;
  search?: string;
  // "listed" is everyone who wasn't removed.
  status?: AyudaBeneficiary["status"] | "listed";
}): Promise<{ items: AyudaBeneficiaryRow[]; nextOffset: number | null }> {
  await requireAdmin();

  const conditions: (SQL | undefined)[] = [
    eq(ayudaBeneficiariesTable.programId, programId),
    status === "listed" ? ne(ayudaBeneficiariesTable.status, "Removed") : eq(ayudaBeneficiariesTable.status, status),
  ];

  const trimmedSearch = search.trim();
  const stubNumber = parseStubSearch(programId, trimmedSearch);
  if (stubNumber !== null) {
    // A cancelled stub finds its owner too, so staff can see that it was replaced.
    conditions.push(
      or(
        eq(ayudaBeneficiariesTable.stubNumber, stubNumber),
        sql`${ayudaBeneficiariesTable.previousStubNumbers}::jsonb @> ${JSON.stringify([stubNumber])}::jsonb`
      )
    );
  } else {
    // Members are searched too, since any of them can bring the stub. The words at the end let
    // "Dela Cruz Family" find it.
    const fullName = sql`concat_ws(' ', ${ayudaBeneficiariesTable.lastName}, ${ayudaBeneficiariesTable.firstName}, ${ayudaBeneficiariesTable.middleName}, ${ayudaBeneficiariesTable.extensionName}, (select string_agg(member ->> 'name', ' ') from json_array_elements(${ayudaBeneficiariesTable.members}) member), 'family household')`;
    for (const word of trimmedSearch.split(/[\s,]+/).filter(Boolean)) {
      conditions.push(ilike(fullName, `%${word}%`));
    }
  }

  const rows = await db
    .select()
    .from(ayudaBeneficiariesTable)
    .where(and(...conditions))
    .orderBy(...byStubThenName())
    .limit(BENEFICIARIES_PAGE_SIZE)
    .offset(offset);

  const releasers = await getUserDisplayInfoMap(rows.flatMap(({ releasedBy }) => releasedBy ?? []));
  return {
    items: rows.map((row) => ({
      ...row,
      releasedByName: row.releasedBy ? (releasers.get(row.releasedBy)?.fullName ?? null) : null,
    })),
    nextOffset: rows.length < BENEFICIARIES_PAGE_SIZE ? null : offset + rows.length,
  };
}

// For staff to text the ones who haven't claimed, since the portal can't. If the person listed has no
// number, it's the first one in their household or family.
export async function getAyudaMobileNumbers(programId: number): Promise<string[]> {
  await requireAdmin();

  const rows = await db
    .select({ mobileNumber: ayudaBeneficiariesTable.mobileNumber, members: ayudaBeneficiariesTable.members })
    .from(ayudaBeneficiariesTable)
    .where(and(eq(ayudaBeneficiariesTable.programId, programId), eq(ayudaBeneficiariesTable.status, "Unclaimed")));
  const numbers = rows.flatMap(
    ({ mobileNumber, members }) => [mobileNumber, ...members.map((member) => member.mobileNumber)].find(Boolean) ?? []
  );
  return [...new Set(numbers)];
}

export async function getAyudaPrintList(programId: number, unclaimedOnly: boolean): Promise<AyudaBeneficiary[]> {
  await requireAdmin();

  return db
    .select()
    .from(ayudaBeneficiariesTable)
    .where(
      and(
        eq(ayudaBeneficiariesTable.programId, programId),
        inArray(ayudaBeneficiariesTable.status, unclaimedOnly ? ["Unclaimed"] : ["Unclaimed", "Claimed"])
      )
    )
    .orderBy(...byStubThenName());
}

export async function getMyAyuda(): Promise<MyAyuda[]> {
  const { userId } = await getAuthRole();
  if (!userId) throw new Error("Unauthorized");
  return getAyudaOfUser(userId);
}

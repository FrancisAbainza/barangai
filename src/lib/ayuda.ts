// Server-only — never import in Client Components.
import { and, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db/config";
import {
  ayudaBeneficiariesTable,
  ayudaProgramsTable,
  residentProfilesTable,
  type AyudaBeneficiary,
  type AyudaProgram,
} from "@/db/schema";
import { normalizeEmail, normalizeName } from "@/lib/normalization";
import { formatBeneficiaryName } from "@/lib/pages/ayuda";

// Matches a masterlist entry with a resident's account the way verification matches them with the
// RBIM (src/lib/rbim-identity.ts). Relatives can share an email, so it isn't enough by itself.
export function getAyudaIdentityKey(person: {
  email: string | null;
  firstName: string | null;
  lastName: string | null;
}) {
  return [normalizeEmail(person.email), normalizeName(person.firstName), normalizeName(person.lastName)].join("|");
}

// What a resident sees of a program that they, or their household or family, are listed in. It leaves
// out how they were chosen and everything about other beneficiaries.
export type MyAyuda = Pick<
  AyudaProgram,
  | "id"
  | "name"
  | "assistance"
  | "description"
  | "givenTo"
  | "distributionDate"
  | "startTime"
  | "endTime"
  | "venue"
  | "location"
  | "claimDeadline"
  | "cancellationReason"
> &
  Pick<AyudaBeneficiary, "stubNumber" | "claimedAt" | "claimedByMember" | "representativeName"> & {
    // Who can claim: the person listed, then the members of their household or family.
    claimants: string[];
    programStatus: AyudaProgram["status"];
    claimStatus: AyudaBeneficiary["status"];
  };

export async function getAyudaOfUser(userId: string): Promise<MyAyuda[]> {
  const [profile] = await db
    .select({
      email: residentProfilesTable.email,
      firstName: residentProfilesTable.firstName,
      lastName: residentProfilesTable.lastName,
    })
    .from(residentProfilesTable)
    .where(and(eq(residentProfilesTable.userId, userId), eq(residentProfilesTable.status, "Verified")));
  if (!profile?.email) return [];

  const email = normalizeEmail(profile.email);
  const rows = await db
    .select({ program: ayudaProgramsTable, beneficiary: ayudaBeneficiariesTable })
    .from(ayudaBeneficiariesTable)
    .innerJoin(ayudaProgramsTable, eq(ayudaProgramsTable.id, ayudaBeneficiariesTable.programId))
    .where(
      and(
        or(
          eq(sql`lower(trim(${ayudaBeneficiariesTable.email}))`, email),
          sql`${ayudaBeneficiariesTable.members}::jsonb @> ${JSON.stringify([{ email }])}::jsonb`
        ),
        ne(ayudaBeneficiariesTable.status, "Removed"),
        ne(ayudaProgramsTable.status, "Draft")
      )
    )
    .orderBy(sql`${ayudaProgramsTable.distributionDate} desc nulls last`, sql`${ayudaProgramsTable.id} desc`);

  const identity = getAyudaIdentityKey(profile);
  return rows
    .filter(({ beneficiary }) =>
      [beneficiary, ...beneficiary.members].some((person) => getAyudaIdentityKey(person) === identity)
    )
    .map(({ program, beneficiary }) => ({
      id: program.id,
      name: program.name,
      assistance: program.assistance,
      description: program.description,
      givenTo: program.givenTo,
      distributionDate: program.distributionDate,
      startTime: program.startTime,
      endTime: program.endTime,
      venue: program.venue,
      location: program.location,
      claimDeadline: program.claimDeadline,
      cancellationReason: program.cancellationReason,
      programStatus: program.status,
      claimStatus: beneficiary.status,
      stubNumber: beneficiary.stubNumber,
      claimedAt: beneficiary.claimedAt,
      claimedByMember: beneficiary.claimedByMember,
      representativeName: beneficiary.representativeName,
      claimants: [formatBeneficiaryName(beneficiary), ...beneficiary.members.map(({ name }) => name)],
    }));
}

// Server-only — never import in Client Components.
import { clerkClient } from "@clerk/nextjs/server";
import { eq, ilike, and, sql } from "drizzle-orm";
import { db } from "@/db/config";
import { residentProfilesTable, walkInResidentsTable } from "@/db/schema";
import { normalizeName } from "@/lib/normalization";
import { getRbimPeople } from "@/lib/rbim-people";
import { getResidentIdentityKey } from "@/lib/rbim-identity";
import { WALK_IN_ID_PREFIX } from "@/lib/walk-in-id";

type Identity = {
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  extensionName: string | null;
  dateOfBirth: string | null;
};

// Relatives can share an email and even a name (e.g. a Sr. and Jr.), so the birthdate and extension name
// have to match too. Null if the RBIM has no email for the person, who then can't have an account.
function getAccountKey(person: Identity) {
  const identity = getResidentIdentityKey(person);
  return identity && [identity, person.dateOfBirth ?? "", normalizeName(person.extensionName)].join("|");
}

// Finds the verified account of someone in the RBIM, or null.
export async function getAccountFinder() {
  const profiles = await db
    .select({
      userId: residentProfilesTable.userId,
      email: residentProfilesTable.email,
      firstName: residentProfilesTable.firstName,
      lastName: residentProfilesTable.lastName,
      extensionName: residentProfilesTable.extensionName,
      dateOfBirth: residentProfilesTable.dateOfBirth,
    })
    .from(residentProfilesTable)
    .where(eq(residentProfilesTable.status, "Verified"));
  const userIds = new Map(profiles.map((profile) => [getAccountKey(profile), profile.userId]));

  return (person: Identity) => {
    const key = getAccountKey(person);
    return (key && userIds.get(key)) || null;
  };
}

export const WALK_IN_NOT_FOUND_ERROR =
  "This person is no longer in the RBIM. It may have just been updated, so search for them again.";

// Who a walk-in submission belongs to: the person's account if they have a verified one, or else a saved
// copy of their RBIM record, since RBIM records have no id and each upload replaces them. Null if they
// aren't in the RBIM. `personKey` comes from the browser, so the details are read from the RBIM again.
export async function resolveWalkInAuthor(personKey: string): Promise<{ id: string; name: string } | null> {
  const [people, findAccount] = await Promise.all([getRbimPeople(), getAccountFinder()]);
  const person = people.find(({ key }) => key === personKey);
  if (!person) return null;

  const name = [person.firstName, person.lastName, person.extensionName].filter(Boolean).join(" ");
  const userId = findAccount(person);
  if (userId) return { id: userId, name };

  const details = {
    firstName: person.firstName,
    middleName: person.middleName,
    lastName: person.lastName,
    extensionName: person.extensionName,
    email: person.email || null,
    mobileNumber: person.mobileNumber,
    dateOfBirth: person.dateOfBirth,
    sex: person.sex,
    civilStatus: person.civilStatus,
    sectorCode: person.sectorCode,
    address: person.address,
  };
  const [walkIn] = await db
    .insert(walkInResidentsTable)
    .values({ id: `${WALK_IN_ID_PREFIX}${crypto.randomUUID()}`, personKey, ...details })
    .onConflictDoUpdate({
      target: walkInResidentsTable.personKey,
      set: { ...details, updatedAt: new Date() },
    })
    .returning({ id: walkInResidentsTable.id });
  return { id: walkIn.id, name };
}

// The authors whose name or email matches an admin's search. Accounts are searched in Clerk, which has
// their names, and walk-in residents in the database.
export async function findSubmitterIds(search: string): Promise<string[]> {
  const client = await clerkClient();
  const fullName = sql`concat_ws(' ', ${walkInResidentsTable.firstName}, ${walkInResidentsTable.middleName}, ${walkInResidentsTable.lastName}, ${walkInResidentsTable.extensionName}, ${walkInResidentsTable.email})`;
  const words = search.split(/[\s,]+/).filter(Boolean);

  const [{ data: users }, walkIns] = await Promise.all([
    client.users.getUserList({ query: search, limit: 100 }),
    words.length === 0
      ? []
      : db
          .select({ id: walkInResidentsTable.id })
          .from(walkInResidentsTable)
          .where(and(...words.map((word) => ilike(fullName, `%${word}%`))))
          .limit(100),
  ]);
  return [...users, ...walkIns].map(({ id }) => id);
}

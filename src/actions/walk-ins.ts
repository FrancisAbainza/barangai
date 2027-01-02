"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db/config";
import { walkInResidentsTable, type WalkInResident } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { normalizeName } from "@/lib/normalization";
import { formatBeneficiaryName } from "@/lib/pages/ayuda";
import { getRbimPeople } from "@/lib/rbim-people";
import { getAccountFinder } from "@/lib/walk-ins";

const SEARCH_LIMIT = 20;

export type RbimResident = {
  key: string;
  name: string;
  address: string;
  dateOfBirth: string | null;
  mobileNumber: string | null;
  hasAccount: boolean;
};

// The people an admin can encode a walk-in submission for, by name.
export async function searchRbimResidents(search: string): Promise<{ found: number; residents: RbimResident[] }> {
  await requireAdmin();

  const words = normalizeName(search).split(/[\s,]+/).filter(Boolean);
  if (words.length === 0) return { found: 0, residents: [] };

  const [people, findAccount] = await Promise.all([getRbimPeople(), getAccountFinder()]);
  const unique = [...new Map(people.map((person) => [person.key, person])).values()];
  const found = unique
    .map((person) => ({ ...person, name: formatBeneficiaryName(person) }))
    .filter(({ name }) => words.every((word) => normalizeName(name).includes(word)))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    found: found.length,
    residents: found.slice(0, SEARCH_LIMIT).map((person) => ({
      key: person.key,
      name: person.name,
      address: person.address,
      dateOfBirth: person.dateOfBirth,
      mobileNumber: person.mobileNumber,
      hasAccount: findAccount(person) !== null,
    })),
  };
}

export async function getWalkInResident(id: string): Promise<WalkInResident | null> {
  await requireAdmin();

  const [resident] = await db.select().from(walkInResidentsTable).where(eq(walkInResidentsTable.id, id));
  return resident ?? null;
}

import type { AyudaBeneficiary, AyudaProgram, NewRBIRecord } from "@/db/schema";
import { normalizeName } from "@/lib/normalization";
import { parseDateValue } from "@/lib/utils";
import type { AyudaCriteria } from "@/schemas/ayuda-schema";

export const SENIOR_AGE = 60;

export function programStatusBadgeVariant(status: AyudaProgram["status"]) {
  if (status === "Scheduled") return "default";
  if (status === "Cancelled") return "destructive";
  return status === "Completed" ? "secondary" : "outline";
}

export function beneficiaryStatusBadgeVariant(status: AyudaBeneficiary["status"]) {
  if (status === "Claimed") return "default";
  return status === "Removed" ? "destructive" : "secondary";
}

// Notifications also use statuses that aren't a program's, e.g. "Reissued" for a new stub.
export function ayudaNotificationBadgeVariant(status: string) {
  if (status === "Cancelled" || status === "Removed") return "destructive";
  return status === "Unclaimed" ? "secondary" : "default";
}

// A stub is numbered within its program, e.g. stub 12 of program 3 → "AYD-3-12".
export function formatStubNumber(programId: number, stubNumber: number) {
  return `AYD-${programId}-${stubNumber}`;
}

// "AYD-3-12" or "12" → 12. Null if it isn't a stub number, or it's one of another program's.
export function parseStubSearch(programId: number, search: string): number | null {
  const match = search.trim().match(/^(?:(?:AYD-?)?(\d+)-)?(\d{1,9})$/i);
  if (!match) return null;
  const [, typedProgramId, stubNumber] = match;
  if (typedProgramId && Number(typedProgramId) !== programId) return null;
  return Number(stubNumber);
}

type Name = Pick<AyudaBeneficiary, "firstName" | "middleName" | "lastName" | "extensionName">;

// "Dela Cruz, Juan Santos Jr.", the order of a masterlist.
export function formatBeneficiaryName({ firstName, middleName, lastName, extensionName }: Name) {
  return `${lastName}, ${[firstName, middleName, extensionName].filter(Boolean).join(" ")}`;
}

export function formatDay(date: string) {
  return parseDateValue(date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

// "13:30" → "1:30 PM"
export function formatTime(time: string) {
  const [hours, minutes] = time.split(":");
  return `${Number(hours) % 12 || 12}:${minutes} ${Number(hours) < 12 ? "AM" : "PM"}`;
}

type Schedule = Pick<AyudaProgram, "distributionDate" | "startTime" | "endTime" | "venue" | "claimDeadline">;

export function formatSchedule({ distributionDate, startTime, endTime }: Schedule) {
  if (!distributionDate) return "Not set yet";
  const time = [startTime, endTime].filter(Boolean).map((value) => formatTime(value!)).join(" - ");
  return [formatDay(distributionDate), time].filter(Boolean).join(", ");
}

// What a program still needs before residents can be told about it, or null if nothing.
export function getScheduleError(schedule: { [Field in keyof Schedule]: string | null }): string | null {
  const missing = [
    !schedule.distributionDate && "date",
    !(schedule.startTime && schedule.endTime) && "start and end time",
    !schedule.venue && "venue",
    !schedule.claimDeadline && "claim deadline",
  ].filter(Boolean);
  return missing.length > 0 ? `Set the ${missing.join(", ")} first.` : null;
}

// Whether the masterlist can still change.
export function isOpenProgram(status: AyudaProgram["status"]) {
  return status === "Draft" || status === "Scheduled";
}

export type RbiPerson = Pick<
  NewRBIRecord,
  | "firstName"
  | "middleName"
  | "lastName"
  | "extensionName"
  | "dateOfBirth"
  | "householdNumber"
  | "familyNumber"
  | "subdivisionOrPurok"
  | "sectorCode"
  | "relationshipToHouseholdHead"
>;

// Identifies a person, since RBI records have no id and every upload replaces them all. Without a
// birth date, the address tells people with the same name apart.
export function getPersonKey(
  person: Name & { dateOfBirth?: string | null; address: string | null }
) {
  return [person.lastName, person.firstName, person.middleName, person.extensionName, person.dateOfBirth || person.address]
    .map(normalizeName)
    .join("|");
}

type GivenTo = AyudaProgram["givenTo"];

type GroupNumbers = Pick<RbiPerson, "householdNumber" | "familyNumber" | "subdivisionOrPurok">;

// Identifies a person's household or family. Null for a program given to each person, or if the RBI
// has no number for it. A family number is unique in the barangay, so relatives in different houses
// still share a stub. The purok is included in case household numbers start over in each one.
export function getGroupKey(person: GroupNumbers, givenTo: GivenTo) {
  if (givenTo === "Person") return null;
  if (givenTo === "Family") return normalizeName(person.familyNumber) || null;
  const householdNumber = normalizeName(person.householdNumber);
  return householdNumber ? `${householdNumber}|${normalizeName(person.subdivisionOrPurok)}` : null;
}

// The household numbers of a family that lives in more than one house, or else none.
export function getSeparateHouseholds(people: RbiPerson[]) {
  const households = new Map(
    people.flatMap((person) => {
      const key = getGroupKey(person, "Household");
      return key ? [[key, person.householdNumber!.trim()] as const] : [];
    })
  );
  return households.size > 1 ? [...households.values()] : [];
}

// Both dates are "YYYY-MM-DD".
export function getAge(dateOfBirth: string, today: string) {
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split("-").map(Number);
  const [year, month, day] = today.split("-").map(Number);
  const hadBirthday = month > birthMonth || (month === birthMonth && day >= birthDay);
  return year - birthYear - (hadBirthday ? 0 : 1);
}

// The RBI keeps several sectors in one cell, e.g. "Solo Parent, 4Ps".
export function splitSectors(sectorCode: string | null | undefined) {
  return (sectorCode ?? "").split(/[,;]/).map((sector) => sector.trim()).filter(Boolean);
}

function isSeniorSector(sector: string) {
  return normalizeName(sector).startsWith("senior");
}

export function matchesCriteria(person: RbiPerson, criteria: AyudaCriteria, today: string) {
  const age = person.dateOfBirth ? getAge(person.dateOfBirth, today) : null;

  if (criteria.sectors.length > 0) {
    const sectors = splitSectors(person.sectorCode).map(normalizeName);
    const isInSector = criteria.sectors.some(
      (sector) =>
        sectors.includes(normalizeName(sector)) ||
        // The RBI may be older than their 60th birthday.
        (isSeniorSector(sector) && (sectors.some(isSeniorSector) || (age !== null && age >= SENIOR_AGE)))
    );
    if (!isInSector) return false;
  }
  if (
    criteria.puroks.length > 0 &&
    !criteria.puroks.some((purok) => normalizeName(purok) === normalizeName(person.subdivisionOrPurok))
  ) {
    return false;
  }
  if (criteria.minAge !== null && (age === null || age < criteria.minAge)) return false;
  if (criteria.maxAge !== null && (age === null || age > criteria.maxAge)) return false;
  return true;
}

function isHouseholdHead(person: RbiPerson) {
  const relationship = normalizeName(person.relationshipToHouseholdHead);
  return relationship.startsWith("puno") || relationship === "head" || relationship === "household head";
}

// The person a household or family is listed under goes first: its head, or else the oldest.
function compareForListing(a: RbiPerson, b: RbiPerson) {
  return (
    Number(isHouseholdHead(b)) - Number(isHouseholdHead(a)) ||
    (a.dateOfBirth ?? "9999").localeCompare(b.dateOfBirth ?? "9999")
  );
}

export type PersonGroup<Person> = { key: string | null; listed: Person; members: Person[] };

// Splits people into those who share a stub. Anyone without a key is alone, since nothing tells
// who they belong with.
export function groupPeople<Person extends RbiPerson>(people: Person[], givenTo: GivenTo): PersonGroup<Person>[] {
  const groups = new Map<string, Person[]>();
  const alone: PersonGroup<Person>[] = [];

  for (const person of people) {
    const key = getGroupKey(person, givenTo);
    if (key) groups.set(key, [...(groups.get(key) ?? []), person]);
    else alone.push({ key: null, listed: person, members: [] });
  }

  const grouped = [...groups].map(([key, group]) => {
    const [listed, ...members] = group.sort(compareForListing);
    return { key, listed, members };
  });
  return [...grouped, ...alone];
}

const RECIPIENT_NOUNS: Record<GivenTo, [string, string]> = {
  Person: ["person", "people"],
  Household: ["household", "households"],
  Family: ["family", "families"],
};

// "1 family", "12 people"
export function formatRecipientCount(givenTo: GivenTo, count: number) {
  return `${count} ${RECIPIENT_NOUNS[givenTo][count === 1 ? 0 : 1]}`;
}

// "family" or "household", for the wording of programs that aren't given to each person.
export function getGroupNoun(givenTo: GivenTo) {
  return givenTo === "Person" ? null : RECIPIENT_NOUNS[givenTo][0];
}

// What a masterlist entry is called: the person, or "Dela Cruz Family" after the last name of the head.
export function formatRecipientName(givenTo: GivenTo, listed: Name) {
  if (givenTo === "Person") return formatBeneficiaryName(listed);
  return `${listed.lastName.charAt(0).toUpperCase()}${listed.lastName.slice(1)} ${givenTo}`;
}

// Everyone in a listed household or family, with the head first.
export function formatAllMembers(beneficiary: Name & { members: { name: string }[] }, separator?: string) {
  return formatMemberNames([{ name: formatBeneficiaryName(beneficiary) }, ...beneficiary.members], separator);
}

export function formatMemberNames(members: { name: string }[], separator = "; ") {
  return members.map(({ name }) => name).join(separator);
}

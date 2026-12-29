import { tool } from "ai";
import z from "zod";
import { getRBIMDocument } from "@/actions/rbim";
import { db } from "@/db/config";
import { rbimRecordsTable } from "@/db/schema";
import { PORTAL_NAVIGATION_TARGETS } from "@/features/assistant/portal-navigation";
import { toAgeCriteria } from "@/features/assistant/portal-actions/ages";
import { markdownLink } from "@/features/assistant/tools/shared/links";
import { normalizeName } from "@/lib/normalization";
import { getAge, getGroupKey, matchesCriteria, splitSectors } from "@/lib/pages/ayuda";
import { formatPhilippineDate, getPhilippineTime } from "@/lib/utils";

// Counts by value, most first. Values that differ only in case or spacing are counted together.
function countBy(values: string[]) {
  const counts = new Map<string, { label: string; count: number }>();
  for (const value of values) {
    const key = normalizeName(value);
    if (!key) continue;
    const entry = counts.get(key) ?? { label: value.trim(), count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count);
}

const AGE_GROUPS = [
  { label: "0 to 17", max: 17 },
  { label: "18 to 30", max: 30 },
  { label: "31 to 59", max: 59 },
  { label: "60 and up", max: Infinity },
];

// Only totals are sent to the model, never anyone's record.
export const getRbimStatsTool = tool({
  description:
    "Count the residents in the RBIM, the barangay's registry of inhabitants: people, households and families, by sector, " +
    'purok, sex and age. Use it for "ilan ang senior sa Purok 3?" or how many people live in the barangay, and to help plan an ayuda ' +
    "program. It has only totals, not names or income. For how many have portal accounts, use getAnalytics or findUsers.",
  inputSchema: z.object({
    sectors: z.array(z.string()).describe('Count only these sectors, e.g. "Senior", "PWD", "Solo Parent". Empty for all.'),
    puroks: z.array(z.string()).describe("Count only these puroks or subdivisions. Empty for all."),
    minAge: z.number().int().optional().describe("Only if they asked about an age."),
    maxAge: z.number().int().optional().describe("Only if they asked about an age."),
  }),
  execute: async ({ sectors, puroks, minAge, maxAge }) => {
    const [people, document] = await Promise.all([
      db
        .select({
          firstName: rbimRecordsTable.firstName,
          middleName: rbimRecordsTable.middleName,
          lastName: rbimRecordsTable.lastName,
          extensionName: rbimRecordsTable.extensionName,
          dateOfBirth: rbimRecordsTable.dateOfBirth,
          householdNumber: rbimRecordsTable.householdNumber,
          familyNumber: rbimRecordsTable.familyNumber,
          subdivisionOrPurok: rbimRecordsTable.subdivisionOrPurok,
          sectorCode: rbimRecordsTable.sectorCode,
          relationshipToHouseholdHead: rbimRecordsTable.relationshipToHouseholdHead,
          sex: rbimRecordsTable.sex,
        })
        .from(rbimRecordsTable),
      getRBIMDocument(),
    ]);
    if (people.length === 0) {
      const { label, href } = PORTAL_NAVIGATION_TARGETS["barangay-settings"];
      return { error: "No RBIM has been uploaded yet. An admin uploads it in Barangay Settings.", link: markdownLink(label, href) };
    }

    const { date: today } = getPhilippineTime();
    const criteria = { sectors, puroks, ...toAgeCriteria(minAge, maxAge) };
    const matches = people.filter((person) => matchesCriteria(person, criteria, today));
    const countGroups = (givenTo: "Household" | "Family") =>
      new Set(matches.map((person) => getGroupKey(person, givenTo)).filter(Boolean)).size;
    const ages = matches.flatMap(({ dateOfBirth }) => (dateOfBirth ? [getAge(dateOfBirth, today)] : []));

    return {
      rbimUploaded: document ? formatPhilippineDate(document.uploadedAt) : undefined,
      peopleInTheRbim: people.length,
      matching: { people: matches.length, households: countGroups("Household"), families: countGroups("Family") },
      bySector: countBy(matches.flatMap(({ sectorCode }) => splitSectors(sectorCode))),
      byPurok: countBy(matches.map(({ subdivisionOrPurok }) => subdivisionOrPurok ?? "")),
      bySex: countBy(matches.map(({ sex }) => sex ?? "")),
      byAge: AGE_GROUPS.map(({ label, max }, index) => ({
        label,
        count: ages.filter((age) => age <= max && age > (AGE_GROUPS[index - 1]?.max ?? -1)).length,
      })),
      withoutBirthDate: matches.length - ages.length,
      puroksInTheRbim: countBy(people.map(({ subdivisionOrPurok }) => subdivisionOrPurok ?? "")).map(({ label }) => label),
      instruction:
        "matching has the totals for the filters, and the by... lists break those down. Use these numbers as they are. Say they come from " +
        "the RBIM. Filtering by the Senior sector also counts everyone 60 and up, so it can be more than the Senior row in bySector. " +
        "If a filter matched no one, check it against puroksInTheRbim or an unfiltered call before saying there are none.",
    };
  },
});

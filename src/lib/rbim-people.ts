// Server-only — never import in Client Components.
import { db } from "@/db/config";
import { rbimRecordsTable } from "@/db/schema";
import { getPersonKey } from "@/lib/pages/ayuda";
import { formatResidentialAddress } from "@/lib/resident-address";

export type RbimMatch = Awaited<ReturnType<typeof getRbimPeople>>[number];

// Everyone in the RBIM with a name, and the key that identifies them (see getPersonKey).
export async function getRbimPeople() {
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
      sex: rbimRecordsTable.sex,
      civilStatus: rbimRecordsTable.civilStatus,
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

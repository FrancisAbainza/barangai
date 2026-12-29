import type { NewRBIRecord } from "@/db/schema";
import { normalizeEmail } from "@/lib/normalization";
import { extractRows, type ExcelCellValue, type ExcelRow } from "./extractRows";

// The workbook's column headers. Capital letters, spaces and underscores don't matter when matching.
const RBI_EXCEL_COLUMNS: Record<keyof NewRBIRecord, string> = {
  region: "region",
  province: "province",
  householdNumber: "household_number",
  cityMunicipality: "city_municipality",
  barangay: "barangay",
  familyNumber: "family_number",
  philsysNumber: "philsys_number",
  residentType: "resident_type",
  lastName: "last_name",
  firstName: "first_name",
  middleName: "middle_name",
  extensionName: "extension_name",
  email: "email",
  mobileNumber: "mobile_number",
  relationshipToHouseholdHead: "relationship_to_household_head",
  citizenship: "citizenship",
  lengthOfStay: "length_of_stay",
  houseNumber: "house_number",
  streetName: "street_name",
  subdivisionOrPurok: "subdivision_or_purok",
  dateOfBirth: "date_of_birth",
  birthPlace: "birth_place",
  sex: "sex",
  civilStatus: "civil_status",
  sectorCode: "sector_code",
  memberships: "memberships",
  currentlyStudying: "currently_studying",
  highestEducationalAttainment: "highest_educational_attainment",
  educationStatus: "education_status",
  occupation: "occupation",
  employerName: "employer_name",
  dateAccomplished: "date_accomplished",
};

// Residents are matched to their record with these, so replacing the registry without them would make
// everyone Unverified.
const REQUIRED_HEADERS = [RBI_EXCEL_COLUMNS.firstName, RBI_EXCEL_COLUMNS.lastName, RBI_EXCEL_COLUMNS.email];

const DATE_HEADERS = [RBI_EXCEL_COLUMNS.dateOfBirth, RBI_EXCEL_COLUMNS.dateAccomplished];

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[\s_]+/g, "");
}

function toText(value: ExcelCellValue | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return String(value);
  return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
}

function toDate(value: ExcelCellValue | undefined, header: string): string | null {
  if (value === null || value === undefined) return null;

  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === "number") {
    date = new Date(Date.UTC(1899, 11, 30) + value * 24 * 60 * 60 * 1000);
  } else {
    const text = String(value).trim();
    if (!text) return null;
    // Read as UTC so the day doesn't shift with the time zone, e.g. "05-18-1990" as on the form.
    date = new Date(`${text} UTC`);
  }

  if (Number.isNaN(date.getTime())) throw new Error(`RBI ${header} contains an invalid date.`);
  return date.toISOString().slice(0, 10);
}

function formatRbiRow(row: ExcelRow): NewRBIRecord {
  const cells = new Map(Object.entries(row).map(([header, value]) => [normalizeHeader(header), value]));

  const record = Object.fromEntries(
    Object.entries(RBI_EXCEL_COLUMNS).map(([field, header]) => {
      const value = cells.get(normalizeHeader(header));
      return [field, DATE_HEADERS.includes(header) ? toDate(value, header) : toText(value)];
    }),
  ) as NewRBIRecord;

  return { ...record, email: normalizeEmail(record.email) };
}

export async function parseRbiWorkbook(data: ArrayBuffer | Uint8Array): Promise<NewRBIRecord[]> {
  const rows = await extractRows(data, { sheetName: "Sheet1", headerRow: 1 });
  if (rows.length === 0) throw new Error("No RBI records were found in the spreadsheet.");

  // Every row has all the headers, even for its empty cells.
  const headers = new Set(Object.keys(rows[0]).map(normalizeHeader));
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.has(normalizeHeader(header)));
  if (missingHeaders.length > 0) {
    throw new Error(`The spreadsheet is missing these columns: ${missingHeaders.join(", ")}.`);
  }

  return rows.map(formatRbiRow);
}

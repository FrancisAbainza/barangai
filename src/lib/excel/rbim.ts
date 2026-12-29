import type { NewRBIMRecord } from "@/db/schema";
import { normalizeEmail } from "@/lib/normalization";
import { extractRows, type ExcelCellValue, type ExcelRow } from "./extractRows";

// The workbook's column headers. Capital letters, spaces and underscores don't matter when matching.
const RBIM_EXCEL_COLUMNS: Record<keyof NewRBIMRecord, string> = {
  region: "region",
  province: "province",
  householdNumber: "household_number",
  familyNumber: "family_number",
  cityMunicipality: "city_municipality",
  barangay: "barangay",
  householdMemberCount: "number_of_household_members",
  philsysCard: "with_philsys_card",
  lastName: "last_name",
  firstName: "first_name",
  middleName: "middle_name",
  extensionName: "extension_name",
  email: "email",
  mobileNumber: "mobile_number",
  relationshipToHouseholdHead: "relationship_to_household_head",
  houseNumber: "house_number",
  streetName: "street_name",
  subdivisionOrPurok: "subdivision_or_purok",
  dateOfBirth: "date_of_birth",
  birthPlace: "birth_place",
  sex: "sex",
  registeredVoter: "registered_voter",
  civilStatus: "civil_status",
  nationality: "nationality",
  religion: "religion",
  ethnicity: "ethnicity",
  sectorCode: "sector_code",
  currentlyStudying: "currently_studying",
  schoolType: "school_type",
  placeOfSchool: "place_of_school",
  currentSchoolLevel: "current_school_level",
  highestEducationalAttainment: "highest_educational_attainment",
  skillsTrainingInterest: "skills_training_interest",
  skills: "skills",
  occupation: "occupation",
  placeOfWork: "place_of_work",
  workSchedule: "work_schedule",
  monthlyIncome: "monthly_income",
  incomeSource: "income_source",
  workStatus: "work_status",
  memberships: "memberships",
  lengthOfStay: "length_of_stay",
  residentType: "resident_type",
  residenceFiveYearsAgo: "residence_5_years_ago",
  residenceSixMonthsAgo: "residence_6_months_ago",
  dateOfTransfer: "date_of_transfer",
  reasonForLeaving: "reason_for_leaving",
  reasonForTransferring: "reason_for_transferring",
  planToReturn: "plan_to_return",
  residenceInFiveYears: "residence_in_5_years",
  healthFacilityVisited: "health_facility_visited",
  healthVisitReason: "health_visit_reason",
  disabilityType: "disability_type",
  withPwdId: "with_pwd_id",
  pregnancyCount: "number_of_pregnancies",
  livingChildrenCount: "number_of_living_children",
  familyPlanningMethod: "family_planning_method",
  familyPlanningSource: "family_planning_source",
  familyPlanningIntention: "family_planning_intention",
  dateAccomplished: "date_accomplished",
};

// Residents are matched to their record with these, so replacing the registry without them would make
// everyone Unverified.
const REQUIRED_HEADERS = [RBIM_EXCEL_COLUMNS.firstName, RBIM_EXCEL_COLUMNS.lastName, RBIM_EXCEL_COLUMNS.email];

const DATE_HEADERS = [RBIM_EXCEL_COLUMNS.dateOfBirth, RBIM_EXCEL_COLUMNS.dateAccomplished];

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

// Excel turns a typed "June 2020" into a date, so this turns it back.
function toMonth(value: ExcelCellValue | undefined): string | null {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return toText(value);
  return value.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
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

  if (Number.isNaN(date.getTime())) throw new Error(`RBIM ${header} contains an invalid date.`);
  return date.toISOString().slice(0, 10);
}

function formatRbimRow(row: ExcelRow): NewRBIMRecord {
  const cells = new Map(Object.entries(row).map(([header, value]) => [normalizeHeader(header), value]));

  const record = Object.fromEntries(
    Object.entries(RBIM_EXCEL_COLUMNS).map(([field, header]) => {
      const value = cells.get(normalizeHeader(header));
      if (DATE_HEADERS.includes(header)) return [field, toDate(value, header)];
      return [field, header === RBIM_EXCEL_COLUMNS.dateOfTransfer ? toMonth(value) : toText(value)];
    }),
  ) as NewRBIMRecord;

  return { ...record, email: normalizeEmail(record.email) };
}

export async function parseRbimWorkbook(data: ArrayBuffer | Uint8Array): Promise<NewRBIMRecord[]> {
  const rows = await extractRows(data, { sheetName: "Sheet1", headerRow: 1 });
  if (rows.length === 0) throw new Error("No RBIM records were found in the spreadsheet.");

  // Every row has all the headers, even for its empty cells.
  const headers = new Set(Object.keys(rows[0]).map(normalizeHeader));
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.has(normalizeHeader(header)));
  if (missingHeaders.length > 0) {
    throw new Error(`The spreadsheet is missing these columns: ${missingHeaders.join(", ")}.`);
  }

  return rows.map(formatRbimRow);
}

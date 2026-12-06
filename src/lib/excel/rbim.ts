import type { NewRBIMRecord } from "@/db/schema";
import type { ExcelCellValue, ExcelRow } from "./extractRows";

// Edit these source headers when the real RBIM workbook is available.
const RBIM_EXCEL_COLUMNS: Record<keyof NewRBIMRecord, string> = {
  email: "email",
  firstName: "first_name",
  middleName: "middle_name",
  lastName: "last_name",
  nameSuffix: "name_suffix",
  residentialAddress: "residential_address",
  dateOfBirth: "date_of_birth",
  sex: "sex",
  civilStatus: "civil_status",
  sectorCode: "sector_code",
};

function normalizeHeader(header: string): string {
  return header.toLowerCase().replace(/[\s_]+/g, "");
}

function getValue(row: ExcelRow, header: string): ExcelCellValue | undefined {
  const normalizedHeader = normalizeHeader(header);
  const entry = Object.entries(row).find(([key]) => normalizeHeader(key) === normalizedHeader);
  return entry?.[1];
}

function toText(value: ExcelCellValue | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
}

function toDate(value: ExcelCellValue | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("RBIM date_of_birth contains an invalid date.");
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + value * 24 * 60 * 60 * 1000);
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10);
  }
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("RBIM date_of_birth contains an invalid date.");
  }

  const trimmed = value.trim();
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) throw new Error("RBIM date_of_birth contains an invalid date.");
  return parsed.toISOString().slice(0, 10);
}

export function formatRbimRows(rows: ExcelRow[]): NewRBIMRecord[] {
  return rows.map((row, index) => {
    const email = toText(getValue(row, RBIM_EXCEL_COLUMNS.email));
    if (!email) throw new Error(`RBIM data row ${index + 1} is missing an email address.`);

    return {
      email: email.toLowerCase(),
      firstName: toText(getValue(row, RBIM_EXCEL_COLUMNS.firstName)),
      middleName: toText(getValue(row, RBIM_EXCEL_COLUMNS.middleName)),
      lastName: toText(getValue(row, RBIM_EXCEL_COLUMNS.lastName)),
      nameSuffix: toText(getValue(row, RBIM_EXCEL_COLUMNS.nameSuffix)),
      residentialAddress: toText(getValue(row, RBIM_EXCEL_COLUMNS.residentialAddress)),
      dateOfBirth: toDate(getValue(row, RBIM_EXCEL_COLUMNS.dateOfBirth)),
      sex: toText(getValue(row, RBIM_EXCEL_COLUMNS.sex)),
      civilStatus: toText(getValue(row, RBIM_EXCEL_COLUMNS.civilStatus)),
      sectorCode: toText(getValue(row, RBIM_EXCEL_COLUMNS.sectorCode)),
    };
  });
}

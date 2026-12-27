export type ExcelCellValue = string | number | boolean | Date | null;
export type ExcelRow = Record<string, ExcelCellValue>;

type ExtractRowsOptions = {
  sheetName?: string;
  headerRow?: number;
};

function toCellValue(value: unknown): ExcelCellValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  return null;
}

export async function extractRows(
  data: ArrayBuffer | Uint8Array,
  { sheetName = "Sheet1", headerRow = 1 }: ExtractRowsOptions = {}
): Promise<ExcelRow[]> {
  if (!Number.isInteger(headerRow) || headerRow < 1) {
    throw new Error("The header row must be a positive integer.");
  }

  const XLSX = await import("@e965/xlsx");
  const workbook = XLSX.read(new Uint8Array(data), {
    type: "array",
    cellDates: true,
  });
  const worksheet = workbook.Sheets[sheetName];
  if (!worksheet) throw new Error(`Sheet "${sheetName}" not found.`);

  const worksheetRows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    range: headerRow - 1,
    raw: true,
    // Dates come back as UTC midnight. Without this they're midnight in the local time zone, which
    // in the Philippines is still the day before in UTC.
    UTC: true,
    defval: null,
    blankrows: false,
  });
  const [headerValues, ...dataRows] = worksheetRows;
  if (!headerValues?.some((value) => value !== null && value !== undefined && value !== "")) {
    throw new Error(`Header row ${headerRow} is empty.`);
  }

  const headers = headerValues.map((value) => (value === null || value === undefined ? "" : String(value).trim()));

  return dataRows.flatMap((values) => {
    if (!values.some((value) => value !== null && value !== undefined && value !== "")) return [];

    const row: ExcelRow = {};
    headers.forEach((header, index) => {
      if (header) row[header] = toCellValue(values[index]);
    });
    return [row];
  });
}

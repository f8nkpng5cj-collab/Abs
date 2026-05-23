import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { normalizeAttendanceRows } from "@/lib/attendance";

const DEFAULT_SHEET_ID = "1Xw5YjOeXg-4UWRc8vz0NF-7pD1WEVkccuyCg8O0Dq9g";
const DEFAULT_TABS = [
  "UKG",
  "Schedule_UKG",
  "Analysis ABS Team Leader",
  "Analysis 2.0",
  "SHEIN自营员工人数 Headcount"
];

type RawRow = Record<string, string | number | null | undefined>;

function sheetCsvUrl(sheetId: string, sheetName: string) {
  return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetName)}`;
}

async function fetchSheetCsv(sheetId: string, sheetName: string) {
  const response = await fetch(sheetCsvUrl(sheetId, sheetName), { cache: "no-store" });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`Google Sheets returned HTTP ${response.status} for tab '${sheetName}'.`);
  }

  const lower = text.slice(0, 500).toLowerCase();
  if (lower.includes("<!doctype html") || lower.includes("<html") || lower.includes("sign in")) {
    throw new Error(`Tab '${sheetName}' did not return CSV. Confirm the sheet is shared as view-only with the link, or publish it to the web.`);
  }

  if (!text.trim()) {
    throw new Error(`Tab '${sheetName}' returned an empty CSV.`);
  }

  return text;
}

function parseCsv(csv: string): RawRow[] {
  const parsed = Papa.parse<RawRow>(csv, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim()
  });

  if (parsed.errors.length) {
    const firstError = parsed.errors[0];
    throw new Error(`CSV parsing error at row ${firstError.row ?? "unknown"}: ${firstError.message}`);
  }

  return parsed.data.filter((row) => Object.values(row).some((value) => String(value ?? "").trim() !== ""));
}

function getCandidateTabs(request: NextRequest) {
  const typedSheet = request.nextUrl.searchParams.get("sheet")?.trim();
  if (typedSheet) return [typedSheet];

  return (process.env.GOOGLE_SHEET_TABS ?? DEFAULT_TABS.join(","))
    .split(",")
    .map((tab) => tab.trim())
    .filter(Boolean);
}

export async function GET(request: NextRequest) {
  const requiredToken = process.env.DASHBOARD_TOKEN?.trim();
  if (requiredToken) {
    const providedToken = request.headers.get("x-dashboard-token") ?? request.nextUrl.searchParams.get("token") ?? "";
    if (providedToken !== requiredToken) {
      return NextResponse.json({ error: "Unauthorized dashboard token." }, { status: 401 });
    }
  }

  const sheetId = request.nextUrl.searchParams.get("sheetId")?.trim() || process.env.GOOGLE_SHEET_ID || DEFAULT_SHEET_ID;
  const candidateTabs = getCandidateTabs(request);
  const errors: string[] = [];

  for (const sheetName of candidateTabs) {
    try {
      const csv = await fetchSheetCsv(sheetId, sheetName);
      const rows = parseCsv(csv);

      if (rows.length === 0) {
        throw new Error(`Tab '${sheetName}' has no data rows after parsing.`);
      }

      const normalized = normalizeAttendanceRows(rows);
      if (normalized.records.length === 0 || normalized.detectedColumns.dateColumns.length === 0) {
        throw new Error(`Tab '${sheetName}' was loaded, but no attendance day columns were detected.`);
      }

      return NextResponse.json({
        meta: {
          sheetId,
          sheetName,
          fetchedAt: new Date().toISOString(),
          rawRows: rows.length,
          records: normalized.records.length,
          dateColumns: normalized.detectedColumns.dateColumns.length,
          detectedColumns: normalized.detectedColumns,
          warnings: normalized.warnings,
          statusLegend: normalized.statusLegend
        },
        records: normalized.records,
        rules: normalized.rules
      });
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return NextResponse.json(
    {
      error: "Could not load attendance data from the configured sheet tabs.",
      triedTabs: candidateTabs,
      details: errors
    },
    { status: 400 }
  );
}

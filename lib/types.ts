export type AttendanceKind =
  | "present"
  | "absence"
  | "schedule_off"
  | "extra_off"
  | "vacation"
  | "leave"
  | "inactive"
  | "overtime"
  | "unknown";

export type GroupDimension =
  | "company"
  | "business"
  | "process"
  | "teamLeader"
  | "supervisor"
  | "manager"
  | "functionName"
  | "status"
  | "gender";

export type AttendanceRecord = {
  employeeId: string;
  name: string;
  gender: string;
  status: string;
  functionName: string;
  company: string;
  business: string;
  process: string;
  teamLeader: string;
  supervisor: string;
  manager: string;
  date: string | null;
  dateLabel: string;
  month: string;
  isoWeek: string;
  rawValue: string;
  kind: AttendanceKind;
  countsAsExpected: boolean;
  countsAsAbsence: boolean;
};

export type EmployeeMonthRule = {
  employeeId: string;
  name: string;
  gender: string;
  status: string;
  company: string;
  business: string;
  process: string;
  teamLeader: string;
  supervisor: string;
  manager: string;
  month: string;
  extraOffDays: number;
  overtimeWeeks: number;
  expectedExtraOffDays: number;
  balance: number;
  severity: "ok" | "warning" | "critical";
  note: string;
};

export type DetectedColumns = {
  employeeId?: string;
  name?: string;
  gender?: string;
  status?: string;
  functionName?: string;
  company?: string;
  business?: string;
  process?: string;
  teamLeader?: string;
  supervisor?: string;
  manager?: string;
  dateColumns: string[];
};

export type AttendancePayload = {
  meta: {
    sheetId: string;
    sheetName: string;
    fetchedAt: string;
    rawRows: number;
    records: number;
    dateColumns: number;
    detectedColumns: DetectedColumns;
    warnings: string[];
    statusLegend: Record<string, string[]>;
  };
  records: AttendanceRecord[];
  rules: EmployeeMonthRule[];
};

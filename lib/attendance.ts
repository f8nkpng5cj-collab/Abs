import type { AttendanceKind, AttendanceRecord, DetectedColumns, EmployeeMonthRule } from "./types";

type RawRow = Record<string, string | number | null | undefined>;

type ColumnAliases = Record<string, string[]>;

const columnAliases: ColumnAliases = {
  employeeId: [
    "matricula", "matrícula", "employee id", "employeeid", "registration", "id", "badge", "工号", "员工编号", "编号"
  ],
  name: ["nome", "name", "employee name", "colaborador", "funcionario", "funcionário", "姓名", "员工姓名"],
  gender: ["sexo", "gender", "female/male", "male/female", "genero", "gênero", "性别"],
  status: ["status", "situação", "situacao", "active", "ativo", "inactive", "员工状态", "状态"],
  functionName: ["função", "funcao", "function", "cargo", "position", "role", "岗位", "职位"],
  company: ["empresa", "company", "agency", "fornecedor", "vendor", "agencies", "公司", "供应商"],
  business: ["business", "negócio", "negocio", "area", "área", "业务"],
  process: ["processo", "process", "flow", "operation", "流程", "工序"],
  teamLeader: ["team leader", "teamleader", "tl", "líder", "lider", "leader", "组长", "班组长"],
  supervisor: ["supervisor", "spv", "主管"],
  manager: ["manager", "gerente", "mgr", "经理"]
};

const statusLegend: Record<AttendanceKind, string[]> = {
  present: ["P", "PRESENT", "PRESENTE", "WORK", "WORKED", "NORMAL", "OK", "TRABALHOU", "出勤", "上班"],
  absence: ["A", "ABS", "ABSENCE", "ABSENT", "FALTA", "FALTOU", "NO SHOW", "NCNS", "缺勤", "旷工"],
  schedule_off: ["F", "OFF", "SO", "SCHEDULE OFF", "REST", "REST DAY", "DSR", "FOLGA", "DAY OFF", "休息", "休"],
  extra_off: ["FE", "EXTRA OFF", "FOLGA EXTRA", "COMP OFF", "COMPENSATORY OFF", "BANK OFF", "BANCO DE HORAS", "补休", "调休"],
  vacation: ["VAC", "V", "VACATION", "FÉRIAS", "FERIAS", "ANNUAL LEAVE", "年假", "休假"],
  leave: ["ALT", "LEAVE", "LICENÇA", "LICENCA", "AFASTADO", "MEDICAL", "INSS", "MATERNITY", "PATERNITY", "病假", "产假"],
  inactive: ["INACTIVE", "INATIVO", "TERMINATED", "SAIU", "END OF CONTRACT", "RESCINDED", "离职"],
  overtime: ["OT", "OVERTIME", "HE", "HORA EXTRA", "EXTRA", "加班"],
  unknown: []
};

const inactiveEmployeeSignals = ["inactive", "inativo", "terminated", "saiu", "desligado", "end of contract", "离职"];
const femaleSignals = ["f", "female", "mulher", "feminino", "女"];

function normalizeText(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function clean(value: unknown): string {
  return String(value ?? "").trim();
}

function keyOf(header: string): string {
  return normalizeText(header).replace(/[\s_\-./()]+/g, " ").trim();
}

function findColumn(headers: string[], aliases: string[]): string | undefined {
  const normalized = headers.map((h) => ({ original: h, key: keyOf(h) }));
  const aliasKeys = aliases.map(keyOf);

  for (const alias of aliasKeys) {
    const exact = normalized.find((h) => h.key === alias);
    if (exact) return exact.original;
  }

  for (const alias of aliasKeys) {
    const included = normalized.find((h) => h.key.includes(alias) || alias.includes(h.key));
    if (included) return included.original;
  }

  return undefined;
}

function parseBrazilianDate(text: string): Date | null {
  const cleaned = clean(text);
  const br = cleaned.match(/(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?/);
  if (br) {
    const day = Number(br[1]);
    const month = Number(br[2]);
    const yearRaw = br[3] ? Number(br[3]) : new Date().getFullYear();
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) return date;
  }

  const iso = cleaned.match(/(20\d{2}|19\d{2})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day) return date;
  }

  return null;
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function monthKey(date: Date | null, fallback: string): string {
  if (!date) return fallback || "Unknown month";
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function isoWeekKey(date: Date | null, fallback: string): string {
  if (!date) return fallback || "Unknown week";
  const tmp = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((tmp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${tmp.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function classifyAttendance(value: unknown): AttendanceKind {
  const raw = clean(value);
  if (!raw) return "unknown";
  const normalized = normalizeText(raw).replace(/\s+/g, " ").toUpperCase();

  const kindOrder: AttendanceKind[] = [
    "extra_off", "schedule_off", "vacation", "leave", "inactive", "overtime", "absence", "present"
  ];

  for (const kind of kindOrder) {
    const items = statusLegend[kind];
    if (items.some((item) => normalized === normalizeText(item).toUpperCase())) return kind;
  }

  for (const kind of kindOrder) {
    const items = statusLegend[kind];
    if (items.some((item) => normalized.includes(normalizeText(item).toUpperCase()))) return kind;
  }

  if (/^\d+(\.\d+)?$/.test(normalized)) return Number(normalized) > 0 ? "present" : "unknown";
  return "unknown";
}

function detectDateColumns(headers: string[], mappedColumns: string[]): string[] {
  const mapped = new Set(mappedColumns.filter(Boolean));
  const direct = headers.filter((header) => !mapped.has(header) && parseBrazilianDate(header));
  if (direct.length > 0) return direct;

  return headers.filter((header) => {
    if (mapped.has(header)) return false;
    const key = keyOf(header);
    return /^(day|dia)\s*\d{1,2}$/.test(key) || /^\d{1,2}$/.test(key);
  });
}

function valueFrom(row: RawRow, column?: string, fallback = "Not informed"): string {
  if (!column) return fallback;
  const value = clean(row[column]);
  return value || fallback;
}

function isInactiveEmployee(status: string): boolean {
  const normalized = normalizeText(status);
  return inactiveEmployeeSignals.some((signal) => normalized.includes(signal));
}

function isFemale(gender: string): boolean {
  const normalized = normalizeText(gender);
  return femaleSignals.includes(normalized) || femaleSignals.some((signal) => normalized.includes(signal));
}

export function normalizeAttendanceRows(rawRows: RawRow[]) {
  const headers = Object.keys(rawRows[0] ?? {});
  const detected: DetectedColumns = {
    employeeId: findColumn(headers, columnAliases.employeeId),
    name: findColumn(headers, columnAliases.name),
    gender: findColumn(headers, columnAliases.gender),
    status: findColumn(headers, columnAliases.status),
    functionName: findColumn(headers, columnAliases.functionName),
    company: findColumn(headers, columnAliases.company),
    business: findColumn(headers, columnAliases.business),
    process: findColumn(headers, columnAliases.process),
    teamLeader: findColumn(headers, columnAliases.teamLeader),
    supervisor: findColumn(headers, columnAliases.supervisor),
    manager: findColumn(headers, columnAliases.manager),
    dateColumns: []
  };

  const mappedColumns = Object.values(detected).filter((v): v is string => typeof v === "string");
  detected.dateColumns = detectDateColumns(headers, mappedColumns);

  const warnings: string[] = [];
  if (!detected.name) warnings.push("Name column was not detected. Check if the header includes Name/Nome/姓名.");
  if (!detected.employeeId) warnings.push("Employee ID column was not detected. The app will use the row number as temporary ID.");
  if (!detected.dateColumns.length) warnings.push("No attendance date columns were detected. Check if day columns use dd/mm/yyyy, yyyy-mm-dd or day numbers.");
  if (!detected.teamLeader) warnings.push("Team Leader column was not detected, this stratification will show 'Not informed'.");
  if (!detected.supervisor) warnings.push("Supervisor column was not detected, this stratification will show 'Not informed'.");
  if (!detected.manager) warnings.push("Manager column was not detected, this stratification will show 'Not informed'.");

  const records: AttendanceRecord[] = [];

  rawRows.forEach((row, rowIndex) => {
    const employeeId = valueFrom(row, detected.employeeId, `row-${rowIndex + 1}`);
    const name = valueFrom(row, detected.name, `Employee ${rowIndex + 1}`);
    const gender = valueFrom(row, detected.gender);
    const status = valueFrom(row, detected.status, "Active");
    const functionName = valueFrom(row, detected.functionName);
    const company = valueFrom(row, detected.company);
    const business = valueFrom(row, detected.business);
    const process = valueFrom(row, detected.process);
    const teamLeader = valueFrom(row, detected.teamLeader);
    const supervisor = valueFrom(row, detected.supervisor);
    const manager = valueFrom(row, detected.manager);

    const employeeInactive = isInactiveEmployee(status);

    detected.dateColumns.forEach((column) => {
      const rawValue = clean(row[column]);
      const date = parseBrazilianDate(column);
      const kind = employeeInactive ? "inactive" : classifyAttendance(rawValue);
      const countsAsAbsence = kind === "absence";
      const countsAsExpected = kind === "present" || kind === "absence" || kind === "overtime";

      records.push({
        employeeId,
        name,
        gender,
        status,
        functionName,
        company,
        business,
        process,
        teamLeader,
        supervisor,
        manager,
        date: date ? isoDate(date) : null,
        dateLabel: column,
        month: monthKey(date, "Unknown month"),
        isoWeek: isoWeekKey(date, "Unknown week"),
        rawValue,
        kind,
        countsAsExpected,
        countsAsAbsence
      });
    });
  });

  const rules = buildRuleChecks(records);
  return { records, rules, detectedColumns: detected, warnings, statusLegend };
}

function buildRuleChecks(records: AttendanceRecord[]): EmployeeMonthRule[] {
  const map = new Map<string, AttendanceRecord[]>();

  records.forEach((record) => {
    if (record.kind === "inactive" || record.month === "Unknown month") return;
    const key = `${record.employeeId}||${record.month}`;
    const list = map.get(key) ?? [];
    list.push(record);
    map.set(key, list);
  });

  return Array.from(map.values()).map((items) => {
    const first = items[0];
    const extraOffDays = items.filter((item) => item.kind === "extra_off").length;
    const overtimeWeeks = new Set(items.filter((item) => item.kind === "overtime").map((item) => item.isoWeek)).size;
    const baseEntitlement = isFemale(first.gender) ? 2 : 1;
    const expectedExtraOffDays = baseEntitlement + overtimeWeeks;
    const balance = extraOffDays - expectedExtraOffDays;
    const severity = balance < 0 ? "critical" : balance > 2 ? "warning" : "ok";
    const note =
      balance < 0
        ? `Missing ${Math.abs(balance)} additional off day(s) based on current rule.`
        : balance > 2
          ? `Extra off days are ${balance} above expected. Check if codes were used correctly.`
          : "Within expected rule.";

    return {
      employeeId: first.employeeId,
      name: first.name,
      gender: first.gender,
      status: first.status,
      company: first.company,
      business: first.business,
      process: first.process,
      teamLeader: first.teamLeader,
      supervisor: first.supervisor,
      manager: first.manager,
      month: first.month,
      extraOffDays,
      overtimeWeeks,
      expectedExtraOffDays,
      balance,
      severity,
      note
    };
  });
}

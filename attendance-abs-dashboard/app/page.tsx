"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { AttendancePayload, AttendanceRecord, EmployeeMonthRule, GroupDimension } from "@/lib/types";

type PeriodMode = "month" | "week";

type Summary = {
  label: string;
  expected: number;
  absences: number;
  present: number;
  overtime: number;
  scheduleOff: number;
  extraOff: number;
  vacation: number;
  leave: number;
  unknown: number;
  rate: number;
  employees: number;
};

type EmployeeSummary = Summary & {
  employeeId: string;
  name: string;
  company: string;
  business: string;
  process: string;
  teamLeader: string;
  supervisor: string;
  manager: string;
  functionName: string;
  gender: string;
  status: string;
};

type GroupSummary = Summary & {
  group: string;
};

const groupOptions: { value: GroupDimension; label: string }[] = [
  { value: "company", label: "Company" },
  { value: "business", label: "Business" },
  { value: "process", label: "Process" },
  { value: "teamLeader", label: "Team Leader" },
  { value: "supervisor", label: "Supervisor" },
  { value: "manager", label: "Manager" },
  { value: "functionName", label: "Function" },
  { value: "status", label: "Status" },
  { value: "gender", label: "Gender" }
];

const suggestedTabs = ["UKG", "Schedule_UKG", "Analysis ABS Team Leader", "Analysis 2.0", "SHEIN自营员工人数 Headcount"];

function pct(value: number) {
  if (!Number.isFinite(value)) return "0.0%";
  return `${(value * 100).toFixed(1)}%`;
}

function num(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function periodKey(record: AttendanceRecord, mode: PeriodMode) {
  return mode === "month" ? record.month : record.isoWeek;
}

function buildSummary(records: AttendanceRecord[], label = "Total"): Summary {
  const employees = new Set(records.map((record) => record.employeeId));
  const expected = records.filter((record) => record.countsAsExpected).length;
  const absences = records.filter((record) => record.countsAsAbsence).length;
  const present = records.filter((record) => record.kind === "present").length;
  const overtime = records.filter((record) => record.kind === "overtime").length;
  const scheduleOff = records.filter((record) => record.kind === "schedule_off").length;
  const extraOff = records.filter((record) => record.kind === "extra_off").length;
  const vacation = records.filter((record) => record.kind === "vacation").length;
  const leave = records.filter((record) => record.kind === "leave").length;
  const unknown = records.filter((record) => record.kind === "unknown").length;
  return {
    label,
    expected,
    absences,
    present,
    overtime,
    scheduleOff,
    extraOff,
    vacation,
    leave,
    unknown,
    rate: expected ? absences / expected : 0,
    employees: employees.size
  };
}

function summarizeByGroup(records: AttendanceRecord[], groupBy: GroupDimension): GroupSummary[] {
  const map = new Map<string, AttendanceRecord[]>();
  records.forEach((record) => {
    const group = record[groupBy] || "Not informed";
    const list = map.get(group) ?? [];
    list.push(record);
    map.set(group, list);
  });

  return Array.from(map.entries())
    .map(([group, groupRecords]) => ({ ...buildSummary(groupRecords, group), group }))
    .sort((a, b) => b.rate - a.rate || b.absences - a.absences);
}

function summarizeEmployees(records: AttendanceRecord[]): EmployeeSummary[] {
  const map = new Map<string, AttendanceRecord[]>();
  records.forEach((record) => {
    const list = map.get(record.employeeId) ?? [];
    list.push(record);
    map.set(record.employeeId, list);
  });

  return Array.from(map.entries())
    .map(([employeeId, employeeRecords]) => {
      const first = employeeRecords[0];
      return {
        ...buildSummary(employeeRecords, first.name),
        employeeId,
        name: first.name,
        company: first.company,
        business: first.business,
        process: first.process,
        teamLeader: first.teamLeader,
        supervisor: first.supervisor,
        manager: first.manager,
        functionName: first.functionName,
        gender: first.gender,
        status: first.status
      };
    })
    .sort((a, b) => b.absences - a.absences || b.rate - a.rate || b.expected - a.expected);
}

function summarizeTimeline(records: AttendanceRecord[], mode: PeriodMode) {
  const map = new Map<string, AttendanceRecord[]>();
  records.forEach((record) => {
    const key = periodKey(record, mode);
    const list = map.get(key) ?? [];
    list.push(record);
    map.set(key, list);
  });

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => {
      const summary = buildSummary(list, key);
      return {
        period: key,
        absences: summary.absences,
        expected: summary.expected,
        rate: Number((summary.rate * 100).toFixed(2)),
        employees: summary.employees
      };
    });
}

function buildPareto(employees: EmployeeSummary[]) {
  const top = employees.filter((item) => item.absences > 0).slice(0, 20);
  const totalAbsences = top.reduce((sum, item) => sum + item.absences, 0);
  let cumulative = 0;

  return top.map((item) => {
    cumulative += item.absences;
    return {
      name: item.name.length > 16 ? `${item.name.slice(0, 16)}...` : item.name,
      fullName: item.name,
      absences: item.absences,
      rate: Number((item.rate * 100).toFixed(2)),
      cumulative: totalAbsences ? Number(((cumulative / totalAbsences) * 100).toFixed(1)) : 0
    };
  });
}

function uniqueSorted(records: AttendanceRecord[], field: GroupDimension) {
  return Array.from(new Set(records.map((record) => record[field]).filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function filterRecords(records: AttendanceRecord[], filters: Record<string, string>, selectedPeriod: string, mode: PeriodMode) {
  return records.filter((record) => {
    if (selectedPeriod !== "All" && periodKey(record, mode) !== selectedPeriod) return false;
    for (const [key, value] of Object.entries(filters)) {
      if (value !== "All" && String(record[key as GroupDimension] ?? "") !== value) return false;
    }
    return true;
  });
}

function filterRules(rules: EmployeeMonthRule[], records: AttendanceRecord[], filters: Record<string, string>, selectedPeriod: string, mode: PeriodMode) {
  const validEmployees = new Set(filterRecords(records, filters, "All", mode).map((record) => record.employeeId));
  return rules.filter((rule) => {
    if (!validEmployees.has(rule.employeeId)) return false;
    if (mode === "month" && selectedPeriod !== "All" && rule.month !== selectedPeriod) return false;
    return true;
  });
}

function Card({ title, value, subtitle }: { title: string; value: string; subtitle: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
      <p className="text-sm font-medium text-slate-500">{title}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{value}</p>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
    </div>
  );
}

function SelectBox({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-slate-400"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">{text}</div>;
}

export default function DashboardPage() {
  const [payload, setPayload] = useState<AttendancePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState("UKG");
  const [token, setToken] = useState("");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [selectedPeriod, setSelectedPeriod] = useState("All");
  const [groupBy, setGroupBy] = useState<GroupDimension>("teamLeader");
  const [filters, setFilters] = useState<Record<string, string>>({
    company: "All",
    business: "All",
    process: "All",
    teamLeader: "All",
    supervisor: "All",
    manager: "All"
  });

  async function loadData() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (sheet.trim()) params.set("sheet", sheet.trim());
      const response = await fetch(`/api/attendance?${params.toString()}`, {
        headers: token ? { "x-dashboard-token": token } : undefined,
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ? `${data.error} ${data.details ? data.details.join(" | ") : ""}` : "Failed to load data.");
      setPayload(data);
      localStorage.setItem("dashboard-token", token);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPayload(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const savedToken = localStorage.getItem("dashboard-token");
    if (savedToken) setToken(savedToken);
  }, []);

  const records = payload?.records ?? [];

  const periods = useMemo(() => {
    const values = Array.from(new Set(records.map((record) => periodKey(record, periodMode)))).sort((a, b) => a.localeCompare(b));
    return ["All", ...values];
  }, [records, periodMode]);

  useEffect(() => {
    setSelectedPeriod("All");
  }, [periodMode, payload?.meta.sheetName]);

  const filteredRecords = useMemo(() => filterRecords(records, filters, selectedPeriod, periodMode), [records, filters, selectedPeriod, periodMode]);
  const overall = useMemo(() => buildSummary(filteredRecords), [filteredRecords]);
  const timeline = useMemo(() => summarizeTimeline(filterRecords(records, filters, "All", periodMode), periodMode), [records, filters, periodMode]);
  const grouped = useMemo(() => summarizeByGroup(filteredRecords, groupBy), [filteredRecords, groupBy]);
  const employees = useMemo(() => summarizeEmployees(filteredRecords), [filteredRecords]);
  const pareto = useMemo(() => buildPareto(employees), [employees]);
  const ruleRows = useMemo(() => filterRules(payload?.rules ?? [], records, filters, selectedPeriod, periodMode), [payload?.rules, records, filters, selectedPeriod, periodMode]);
  const ruleAlerts = ruleRows.filter((rule) => rule.severity !== "ok").sort((a, b) => a.balance - b.balance).slice(0, 25);

  const filterOptions = useMemo(() => {
    return {
      company: ["All", ...uniqueSorted(records, "company")],
      business: ["All", ...uniqueSorted(records, "business")],
      process: ["All", ...uniqueSorted(records, "process")],
      teamLeader: ["All", ...uniqueSorted(records, "teamLeader")],
      supervisor: ["All", ...uniqueSorted(records, "supervisor")],
      manager: ["All", ...uniqueSorted(records, "manager")]
    };
  }, [records]);

  const insights = useMemo(() => {
    const validGroups = grouped.filter((item) => item.expected >= 5);
    const worstGroup = validGroups[0];
    const topEmployee = employees.find((employee) => employee.absences > 0);
    const latest = timeline[timeline.length - 1];
    const previous = timeline[timeline.length - 2];
    const delta = latest && previous ? latest.rate - previous.rate : 0;

    return { worstGroup, topEmployee, latest, previous, delta };
  }, [grouped, employees, timeline]);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <section className="mx-auto max-w-7xl space-y-6">
        <div className="rounded-3xl bg-slate-950 p-6 text-white shadow-soft sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-sm font-semibold uppercase tracking-[0.25em] text-slate-300">Self Run Attendance Control</p>
              <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Absenteeism dashboard</h1>
              <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">
                Weekly and monthly visibility by company, business, process, Team Leader, Supervisor and Manager. The API removes CPF from the output and classifies attendance codes into absence, present, schedule off, extra off, vacation, leave and overtime.
              </p>
            </div>
            <div className="grid min-w-full gap-3 rounded-2xl bg-white/10 p-4 lg:min-w-[430px]">
              <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                <label>
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">Google Sheet tab</span>
                  <input
                    value={sheet}
                    onChange={(event) => setSheet(event.target.value)}
                    list="suggested-tabs"
                    className="mt-1 w-full rounded-xl border border-white/20 bg-white/90 px-3 py-2 text-sm text-slate-950 outline-none"
                    placeholder="UKG"
                  />
                  <datalist id="suggested-tabs">
                    {suggestedTabs.map((tab) => (
                      <option key={tab} value={tab} />
                    ))}
                  </datalist>
                </label>
                <button
                  onClick={loadData}
                  disabled={loading}
                  className="self-end rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? "Loading..." : "Load"}
                </button>
              </div>
              <label>
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">Dashboard token, optional</span>
                <input
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/20 bg-white/90 px-3 py-2 text-sm text-slate-950 outline-none"
                  placeholder="Only if DASHBOARD_TOKEN is configured in Vercel"
                  type="password"
                />
              </label>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <strong>Data load error:</strong> {error}
          </div>
        )}

        {!payload && !error && (
          <EmptyState text="Type the tab name that contains the employee attendance detail and click Load. If the sheet is private, share it as view-only with the link or publish only the data tab to the web." />
        )}

        {payload && (
          <>
            <div className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft lg:grid-cols-6">
              <SelectBox label="Period type" value={periodMode} onChange={(value) => setPeriodMode(value as PeriodMode)} options={["month", "week"]} />
              <SelectBox label="Period" value={selectedPeriod} onChange={setSelectedPeriod} options={periods} />
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Group by</span>
                <select
                  value={groupBy}
                  onChange={(event) => setGroupBy(event.target.value as GroupDimension)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-slate-400"
                >
                  {groupOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <SelectBox label="Company" value={filters.company} onChange={(value) => setFilters((prev) => ({ ...prev, company: value }))} options={filterOptions.company} />
              <SelectBox label="Business" value={filters.business} onChange={(value) => setFilters((prev) => ({ ...prev, business: value }))} options={filterOptions.business} />
              <SelectBox label="Process" value={filters.process} onChange={(value) => setFilters((prev) => ({ ...prev, process: value }))} options={filterOptions.process} />
              <SelectBox label="Team Leader" value={filters.teamLeader} onChange={(value) => setFilters((prev) => ({ ...prev, teamLeader: value }))} options={filterOptions.teamLeader} />
              <SelectBox label="Supervisor" value={filters.supervisor} onChange={(value) => setFilters((prev) => ({ ...prev, supervisor: value }))} options={filterOptions.supervisor} />
              <SelectBox label="Manager" value={filters.manager} onChange={(value) => setFilters((prev) => ({ ...prev, manager: value }))} options={filterOptions.manager} />
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <Card title="Absenteeism rate" value={pct(overall.rate)} subtitle={`${num(overall.absences)} absences over ${num(overall.expected)} expected days`} />
              <Card title="Employees in view" value={num(overall.employees)} subtitle={`${payload.meta.rawRows} raw rows loaded from ${payload.meta.sheetName}`} />
              <Card title="Schedule and extra off" value={num(overall.scheduleOff + overall.extraOff)} subtitle={`${num(overall.extraOff)} additional off days detected`} />
              <Card title="Vacation and leave" value={num(overall.vacation + overall.leave)} subtitle={`${num(overall.unknown)} unknown codes to review`} />
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <div className="mb-4 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-semibold">Absenteeism trend</h2>
                    <p className="text-sm text-slate-500">Shows rate by selected weekly or monthly period.</p>
                  </div>
                </div>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={timeline} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="period" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(value, name) => [name === "rate" ? `${value}%` : value, name]} />
                      <Line type="monotone" dataKey="rate" strokeWidth={3} dot={false} name="Absenteeism %" />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <h2 className="text-lg font-semibold">Auto analysis</h2>
                <div className="mt-4 space-y-3 text-sm leading-6 text-slate-600">
                  <p>
                    <strong className="text-slate-950">Worst group:</strong> {insights.worstGroup ? `${insights.worstGroup.group} with ${pct(insights.worstGroup.rate)} and ${num(insights.worstGroup.absences)} absences.` : "No group with enough expected days yet."}
                  </p>
                  <p>
                    <strong className="text-slate-950">Top offender:</strong> {insights.topEmployee ? `${insights.topEmployee.name}, ${num(insights.topEmployee.absences)} absences, ${pct(insights.topEmployee.rate)} rate.` : "No absence found in this view."}
                  </p>
                  <p>
                    <strong className="text-slate-950">Latest trend:</strong> {insights.latest && insights.previous ? `${insights.latest.period} closed at ${insights.latest.rate.toFixed(1)}%, ${insights.delta >= 0 ? "up" : "down"} ${Math.abs(insights.delta).toFixed(1)} p.p. vs ${insights.previous.period}.` : "Need at least two periods to compare."}
                  </p>
                  <p>
                    <strong className="text-slate-950">Rule alerts:</strong> {ruleRows.filter((rule) => rule.severity !== "ok").length} people/month combinations outside the additional off rule.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <h2 className="text-lg font-semibold">Pareto, top absenteeism offenders</h2>
                <p className="text-sm text-slate-500">Bars show absence count. Line shows cumulative contribution among top 20.</p>
                <div className="mt-4 h-96">
                  {pareto.length ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pareto} margin={{ top: 10, right: 20, left: 0, bottom: 70 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" interval={0} angle={-45} textAnchor="end" tick={{ fontSize: 11 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 12 }} />
                        <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 12 }} domain={[0, 100]} />
                        <Tooltip formatter={(value, name) => [name === "cumulative" ? `${value}%` : value, name]} labelFormatter={(label, data) => data?.[0]?.payload?.fullName ?? label} />
                        <Bar yAxisId="left" dataKey="absences" name="Absences" radius={[8, 8, 0, 0]}>
                          {pareto.map((entry, index) => (
                            <Cell key={`cell-${entry.name}`} opacity={index < 5 ? 1 : 0.72} />
                          ))}
                        </Bar>
                        <Line yAxisId="right" type="monotone" dataKey="cumulative" name="Cumulative" strokeWidth={3} dot={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyState text="No absences found for the selected filter." />
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <h2 className="text-lg font-semibold">Stratification by {groupOptions.find((option) => option.value === groupBy)?.label}</h2>
                <div className="mt-4 max-h-96 overflow-auto rounded-2xl border border-slate-100">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Group</th>
                        <th className="px-4 py-3">Rate</th>
                        <th className="px-4 py-3">Absences</th>
                        <th className="px-4 py-3">Expected</th>
                        <th className="px-4 py-3">Employees</th>
                        <th className="px-4 py-3">Unknown</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grouped.map((row) => (
                        <tr key={row.group} className="border-t border-slate-100">
                          <td className="px-4 py-3 font-medium text-slate-950">{row.group}</td>
                          <td className="px-4 py-3">{pct(row.rate)}</td>
                          <td className="px-4 py-3">{num(row.absences)}</td>
                          <td className="px-4 py-3">{num(row.expected)}</td>
                          <td className="px-4 py-3">{num(row.employees)}</td>
                          <td className="px-4 py-3">{num(row.unknown)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
              <h2 className="text-lg font-semibold">Top offenders by employee</h2>
              <p className="text-sm text-slate-500">CPF is intentionally not returned by the API. Use employee ID only for internal follow-up.</p>
              <div className="mt-4 max-h-[520px] overflow-auto rounded-2xl border border-slate-100">
                <table className="w-full min-w-[1200px] text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">ID</th>
                      <th className="px-4 py-3">Rate</th>
                      <th className="px-4 py-3">Absences</th>
                      <th className="px-4 py-3">Expected</th>
                      <th className="px-4 py-3">Company</th>
                      <th className="px-4 py-3">Process</th>
                      <th className="px-4 py-3">Team Leader</th>
                      <th className="px-4 py-3">Supervisor</th>
                      <th className="px-4 py-3">Manager</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employees.slice(0, 50).map((row) => (
                      <tr key={row.employeeId} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-medium text-slate-950">{row.name}</td>
                        <td className="px-4 py-3">{row.employeeId}</td>
                        <td className="px-4 py-3">{pct(row.rate)}</td>
                        <td className="px-4 py-3">{num(row.absences)}</td>
                        <td className="px-4 py-3">{num(row.expected)}</td>
                        <td className="px-4 py-3">{row.company}</td>
                        <td className="px-4 py-3">{row.process}</td>
                        <td className="px-4 py-3">{row.teamLeader}</td>
                        <td className="px-4 py-3">{row.supervisor}</td>
                        <td className="px-4 py-3">{row.manager}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <h2 className="text-lg font-semibold">Additional off rule check</h2>
                <p className="text-sm text-slate-500">
                  Rule used: 1 additional off per month for everyone, 2 for women, plus 1 credit for each week with overtime. The app only counts codes classified as extra off, such as FE, FOLGA EXTRA, COMP OFF or 调休.
                </p>
                <div className="mt-4 max-h-96 overflow-auto rounded-2xl border border-slate-100">
                  <table className="w-full min-w-[860px] text-left text-sm">
                    <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Employee</th>
                        <th className="px-4 py-3">Month</th>
                        <th className="px-4 py-3">Expected</th>
                        <th className="px-4 py-3">Actual</th>
                        <th className="px-4 py-3">Balance</th>
                        <th className="px-4 py-3">Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ruleAlerts.map((row) => (
                        <tr key={`${row.employeeId}-${row.month}`} className="border-t border-slate-100">
                          <td className="px-4 py-3 font-medium text-slate-950">{row.name}</td>
                          <td className="px-4 py-3">{row.month}</td>
                          <td className="px-4 py-3">{row.expectedExtraOffDays}</td>
                          <td className="px-4 py-3">{row.extraOffDays}</td>
                          <td className="px-4 py-3">{row.balance}</td>
                          <td className="px-4 py-3">{row.note}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!ruleAlerts.length && <div className="p-6 text-center text-sm text-slate-500">No rule exception found in this view.</div>}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft">
                <h2 className="text-lg font-semibold">Data quality and mapping</h2>
                <div className="mt-4 grid gap-3 text-sm text-slate-600">
                  <p><strong className="text-slate-950">Loaded tab:</strong> {payload.meta.sheetName}</p>
                  <p><strong className="text-slate-950">Rows:</strong> {payload.meta.rawRows} raw rows, {payload.meta.records} attendance cells, {payload.meta.dateColumns} date columns.</p>
                  <p><strong className="text-slate-950">Detected columns:</strong> {Object.entries(payload.meta.detectedColumns).filter(([key]) => key !== "dateColumns").map(([key, value]) => `${key}: ${value ?? "not found"}`).join(" | ")}</p>
                  {!!payload.meta.warnings.length && (
                    <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
                      <p className="font-semibold">Warnings</p>
                      <ul className="mt-2 list-disc space-y-1 pl-5">
                        {payload.meta.warnings.map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <p className="font-semibold text-slate-950">Status dictionary</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      {Object.entries(payload.meta.statusLegend).map(([kind, values]) => (
                        <p key={kind}><strong>{kind}:</strong> {values.slice(0, 9).join(", ")}</p>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

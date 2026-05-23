# Attendance Absenteeism Dashboard

Dashboard web for weekly and monthly absenteeism analysis from a Google Sheet attendance control.

## What it does

- Reads a Google Sheet tab by public CSV export.
- Calculates absenteeism rate by week and month.
- Stratifies results by company, business, process, Team Leader, Supervisor, Manager, function, status and gender.
- Shows top offenders and Pareto.
- Flags additional off rule exceptions:
  - 1 additional off day per month for everyone.
  - 2 additional off days per month for women.
  - 1 extra credit for each week where overtime is detected.
- Excludes CPF from the API output.
- Supports optional dashboard token to protect the data endpoint.

## Recommended stack

- Next.js
- TypeScript
- Tailwind CSS
- Recharts
- PapaParse
- Vercel deployment

## Setup locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Vercel setup

1. Upload this folder to a GitHub repository.
2. Import the repository in Vercel.
3. Add the environment variables below in Vercel.
4. Deploy.

```env
GOOGLE_SHEET_ID=1Xw5YjOeXg-4UWRc8vz0NF-7pD1WEVkccuyCg8O0Dq9g
GOOGLE_SHEET_TABS=UKG,Schedule_UKG,Analysis ABS Team Leader,Analysis 2.0,SHEIN自营员工人数 Headcount
DASHBOARD_TOKEN=change-this-password
```

## Important about Google Sheet access

The app uses the Google Sheets public CSV export:

```text
https://docs.google.com/spreadsheets/d/{SHEET_ID}/gviz/tq?tqx=out:csv&sheet={TAB_NAME}
```

This works when the tab is accessible as view-only to anyone with the link, or when the tab is published to the web. If the sheet is private, the API will return an access error.

## Attendance code dictionary

Edit `lib/attendance.ts` if the real sheet uses different codes.

Current logic:

- Absence: `A`, `ABS`, `ABSENCE`, `FALTA`, `NO SHOW`, `NCNS`, `缺勤`, `旷工`
- Present: `P`, `PRESENT`, `PRESENTE`, `WORK`, `TRABALHOU`, `出勤`, `上班`
- Schedule off: `F`, `OFF`, `SO`, `SCHEDULE OFF`, `REST`, `DSR`, `FOLGA`, `休息`
- Extra off: `FE`, `EXTRA OFF`, `FOLGA EXTRA`, `COMP OFF`, `BANCO DE HORAS`, `补休`, `调休`
- Vacation: `VAC`, `V`, `VACATION`, `FÉRIAS`, `FERIAS`, `年假`
- Leave: `ALT`, `LEAVE`, `LICENÇA`, `AFASTADO`, `MEDICAL`, `INSS`, `病假`, `产假`
- Overtime: `OT`, `OVERTIME`, `HE`, `HORA EXTRA`, `加班`

## Absenteeism formula

```text
Absenteeism % = Absence days / Expected scheduled days
```

Expected scheduled days include present, absence and overtime days. The formula excludes schedule off, extra off, vacation, leave and inactive employees.

## Privacy note

The source sheet may contain CPF. The API intentionally does not return CPF to the browser. It still displays names and employee IDs, so do not publish the Vercel URL publicly. Use `DASHBOARD_TOKEN` at minimum.

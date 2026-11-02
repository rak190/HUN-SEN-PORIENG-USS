# Homeroom SEC report

Implemented at `/homeroom/sec`, with a teacher-only sidebar item beside Monthly Reports. The page uses the existing homeroom cards, typography, buttons, and mobile layout. No student/profile/enrollment/health/grade/attendance writes are made.

## Sources and reporting boundaries

| Section                     | Source                                                                                                                                   | Verification required                                                                                                                       |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Assignment/year             | Active authenticated teacher profile → own-school active academic year → nonarchived classes with matching `teacher_id`, school and year | No assignment/failed fetch is never treated as an empty official report                                                                     |
| School header               | `schools.name`, `province`, `district`                                                                                                   | Missing school details appear in completeness warnings                                                                                      |
| Teacher                     | `profiles.full_name`, `qualification_level`, `subject_specialty`, `subject`                                                              | Age, gender, indigenous status, experience and salary grade are export-only fields because these are not established profile columns        |
| Membership                  | Paginated `student_enrollments`, selected class/year, active/enrolled states and active students; deduplicated by student UUID           | Legacy ambiguous membership states excluded with a warning; contradictory duplicates block preview                                          |
| Age                         | `students.date_of_birth` and selected reporting date                                                                                     | Missing/invalid DOB, unknown gender, age below 12 require source correction; no stale persisted age                                         |
| New/promoted vs repeating   | Explicit current `students.status=new/repeater`                                                                                          | Transfer/missing/unknown type requires teacher confirmation for this export; `year_result` is an outcome and does not set admission type    |
| Indigenous                  | Explicit `students.indigenous=yes/no`                                                                                                    | The sample repeats 12–14. Its four bands remain unresolved; age subtotals and totals stay blank                                             |
| Overall disability          | `disability=none/mild/severe`                                                                                                            | A general severity does not identify a disability subtype                                                                                   |
| Orphan                      | Explicit `orphan=yes/no`                                                                                                                 | Missing values remain unknown                                                                                                               |
| Poverty                     | `id_poor=level_1/level_2` establishes a known minimum                                                                                    | `none` does not prove a family is not poor; teacher-confirmed aggregate needed                                                              |
| Other difficulty categories | No verified exact structured source established                                                                                          | Export-only, explicitly confirmed total/female counts; no classification from notes, migration codes, BMI, or broad support-case categories |

Each category is counted independently. Overall disability/health figures represent unique people and are not a sum of potentially overlapping subcategories. No individual health or vulnerability data are returned to the browser. Only enrollment/DOB/gender review identifies students by name.

The date calculates ages against the **current roster**, not historical membership. It must be a real date within the active year and no later than the Phnom Penh current date. Leap-day birthdays follow the existing application convention: March 1 in non-leap years.

Manual pairs require explicit confirmation and integer values with `0 ≤ female ≤ total ≤ class size`, compatible male/female roster counts, and at least the known positive counts. Missing inputs are never converted to zero. Manual confirmations cannot overwrite a fully known structured count.

**All exports currently remain marked drafts** because the school-approved indigenous bands are unresolved. The school must supply the corrected bands before official completeness can be enabled. No guessed correction is implemented. This is deliberate, per the confirmed workflow.

## Template specification and compatibility

`lib/excel/sec-template.json` contains a sanitized ZIP snapshot and explicit specification, extracted from the supplied workbook using `scripts/extract-sec-template.ts`. The unsanitized workbook is not committed. Its SHA-256 identifies the reference without retaining its personal information.

- One worksheet, `Sheet1`, A1:L39; 37 existing merges and 28 formula cells.
- Original cell styles, widths, heights, portrait A4 settings, borders and static Khmer terminology are preserved.
- Four DrawingML objects are retained: SEC oval, signature/date block, explanatory footnotes and gender selection circle. ExcelJS does not reliably round-trip these shapes, so targeted archive updates preserve the original parts.
- Unused shared strings, sample identities/counts/dates, formula caches and personal core metadata are cleared. The stale calculation chain is removed. Formula results are recalculated on opening.
- JSZip 3.10.1, already installed transitively with ExcelJS, is declared directly for the template archive adapter. No additional library is installed.

| Cells                                  | Mapping                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| A2:A5                                  | Year, province/district, school and class                                              |
| D6, E8, D10, K6:K9                     | Teacher name, age, qualification, experience, salary, specialty, subjects              |
| E7/F7 selection drawing; D9/G9 markers | Teacher gender and indigenous selection; static option labels retained                 |
| A11                                    | Reporting year/date                                                                    |
| B15:E24                                | New/promoted and repeating total/female counts, ages 12–20 and 21+                     |
| F15:G24; B25:G25                       | Original formula positions, blank-aware per-age and column totals                      |
| D28:D31; E28:E31                       | Indigenous total/female inputs, withheld pending approved bands                        |
| D32/E32                                | Corrected blank-aware SUM ranges including row 28; no subtotal without all four inputs |
| K14:L25; K27:L32                       | Existing difficulty categories and independent total/female counts                     |
| D39 and signature drawing              | Teacher name, reporting date/place and optional verified lunar date                    |

When an age, gender or registration classification is unresolved, preview shows known subtotals as partial; exported B15:E24 and dependent totals remain blank to avoid presenting partial counts as complete. Unknown difficulty counts are blank. Incomplete exports require acknowledgment and replace the existing title with `សេចក្តីព្រាង — ទិន្នន័យមិនទាន់ពេញលេញ` without moving other content.

## Request contract and security

POST `/api/homeroom/sec/preview` and `/api/homeroom/sec/export` share authentication, school/year/ownership checks, source loading and calculation. Input is strict: reporting date, optional own-class UUID, export-only teacher fields, unresolved registration confirmations, aggregate confirmations, and draft acknowledgment. Clients cannot submit authoritative school/teacher/year permissions or canonical roster counts.

Preview returns the calculated model and a SHA-256 source/input fingerprint. Export reloads and reauthorizes the source, requires the matching fingerprint and draft acknowledgment, and rejects stale previews with HTTP 409. Account inactivity and ownership changes are rechecked. Responses use private/no-store caching. Failed loads cannot produce a partial successful workbook. No service-role client is used; existing RLS remains active.

Teacher inputs remain in React memory only. Existing unsaved-change protection prevents background reloads and warns on refresh/close. Same-tab application links are guarded; browser traversal is guarded where the browser exposes a cancelable Navigation API event. Class changes require confirmation and reset class-specific confirmations. Duplicate submissions are disabled. Failed exports retain inputs and permit retry.

Filename: `SEC_ថ្នាក់_[CLASS]_[ACADEMIC_YEAR].xlsx`, with unsafe filename characters replaced.

## Verification

Run synthetic suites (no live student records):

```powershell
node_modules/.bin/tsx.cmd --test tests/reliability/sec-*.test.ts tests/security/sec-*.test.ts
npm.cmd run typecheck
npm.cmd run build
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-sec-excel.ps1
```

The explicit reference gate is `tsx scripts/verify-sec-reference.ts <original-reference.xlsx>` and fails if the file is missing or its hash changes. The executed comparison passed for all 468 cell styles, 311 retained static/merged-cell values, 37 merges, dimensions, print settings and unchanged style/theme/printer ZIP parts. The original file remains unchanged.

For browser QA, build first, start `tests/browser/sec-fixture-server.ts` with tsx, then run `tests/browser/sec-workflow.playwright.js` using Playwright CLI. This uses the real component and export handler with a synthetic loader, not a live school account.

Tests cover counts/birthdays/leap days, missing DOB/gender, transfer confirmation, inactive/withdrawn members, duplicate enrollments, unknown sensitive data, independent counts, input validation, school/class/role isolation, 1,003-row pagination, source changes, ownership changes, draft consent, retries, and template sanitization/style/merge/formula/drawing compatibility.

The isolated PGlite test executes the existing class and enrollment ownership-policy predicates. It fails if PostgreSQL cannot initialize; it is **not** a full replay of every historical migration/policy and does not establish the deployed project's effective RLS or real Supabase Auth/PostgREST behavior. No live database integration test or production deployment is claimed.

Installed Excel verification opens generated synthetic data without repair, checks all 28 formula positions/four shapes/portrait formatting, recalculates blank versus zero and the formerly omitted indigenous first row, and exports a one-page portrait PDF. Sanitized template and generated PDF are visually compared. Browser checks cover desktop/390px viewport, real XLSX download, changed-input invalidation and simulated network failure. Generated QA files remain under ignored `temp/sec-qa` and `.playwright-cli`.

## Release and remaining limitations

### Changed files

- Navigation: `components/layout/Sidebar.tsx` (one menu entry).
- Page: `app/(dashboard)/homeroom/sec/page.tsx` and `SecClient.tsx`.
- Endpoints: `app/api/homeroom/sec/preview/route.ts` and `export/route.ts`.
- Shared report logic: `lib/sec/report.ts`, `server.ts`, `http.ts`.
- Workbook: `lib/excel/sec-template.json`, `sec-export.ts`, `sec-xml.ts`.
- Dependency declaration: `package.json`, `package-lock.json` (existing JSZip version declared directly).
- Verification scripts: `scripts/extract-sec-template.ts`, `verify-sec-reference.ts`, `verify-sec-excel.ps1`.
- Synthetic helpers/tests: `tests/helpers/sec-fixture.ts`; `tests/reliability/sec-{report,workbook,ui,sidebar,page}.test.ts`; `tests/security/sec-{export,rls-database}.test.ts`; `tests/browser/sec-fixture-server.ts`, `sec-workflow.playwright.js`.
- This report: `docs/HOMEROOM_SEC.md`.

### Executed results

- **55 selected tests passed**, zero failures/skips: 15 new SEC tests and 40 existing homeroom/profile/study-plan/photo/navigation regression cases.
- TypeScript and lint for all new SEC TypeScript/TSX/JavaScript files passed.
- Production build passed with both new API routes and `/homeroom/sec`; existing incomplete Cloudflare R2 credential warnings are unrelated to SEC.
- Installed Excel opened the synthetic workbook without repair; all 28 formula positions, four shapes and portrait formatting were retained. Blank/zero recalculation and corrected indigenous totals passed.
- Template and synthetic print outputs are each one portrait page and were visually inspected.
- Desktop and 390px phone browser checks passed against the real client and export handler with a synthetic loader. The only browser console error was the deliberately simulated HTTP 503 retry test.
- The read-only original-reference compatibility gate passed; no source file was changed.

No database migration is required. Deploy application code and the bundled sanitized template together; no Google or other service credentials are needed. Confirm actual school account/profile/schema/RLS behavior in an isolated Supabase project before claiming production readiness. Verify school-approved indigenous age bands and collect absent teacher/sensitive aggregate information through the explicit export-only confirmations. No grades, attendance or historical enrollment records are changed.

Release verification on 2026-11-02: the SEC-only staged tree passed an independent production build. Read-only metadata checks against the linked Supabase project confirmed all required SEC columns exist, RLS is enabled on the six source tables, and all 97 local migrations are already applied. No schema migration or school-record write was necessary. This metadata check does not replace real teacher-session Auth/PostgREST integration testing.

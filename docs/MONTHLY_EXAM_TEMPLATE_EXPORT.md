# Monthly examination exports: original-template preservation

Route: `/admin/master-scores`. Reference (read-only): https://docs.google.com/spreadsheets/d/1ohiwNr3Do0njBfOAGgxNwus6e6P96wIZpqspxeJV_A0/edit

## Root cause and supported destination

The previous service created a spreadsheet using service-account credentials in a normal My Drive folder. Google service accounts cannot own My Drive files or supply storage quota. A read-only metadata check confirmed the configured folder has no Shared Drive ID. The old implementation also added `anyone` writer permission and wrote an unformatted, reorganized array rather than the reference layout.

The chosen replacement is the school Google account's OAuth 2.0 grant, with offline refresh credentials held only in server environment secrets. `drive.file` limits the grant to files created/opened through this app. Organization-owned Shared Drives remain an explicit alternative: a service account is accepted only with a configured Shared Drive ID and a writable folder whose actual `driveId` matches. A shared My Drive folder is not a Shared Drive.

Google documents the ownership/quota distinction here: https://developers.google.com/workspace/drive/api/guides/about-shareddrives

No anonymous/domain sharing is added. Destination permissions and every page of new-file permissions are checked; broad `anyone` or `domain` access is rejected. Newly generated files default to private account access or the explicitly configured private organizational folder's membership. Sharing with named school staff remains the school's authorized Drive workflow.

## Exact layout specification

`lib/excel/monthly-exam-template.json` is a sanitized extraction of all eight reference worksheets. It stores styles, merges, column widths, row heights, headers, room sections, original print settings, validations and conditional formats. Source students, identifiers, dates of birth, entered scores, cached totals and scratch values are excluded. The raw reference download is an ignored local QA artifact and is not distributed.

| Worksheet (exact order) | Manual score columns | Existing result columns | Original room starts |
| --- | --- | --- | --- |
| G7 | K:AX | AY:BL | 1, 45, 91, 135, 180, 223, 267, 311 |
| G8 | K:AX | AY:BL | 1, 44, 90, 133, 178, 220 |
| G9 | K:AX | AY:BL | 1, 44, 90, 133, 177, 220, 264 |
| G10 | K:AT | AU:BF | 1, 44, 90, 133, 177, 220, 264, 309, 352, 398, 441, 486 |
| G11 SC | K:AT | AU:BF | 1, 46, 91, 136 |
| G11SS | K:AT | AU:BF | 1, 46, 91, 136, 182, 227 |
| G12SC | K:AQ | AR:BB | 1, 46 |
| G12SS | K:AQ | AR:BB | 1, 46, 91, 136, 182, 227, 274, 319 |

Student information stays in A:J: desk, official ID, family name, given name, gender, day, month, year, grade and class suffix. The first student remains on row 10; later room entries keep their original start plus nine. No extra visible columns or worksheets are introduced. Source spelling, subject order and subject positions are preserved. Only the selected period/year, room labels, roster and blank examination-date placeholder replace historical dynamic content.

Original room capacities vary. Existing room positions never shift. Extra rooms or students exceeding a reference section continue in appended copies of the same grade's section, using the same columns and actual assigned room/desk values. No student is truncated, automatically assigned to a fake room, or given an invented desk. Empty sections contain no sample students.

### Header repairs

The reference comparison identified 83 safe missing merges, all in province/school title headings at their existing row/column positions. Repairs use the already established `A:H` province and `A:F` school-heading ranges. Existing merged subject headings remain intact. A proposed merge is skipped if it could overlap an existing merge or hide independent nonblank content. In particular, G7's separate Q9 reading-speed heading is retained in place.

### Formulas

Existing calculated result columns receive row-specific blank-aware totals, for example `IF(COUNT(K10:M10)=0,"",SUM(K10:M10))`. A genuine numeric zero remains zero. An entirely blank input range remains blank. Lower-secondary reading speed references its original single Q cell. PE and English result columns retain the reference's intentional order and source ranges. Grade 12 does not acquire a PE column.

Original summary counts are recalculated over each section's actual original entry bounds. Manual score cells remain empty/editable, formula cells carry formula/locked metadata, and worksheet protection is not enabled. No grading thresholds, coefficients, publication rules or historical results are changed. The generator does not query or mutate `grades`.

## One generator, two outputs

The server generates one ExcelJS workbook for both `.xlsx` download and native Google Sheets creation. The Google service uploads that XLSX using Google's documented conversion MIME type. It then exports the new native Sheet back to XLSX and compares sheet names/order, merges, values/formulas, static cell formatting, conditional formatting, validations, dimensions/visibility and paper orientation/size before returning success.

A failed conversion is not reported as a successful document. The service attempts to trash only its newly created file; it never updates or deletes the reference. Cleanup failure returns an explicit administrator-review message. Google errors containing request credentials/configuration are not returned to the browser.

Native readback permits only interchange rounding of 0.15 column-width units, 0.75 points in row height and 0.01 inches in margins. Cell coordinates, values, formulas, merges, colors, borders, fonts, validations, conditional rules and pane structure remain checked. The separate live synthetic gate also checks Google's calculated result caches, including blank versus zero and numeric-looking IDs with leading zeros.

The readback guard scans populated cells in both workbooks, including extra columns, added rows and previously empty rows. It rejects unexpected content and native cached cell/formula errors even when the formula text itself is unchanged. Regression tests reproduced the missing extra-content detection before the guard was corrected; comparison does not expand or alter the expected template's dimensions.

Google conversion documentation: https://developers.google.com/workspace/drive/api/guides/manage-uploads

## Roster authorization and year scope

Both output paths require a current authenticated, active Admin/Principal profile. School scope comes from the verified database profile. The year must belong to that school. Classes and active enrollments are filtered to the selected school/year, and enrollment queries are paginated in 500-row pages. Missing embedded student identities, duplicate students, inconsistent class mappings, ambiguous upper-secondary tracks, missing seating and duplicate seats fail with an actionable error.

The modal retains its existing cards, colors, preview grid and export buttons. Its year control now selects an actual authorized year rather than changing only a text label. Readiness and both exports use that same year. A failed roster load disables export, stale year responses are ignored, repeated submissions are blocked, and the modal cannot close during a live submission.

Read-only production catalog checks confirmed the actual enrollment/class foreign keys and required columns. `students` has no `school_id`; school ownership is verified through the selected enrollment's class, not a nonexistent column or the student's legacy current-class field.

The existing score-import link field now downloads private school-created examination files through the server OAuth grant. It validates the caller, school/year and Drive app metadata, rejects synthetic QA files and arbitrary URLs/files, and never asks staff to make documents public. Legacy files without school/year metadata can still be downloaded by an authorized Google user and uploaded through the existing Excel file control. The importer also retains rightmost calculated totals when a lower header row repeats a manual subject label, and recognizes room summaries in column B; regression coverage proves reading speed does not absorb adjacent mathematics metrics or create fake banner/summary students. This changes extraction only, not grading formulas.

## OAuth administrator setup (required before native Google verification)

Do not paste credentials into chat, client JavaScript, logs or source control.

1. In the school's Google Cloud project, enable Google Drive API. Create an OAuth consent configuration for the school's intended account. For an external testing app, add the school account as a test user. Google testing-mode grants can expire; configure the app's production status/verification as appropriate before relying on long-lived exports.
2. Create an OAuth **Web application** client. Register this exact local setup redirect URI: `http://127.0.0.1:53682/oauth2callback`. The production application never exposes an OAuth callback or token to the browser; initial enrollment is an administrator-only local operation.
3. In an ignored private `.env` file, set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and `GOOGLE_EXPORT_SCHOOL_ID`. The school UUID must be the intended `public.schools.id`, confirmed by the database administrator; do not copy an unrelated example UUID.
4. Run:

   ```powershell
   node --env-file=.env.local scripts/configure-google-exam-oauth.mjs
   ```

   Open the printed consent URL using the school Google account. The loopback listener uses random state and PKCE, binds only `127.0.0.1`, expires after five minutes, and writes the refresh token to ignored `.env.google-export.local` without printing it. Existing output files are never overwritten. Keep this file restricted to the administrator; Windows administrators should verify the file ACL, since POSIX file modes do not replace Windows access controls.
5. Add `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REFRESH_TOKEN` and `GOOGLE_EXPORT_SCHOOL_ID` to the hosting provider's **server-only environment secrets** and local `.env.local` for local verification. Never prefix these with `NEXT_PUBLIC_`. Redeploy after configuring hosting secrets.
6. Leave `GOOGLE_OAUTH_FOLDER_ID` unset to create private files in the school account's My Drive root. A configured folder must be accessible to this OAuth app under `drive.file`, for example created through the same app or explicitly opened via Google Picker; sharing a preexisting folder with a service account does not grant OAuth `drive.file` access. The old `GOOGLE_DRIVE_FOLDER_ID` is deliberately not reused in OAuth mode. Do not broaden OAuth scope merely to bypass a folder-permission error.
7. Use a disposable **synthetic** verification workbook before exporting school records. Verify native opening, formula recalculation, original coordinates/merges/styles, and restricted permissions. The service's strict readback gate must succeed. If Google conversion changes a protected layout feature, investigate the conversion rather than weakening the comparison or returning an unverified success.

OAuth documentation: https://developers.google.com/identity/protocols/oauth2/web-server

For an explicitly configured organizational Shared Drive instead, set `GOOGLE_SHARED_DRIVE_ID`, `GOOGLE_DRIVE_FOLDER_ID`, service-account email/private key and the school binding. Grant only the needed named account/membership access to that private folder. This is not the chosen deployment path for the current task.

## Verification commands and evidence

```powershell
node_modules/.bin/tsx.cmd --test tests/reliability/monthly-exam-template.test.ts tests/reliability/monthly-exam-google-service.test.ts tests/security/monthly-exam-export.test.ts
node_modules/.bin/tsx.cmd scripts/verify-monthly-exam-reference.ts .local-exam-reference/reference.xlsx
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/verify-monthly-exam-excel.ps1
npm.cmd run typecheck
npm.cmd run build
# Only after the chosen school OAuth secrets are configured:
node_modules/.bin/tsx.cmd --env-file=.env.local scripts/verify-monthly-exam-google.ts
```

The reference gate requires the exact downloaded reference snapshot (SHA-256 recorded in the specification); it fails closed if the file is absent or changed. It compares directly with the original XLSX, not with a simplified invented template. The raw reference remains read-only and ignored. The Excel script operates only on the separately generated synthetic workbook and closes its own hidden Excel instance. It requires installed Microsoft Excel and fails if that environment is unavailable. The explicit live Google gate similarly fails (never skips) when OAuth is unavailable. It creates one clearly named private synthetic workbook, validates native formula caches after Google recalculation, and writes private local readback evidence. It never queries or exports school students.

Executed evidence so far:

- The final focused selection passed 54 tests with zero failures/skips, including modal, structural, service, authorization, private-link import, filled-workbook round trips, existing navigation/cache, school-template and grading regressions. Google HTTP calls are simulated in the service test, so it does **not** establish real Google conversion compatibility.
- Independent raw-reference comparison passed for all eight sheets and 53 original room sections: 3,684 original header checks, 49,397 manual-cell checks, 16,701 formula checks and 79,308 input/result style checks. Widths, row heights and original print settings matched. No score-entry coordinate changed.
- Installed Microsoft Excel opened and recalculated the synthetic workbook: 1,156 checks across all eight worksheets passed, including blanks, genuine zeros, decimals, first/later rooms and last entry rows.
- Read-only Excel PDF previews of reference headers and synthetic output were produced and the eight generated worksheet headers were visually inspected. Preview viewport fitting was temporary and was not saved back into either workbook. Original production print settings remain unchanged.
- The actual modal and authenticated download handler passed browser testing with simulated Auth/roster/Google-failure boundaries. The downloaded workbook reopened with all eight correct tabs, the selected year and leading-zero identifiers. Desktop and phone layout/actions were inspected, with no browser console errors. This does not prove live Google creation.
- New/rewritten export files passed targeted lint, TypeScript and the production build. The build confirms 120 seconds for the page's Server Actions and 60 seconds for the XLSX route. Existing unrelated incomplete R2 environment warnings remain.

**Not yet verified:** a real OAuth-authorized native Google Sheet, Google conversion/recalculation/permission readback, hosting deployment, and real Supabase Auth/PostgREST roster integration. No live student records were modified. The installed Drive connector exposes no callable Drive tools in this session; the reference was retrieved by its read-only XLSX export instead.

### Explicit acceptance audit

| # | Requirement | Current evidence / remaining gate |
| --- | --- | --- |
| 1 | Exactly eight worksheets | Raw-reference comparison, XLSX readback, installed Excel and browser download: passed. |
| 2 | Original worksheet names/order | All eight names and order asserted against the downloaded reference. |
| 3 | Same subject headers | Original header-anchor checks passed; only current period/year/date/room content changes. |
| 4 | Same subject-column coordinates | Raw-reference comparison and grade-specific fixture assertions passed. |
| 5 | Same score-entry cells | Original 53 room regions and 49,397 manual-cell checks passed; overflow appends without inserting. |
| 6 | Same student-information columns | A:J mapping tested, including separate grade/class suffix and leading-zero IDs. |
| 7 | Correct merged headings | Original merges retained, 83 safe missing title merges repaired, no input-cell merges. |
| 8 | Teacher inputs editable | XLSX metadata and installed Excel checked. Native Google editability awaits OAuth conversion verification. |
| 9 | Formulas in calculated cells | 16,701 result cells checked; no formulas written into manual source columns. |
| 10 | Correct row/room references | Formula assertions cover every original room; 1,156 installed-Excel calculation checks passed. Native Google caches remain pending. |
| 11 | No moved input coordinates | Direct comparison with source coordinates passed. |
| 12 | No visual restructuring | Eight synthetic worksheet header previews reviewed; source styles/dimensions preserved. Native Google visual inspection pending. |
| 13 | Correct grades/tracks | Exact tab/track tests, unknown-track rejection and selected-year loader checks passed. |
| 14 | No duplicated/missing rows | Paged 1,003-row roster test, duplicate rejection, 71-student overflow case and two-row filled-import round trip passed. Live Auth/RLS integration is not claimed. |
| 15 | Excel opens | Installed Excel opened, recalculated and saved all eight sheets successfully. |
| 16 | Google Sheets opens | Pending school-account OAuth setup and native test file. |
| 17 | Google preserves formulas/merges | Strict production readback gate implemented and corruption-tested; live gate failed closed because OAuth is not configured yet. |
| 18 | Restricted Drive access | Private-default implementation and permission/school/year/synthetic-file denial tests passed; actual new-file permissions await OAuth. |
| 19 | Familiar printing | Original XLSX print settings compared exactly and temporary fitted previews inspected. Native Google print behavior pending. |
| 20 | Both formats with synthetic data | Excel and browser synthetic tests passed. Explicit native Google synthetic gate prepared; not passed yet. |

The goal remains incomplete until the required native Google checks pass. The user selected school-account OAuth and is configuring it; no request to publish these unverified changes has been made.

## Files and release boundary

- Replaced `lib/monthly-sheet-generator.ts` and `lib/services/googleSheetsService.ts`.
- Added lightweight tab/track configuration, sanitized reference specification, structural comparator, scoped export loader and Google authentication/destination helper.
- Added authenticated XLSX download and private Google-workbook read routes, updated the existing server actions/modal and passed the selected page year into the modal. The print modal only changes its tab-configuration import to avoid loading the workbook generator in the browser, while preserving its existing display labels.
- Updated the related score-import link transport/help text and corrected two proven header/summary extraction defects in `lib/excel-parser.ts`.
- Added reference extraction/comparison scripts, secure OAuth setup script, native Excel verification script and targeted tests.
- No database migration or application dependency was added. A PDF renderer was installed only in ignored local QA storage, not project dependencies.

Do not publish or claim full Google Sheets compatibility until the chosen school-account OAuth grant is configured and the live native conversion gate passes with synthetic data. The original reference has never been a write target.

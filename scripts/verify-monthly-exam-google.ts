/** Explicit live gate: creates one private synthetic file only, never reads school roster/scores. */
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import ExcelJS from "exceljs";
import { EXAM_TABS_CONFIG } from "../lib/monthly-exam-config";
import {
  generateMonthlyExamWorkbook,
  formulaGroups,
} from "../lib/monthly-sheet-generator";
import {
  uploadNativeExamWorkbook,
  ExamTemplateConversionError,
} from "../lib/services/googleSheetsService";
import {
  examDriveClient,
  assertPrivateDriveFile,
  googleExamDestination,
} from "../lib/services/googleExamDrive";
import template from "../lib/excel/monthly-exam-template.json";

async function main() {
  const schoolId = process.env.GOOGLE_EXPORT_SCHOOL_ID;
  if (!schoolId)
    throw new Error(
      "Required OAuth configuration is unavailable; live Google verification is NOT passed.",
    );
  assert.equal(
    googleExamDestination(schoolId).mode,
    "oauth",
    "This release gate requires the chosen school-account OAuth destination.",
  );
  const classes = EXAM_TABS_CONFIG.map((tab, i) => ({
    id: String(i),
    name: tab.grade + "QA",
    grade: tab.grade,
    track: tab.track,
  }));
  const students = template.sheets.map((s, i) => ({
    id: `synthetic-${i}`,
    class_id: String(i),
    student_id_number: String(i+1).padStart(6,'0'),
    full_name: `សាកល្បង QA${i}`,
    gender: "F",
    room_number: s.blocks[0].room,
    desk_number: "01",
  }));
  const { workbook } = generateMonthlyExamWorkbook(
    students,
    classes,
    "[SYNTHETIC QA]",
    "2026-2027",
  );
  const checks: { sheet: string; cell: string; expected: number | "" }[] = [];
  for (const [index, sheet] of workbook.worksheets.entries()) {
    for (const block of [
      template.sheets[index].blocks[0],
      template.sheets[index].blocks.at(-1)!,
    ])
      for (const [destination, first, last] of formulaGroups(
        classes[index].grade,
      )) {
        const row = block.firstInput;
        sheet.getCell(`${first}${row}`).value = 2.5;
        if (first !== last) sheet.getCell(`${last}${row}`).value = 3.5;
        sheet.getCell(`${first}${row + 1}`).value = 0;
        checks.push(
          {
            sheet: sheet.name,
            cell: `${destination}${row}`,
            expected: first === last ? 2.5 : 6,
          },
          { sheet: sheet.name, cell: `${destination}${row + 1}`, expected: 0 },
          { sheet: sheet.name, cell: `${destination}${row + 2}`, expected: "" },
        );
      }
  }
  await fs.mkdir(".local-exam-reference", { recursive: true });
  await workbook.xlsx.writeFile(
    ".local-exam-reference/google-synthetic-input.xlsx",
  );
  const created = await uploadNativeExamWorkbook(workbook, {
    schoolId,
    academicYearId:'00000000-0000-4000-8000-000000000001',
    syntheticOnly:true,
    name: "[SYNTHETIC QA — NO SCHOOL RECORDS] Monthly exam template verification",
  });
  assert.notEqual(
    created.spreadsheetId,
    "1ohiwNr3Do0njBfOAGgxNwus6e6P96wIZpqspxeJV_A0",
  );
  const { drive } = await examDriveClient(schoolId);
  await assertPrivateDriveFile(drive, created.spreadsheetId);
  const exported = await drive.files.export(
    {
      fileId: created.spreadsheetId,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    },
    { responseType: "arraybuffer" },
  );
  const actual = new ExcelJS.Workbook();
  await actual.xlsx.load(exported.data as ExcelJS.Buffer);
  for (const check of checks) {
    const cell = actual.getWorksheet(check.sheet)!.getCell(check.cell);
    assert.ok(
      cell.formula,
      `${check.sheet}!${check.cell}: native formula is missing`,
    );
    const result = cell.result;
    assert.equal(
      result === undefined || result === null ? "" : result,
      check.expected,
      `${check.sheet}!${check.cell}: native recalculation differs`,
    );
  }
  await fs.writeFile(
    ".local-exam-reference/google-synthetic-readback.xlsx",
    Buffer.from(exported.data as ArrayBuffer),
  );
  await fs.writeFile(
    ".local-exam-reference/google-live-results.json",
    JSON.stringify(
      {
        passed: true,
        syntheticOnly: true,
        url: created.url,
        spreadsheetId: created.spreadsheetId,
        sheets: actual.worksheets.map((s) => s.name),
        calculationChecks: checks.length,
        privatePermissionsVerified: true,
        structuralReadbackVerified: true,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      passed: true,
      syntheticOnly: true,
      url: created.url,
      calculationChecks: checks.length,
    }),
  );
}
main().catch((error) => {
  if (error instanceof ExamTemplateConversionError)
    console.error(
      JSON.stringify({ passed: false, mismatches: error.mismatches }),
    );
  else
    console.error(
      "Live Google verification did not pass. Check school OAuth configuration and the private test artifact; no credentials are printed.",
    );
  process.exitCode = 1;
});

import fs from "node:fs/promises";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import ExcelJS from "exceljs";
import template from "../lib/excel/monthly-exam-template.json";
import {
  generateMonthlyExamWorkbook,
  formulaGroups,
} from "../lib/monthly-sheet-generator";
import { EXAM_TABS_CONFIG } from "../lib/monthly-exam-config";

async function main() {
  const path = process.argv[2];
  if (!path)
    throw new Error(
      "Provide a read-only XLSX export of the mandatory reference. This gate never skips a missing reference.",
    );
  const bytes = await fs.readFile(path);
  assert.equal(
    crypto.createHash("sha256").update(bytes).digest("hex"),
    template.sha256,
    "Reference snapshot changed: inspect it before regenerating the specification.",
  );
  const reference = new ExcelJS.Workbook();
  await reference.xlsx.load(bytes as unknown as ExcelJS.Buffer);
  const classes = EXAM_TABS_CONFIG.map((tab, i) => ({
    id: String(i),
    name: `${tab.grade}QA`,
    grade: tab.grade,
    track: tab.track,
  }));
  const students = template.sheets.flatMap((s, i) =>
    s.blocks.flatMap((block, j) =>
      Array.from({ length: j === 0 ? 3 : 1 }, (_, k) => ({
        id: `${i}_${j}_${k}`,
        class_id: String(i),
        student_id_number: `000${i}${j}${k}`,
        full_name: `សាកល្បង QA_${i}_${j}_${k}`,
        gender: k === 1 ? "F" : "M",
        desk_number: String(k + 1),
        room_number: block.room,
      })),
    ),
  );
  const { workbook, manifest } = generateMonthlyExamWorkbook(
    students,
    classes,
    "ប្រចាំខែ តុលា",
    "2026-2027",
  );
  assert.deepEqual(
    workbook.worksheets.map((s) => s.name),
    reference.worksheets.map((s) => s.name),
  );
  const report = [];
  const stripProtection = (style: Partial<ExcelJS.Style>) => {
    const { protection, ...other } = style;
    void protection;
    return other;
  };
  for (const [index, source] of reference.worksheets.entries()) {
    const generated = workbook.worksheets[index],
      spec = template.sheets[index];
    let headerChecks = 0,
      inputChecks = 0,
      formulaChecks = 0,
      styleChecks = 0;
    assert.equal(
      generated.columnCount,
      source.columnCount,
      `${source.name}: no extra visible columns`,
    );
    for (let c = 1; c <= source.columnCount; c++)
      assert.equal(generated.getColumn(c).width, source.getColumn(c).width);
    for (const merge of source.model.merges)
      assert.ok(
        generated.model.merges.includes(merge),
        `${source.name}: original merge ${merge}`,
      );
    for (const block of spec.blocks) {
      for (let row = block.start; row < block.firstInput; row++)
        for (let c = 1; c <= source.columnCount; c++) {
          const cell = source.getCell(row, c),
            target = generated.getCell(row, c);
          if (cell.isMerged && cell.master.address !== cell.address) continue;
          if (
            row === block.start + 5 ||
            row === block.start + 6 ||
            (row === block.start + 4 && c === 3)
          )
            continue; // Current period/year/date/room are intentionally replaced.
          if (cell.value !== null) {
            assert.deepEqual(
              target.value,
              cell.value,
              `${source.name}!${cell.address}: original header`,
            );
            headerChecks++;
          }
        }
      const destinations = new Set(
        formulaGroups(classes[index].grade).map((g) => g[0]),
      );
      for (let row = block.firstInput; row <= block.lastInput; row++) {
        assert.equal(generated.getRow(row).height, source.getRow(row).height);
        for (let c = 1; c <= source.columnCount; c++) {
          const original = source.getCell(row, c),
            cell = generated.getCell(row, c);
          assert.deepEqual(
            stripProtection(cell.style),
            stripProtection(original.style),
            `${source.name}!${cell.address}: original input/result style`,
          );
          styleChecks++;
          assert.equal(
            cell.isMerged,
            false,
            `${source.name}!${cell.address}: no merged data-entry cells`,
          );
          const column = generated.getColumn(c).letter;
          if (c >= 11 && !destinations.has(column as never)) {
            assert.equal(
              cell.value,
              null,
              `${source.name}!${cell.address}: fresh manual score`,
            );
            inputChecks++;
          }
          if (destinations.has(column as never)) {
            assert.ok(cell.formula);
            formulaChecks++;
          }
        }
      }
    }
    const printSettings = (value: unknown) =>
      JSON.parse(
        JSON.stringify(value, (_key, item) =>
          item === null ? undefined : item,
        ),
      );
    assert.deepEqual(
      printSettings(generated.pageSetup),
      printSettings(source.pageSetup),
      `${source.name}: original print settings`,
    );
    report.push({
      sheet: source.name,
      originalRooms: spec.blocks.length,
      headerChecks,
      inputChecks,
      formulaChecks,
      styleChecks,
      mergeRepairs: manifest[index].repairs,
      passed: true,
    });
  }
  await fs.mkdir(".local-exam-reference", { recursive: true });
  await workbook.xlsx.writeFile(".local-exam-reference/synthetic.xlsx");
  await fs.writeFile(
    ".local-exam-reference/reference-comparison.json",
    JSON.stringify(
      {
        referenceSHA256: template.sha256,
        sheets: report,
        students: students.length,
        passed: true,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify(
      {
        passed: true,
        students: students.length,
        sheets: report.map((s) => ({
          ...s,
          mergeRepairs: s.mergeRepairs.length,
        })),
      },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

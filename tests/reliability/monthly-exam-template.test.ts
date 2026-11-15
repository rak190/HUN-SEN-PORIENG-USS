import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import {
  generateMonthlyExamWorkbook,
  formulaGroups,
  type ExamStudent,
} from "../../lib/monthly-sheet-generator";
import {
  EXAM_TABS_CONFIG,
  examTabForClass,
  examPeriodTitle,
} from "../../lib/monthly-exam-config";
import { compareExamWorkbooks } from "../../lib/excel/monthly-exam-comparison";
import template from "../../lib/excel/monthly-exam-template.json";

const classes = EXAM_TABS_CONFIG.map((tab, i) => ({
  id: `class-${i}`,
  name: `${tab.grade}A`,
  grade: tab.grade,
  track: tab.track,
}));
const student = (
  id: string,
  classIndex = 0,
  room = "1",
  desk = "01",
): ExamStudent => ({
  id,
  class_id: classes[classIndex].id,
  full_name: `សាកល្បង ${id}`,
  student_id_number: `000${id}`,
  gender: "F",
  dob: "2012-02-03",
  room_number: room,
  desk_number: desk,
});

test("reference eight names/order, original identity/subject coordinates, room offsets and editable inputs are preserved", () => {
  assert.equal(
    examPeriodTitle({ id: "nov", label: "ខែវិច្ឆិកា (November - ទទេ)" }),
    "ប្រចាំខែ វិច្ឆិកា",
  );
  const students = template.sheets.map((s, i) =>
    student(String(i), i, s.blocks[0].room),
  );
  const { workbook, manifest } = generateMonthlyExamWorkbook(
    students,
    classes,
    "ប្រចាំខែ តុលា",
    "2026-2027",
  );
  assert.deepEqual(
    workbook.worksheets.map((s) => s.name),
    ["G7", "G8", "G9", "G10", "G11 SC", "G11SS", "G12SC", "G12SS"],
  );
  workbook.worksheets.forEach((sheet, i) => {
    assert.equal(sheet.getCell("B10").value, `000${i}`);
    assert.equal(sheet.getCell("C10").value, "សាកល្បង");
    assert.equal(sheet.getCell("D10").value, String(i));
    assert.equal(sheet.getCell("I10").value, Number(classes[i].grade));
    assert.equal(sheet.getCell("J10").value, "A");
    assert.equal(sheet.getCell("K10").value, null);
    assert.equal(sheet.getCell("K10").protection.locked, false);
    assert.equal(sheet.getCell("K10").isMerged, false);
    assert.equal(sheet.getCell("F10").value, 3);
    assert.equal(sheet.getCell("G10").value, 2);
    assert.equal(sheet.getCell("H10").value, 2012);
    assert.deepEqual(manifest[i].blocks, template.sheets[i].blocks);
    const pairs = formulaGroups(classes[i].grade);
    assert.equal(
      sheet.getCell(`${pairs[0][0]}8`).text,
      i < 3 ? "សរសេរ" : "តែង",
    );
    assert.equal(
      sheet.getCell(`${pairs[0][1]}8`).text,
      i < 3 ? "សរសេរ" : "តែង",
    );
    for (const block of manifest[i].blocks)
      for (let row = block.firstInput; row <= block.lastInput; row++)
        for (const [dest, first, last] of pairs) {
          const range =
            first === last ? `${first}${row}` : `${first}${row}:${last}${row}`;
          assert.equal(
            sheet.getCell(`${dest}${row}`).formula,
            `IF(COUNT(${range})=0,"",SUM(${range}))`,
          );
          assert.equal(sheet.getCell(`${dest}${row}`).protection.locked, true);
        }
    for (const range of manifest[i].repairs) {
      const [, row] = /^(?:[A-Z]+)(\d+)/.exec(range)!;
      assert.ok(
        manifest[i].blocks.some(
          (b) => Number(row) >= b.start && Number(row) < b.firstInput,
        ),
        "Repairs stay outside manual cells",
      );
    }
  });
  assert.equal(
    workbook.getWorksheet("G7")!.getCell("Q9").text,
    "អានល្បឿន",
    "Never hide the separate G7 reading-speed header",
  );
  assert.equal(
    workbook.getWorksheet("G12SC")!.getCell("AR10").formula,
    'IF(COUNT(K10:M10)=0,"",SUM(K10:M10))',
  );
  assert.equal(
    workbook.getWorksheet("G10")!.getCell("BE10").formula,
    'IF(COUNT(AR10:AT10)=0,"",SUM(AR10:AT10))',
    "PE remains before English in totals",
  );
});

test("oversized rooms and additional rooms retain every student without shifting any original score coordinate", () => {
  const students = Array.from({ length: 70 }, (_, i) =>
    student(String(i), 0, "1", String(i + 1)),
  );
  students.push(student("last-room", 0, "99", "០០១"));
  const { workbook, manifest } = generateMonthlyExamWorkbook(
    students,
    classes,
    "ប្រចាំខែ តុលា",
    "2026-2027",
  );
  const sheet = workbook.getWorksheet("G7")!,
    blocks = manifest[0].blocks;
  assert.deepEqual(blocks.slice(0, 8), template.sheets[0].blocks);
  const names: string[] = [];
  for (const block of blocks)
    for (let r = block.firstInput; r <= block.lastInput; r++)
      if (sheet.getCell(r, 3).value) names.push(sheet.getCell(r, 4).text);
  assert.equal(names.length, students.length);
  assert.equal(new Set(names).size, students.length);
  assert.ok(blocks.length > 8);
  for (const block of blocks.slice(8))
    assert.equal(sheet.getCell(block.start + 4, 3).value, "1");
  assert.equal(sheet.getCell("C5").value, "1");
  assert.equal(
    sheet.getCell("AY54").formula,
    'IF(COUNT(K54:M54)=0,"",SUM(K54:M54))',
  );
});

test("seating, identity and stream problems fail closed instead of inventing seats, tracks or example students", () => {
  assert.throws(
    () =>
      generateMonthlyExamWorkbook(
        [student("a"), student("a")],
        classes,
        "x",
        "y",
      ),
    /ស្ទួន/,
  );
  assert.throws(
    () =>
      generateMonthlyExamWorkbook(
        [student("a"), student("b")],
        classes,
        "x",
        "y",
      ),
    /លេខតុស្ទួន/,
  );
  assert.throws(
    () =>
      generateMonthlyExamWorkbook(
        [{ ...student("a"), room_number: "" }],
        classes,
        "x",
        "y",
      ),
    /បន្ទប់/,
  );
  assert.throws(
    () => examTabForClass({ grade: 11, track: null }),
    /កំណត់កម្មវិធី/,
  );
  assert.equal(
    examTabForClass({ grade: "១២", track: "art" }).sheetName,
    "G12SS",
  );
  assert.equal(
    examTabForClass({ grade: 11, track: "science" }).sheetName,
    "G11 SC",
  );
  const { workbook } = generateMonthlyExamWorkbook([], classes, "x", "y");
  for (const sheet of workbook.worksheets)
    for (const spec of template.sheets.find((s) => s.name === sheet.name)!
      .blocks)
      for (let r = spec.firstInput; r <= spec.lastInput; r++)
        for (let c = 1; c <= 10; c++)
          assert.equal(sheet.getCell(r, c).value, null);
});

test("XLSX opens after serialization; strict comparison detects moved formulas, changed merges, widths and formatting", async () => {
  const { workbook } = generateMonthlyExamWorkbook(
    [student("1")],
    classes,
    "ប្រចាំខែ តុលា",
    "2026-2027",
  );
  const restored = new ExcelJS.Workbook();
  await restored.xlsx.load(await workbook.xlsx.writeBuffer());
  const comparison = compareExamWorkbooks(workbook, restored);
  assert.equal(
    comparison.passed,
    true,
    comparison.errors.slice(0, 10).join("\n"),
  );
  restored.getWorksheet("G7")!.getCell("AY10").value = {
    formula: "SUM(N10:P10)",
  };
  assert.ok(
    compareExamWorkbooks(workbook, restored).errors.some((e) =>
      e.includes("AY10: value/formula"),
    ),
  );
  restored.getWorksheet("G8")!.unMergeCells("K8:M8");
  assert.ok(
    compareExamWorkbooks(workbook, restored).errors.some((e) =>
      e.includes("G8: merged ranges"),
    ),
  );
  const font = restored.getWorksheet("G12SC")!.getCell("K9");
  font.font = { ...font.font, color: { argb: "FFFF0000" } };
  assert.ok(
    compareExamWorkbooks(workbook, restored).errors.some((error) =>
      error.includes("G12SC!K9: formatting"),
    ),
  );
  const expectedSheet = workbook.getWorksheet("G7")!;
  const dimensions = [expectedSheet.rowCount, expectedSheet.columnCount];
  restored.getWorksheet("G7")!.getCell("BM9").value =
    "Unexpected extra subject";
  restored.getWorksheet("G7")!.getCell("A1100").value =
    "Unexpected extra student";
  restored.getWorksheet("G7")!.getCell("A900").value =
    "Unexpected content in a previously empty row";
  const extra = compareExamWorkbooks(workbook, restored);
  assert.ok(
    extra.errors.some((error) => error.includes("G7!BM9: unexpected content")),
  );
  assert.ok(
    extra.errors.some((error) =>
      error.includes("G7!A1100: unexpected content"),
    ),
  );
  assert.ok(
    extra.errors.some((error) => error.includes("G7!A900: unexpected content")),
  );
  assert.deepEqual(
    [expectedSheet.rowCount, expectedSheet.columnCount],
    dimensions,
    "Comparison does not expand the expected template",
  );
  const cached = restored.getWorksheet("G9")!.getCell("AY10");
  cached.value = { formula: cached.formula!, result: { error: "#VALUE!" } };
  assert.ok(
    compareExamWorkbooks(workbook, restored).errors.some((error) =>
      error.includes("G9!AY10: formula error"),
    ),
  );
});

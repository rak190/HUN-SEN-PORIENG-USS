import ExcelJS from "exceljs";
import template from "./excel/monthly-exam-template.json";
import {
  EXAM_TABS_CONFIG,
  examTabForClass,
  normalizeExamDigits,
} from "./monthly-exam-config";
export { EXAM_TABS_CONFIG } from "./monthly-exam-config";
export interface ExamStudent {
  id: string;
  student_id_number?: string | null;
  full_name: string;
  gender?: string | null;
  dob?: string | null;
  desk_number?: string | null;
  room_number?: string | null;
  class_id: string;
}
export interface ExamClass {
  id: string;
  name: string;
  grade: string | number;
  track?: string | null;
}
export interface ExamBlock {
  start: number;
  room: string;
  firstInput: number;
  lastInput: number;
  summary: number;
}
export const MONTHLY_EXAM_REFERENCE = {
  url: template.source,
  sha256: template.sha256,
};
export const EXAM_FORMULA_GROUPS = {
  lower: [
    ["AY", "K", "M"],
    ["AZ", "N", "P"],
    ["BA", "Q", "Q"],
    ["BB", "R", "T"],
    ["BC", "U", "W"],
    ["BD", "X", "Z"],
    ["BE", "AA", "AC"],
    ["BF", "AD", "AF"],
    ["BG", "AG", "AI"],
    ["BH", "AJ", "AL"],
    ["BI", "AM", "AO"],
    ["BJ", "AP", "AR"],
    ["BK", "AV", "AX"],
    ["BL", "AS", "AU"],
  ],
  middle: [
    ["AU", "K", "M"],
    ["AV", "N", "P"],
    ["AW", "Q", "S"],
    ["AX", "T", "V"],
    ["AY", "W", "Y"],
    ["AZ", "Z", "AB"],
    ["BA", "AC", "AE"],
    ["BB", "AF", "AH"],
    ["BC", "AI", "AK"],
    ["BD", "AL", "AN"],
    ["BE", "AR", "AT"],
    ["BF", "AO", "AQ"],
  ],
  upper: [
    ["AR", "K", "M"],
    ["AS", "N", "P"],
    ["AT", "Q", "S"],
    ["AU", "T", "V"],
    ["AV", "W", "Y"],
    ["AW", "Z", "AB"],
    ["AX", "AC", "AE"],
    ["AY", "AF", "AH"],
    ["AZ", "AI", "AK"],
    ["BA", "AL", "AN"],
    ["BB", "AO", "AQ"],
  ],
} as const;
export function formulaGroups(grade: string) {
  return Number(grade) <= 9
    ? EXAM_FORMULA_GROUPS.lower
    : grade === "12"
      ? EXAM_FORMULA_GROUPS.upper
      : EXAM_FORMULA_GROUPS.middle;
}
export function blankAwareTotal(first: string, last: string, row: number) {
  const range =
    first === last ? `${first}${row}` : `${first}${row}:${last}${row}`;
  return `IF(COUNT(${range})=0,"",SUM(${range}))`;
}
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function headerMerge(
  sheet: ExcelJS.Worksheet,
  range: string,
  repairs: string[],
) {
  if (sheet.model.merges.includes(range)) return;
  const [from, to] = range.split(":").map((a) => sheet.getCell(a));
  // Do not hide independent content, move a header, or overlap an existing merge.
  if (from.value === null || from.isMerged) return;
  for (let r = Number(from.row); r <= Number(to.row); r++)
    for (let c = Number(from.col); c <= Number(to.col); c++) {
      const cell = sheet.getCell(r, c);
      if (cell !== from && (cell.value !== null || cell.isMerged)) return;
    }
  sheet.mergeCells(range);
  repairs.push(range);
}
export function validateExamRoster(
  students: ExamStudent[],
  classes: ExamClass[],
) {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const identities = new Set<string>(),
    seats = new Set<string>();
  for (const student of students) {
    if (!student.id || !student.full_name.trim() || identities.has(student.id))
      throw new Error("មានសិស្សស្ទួន ឬព័ត៌មានសម្គាល់មិនពេញលេញ។");
    identities.add(student.id);
    const classroom = classMap.get(student.class_id);
    if (!classroom)
      throw new Error("ថ្នាក់របស់សិស្សមិនស្ថិតក្នុងឆ្នាំសិក្សាដែលបានជ្រើស។");
    const tab = examTabForClass(classroom);
    const room = normalizeExamDigits(student.room_number || ""),
      desk = normalizeExamDigits(student.desk_number || "");
    if (!room || !desk)
      throw new Error(
        "សូមកំណត់បន្ទប់ និងលេខតុសម្រាប់សិស្សគ្រប់រូបមុនបង្កើតឯកសារ។",
      );
    const key = `${tab.sheetName}:${room}:${desk}`;
    if (seats.has(key))
      throw new Error(
        "មានលេខតុស្ទួនក្នុងបន្ទប់ប្រឡងតែមួយ។ សូមពិនិត្យការរៀបចំតុ។",
      );
    seats.add(key);
  }
}

/** Hydrates only the sanitized reference layout. No historical student names or scores are bundled. */
export function generateMonthlyExamWorkbook(
  students: ExamStudent[],
  classes: ExamClass[],
  periodLabel: string,
  academicYear: string,
  schoolName?: string,
) {
  validateExamRoster(students, classes);
  if (!periodLabel.trim() || !academicYear.trim())
    throw new Error("ត្រូវការខែប្រឡង និងឆ្នាំសិក្សា។");
  const workbook = new ExcelJS.Workbook();
  workbook.calcProperties.fullCalcOnLoad = true;
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const manifest: { name: string; blocks: ExamBlock[]; repairs: string[] }[] =
    [];
  for (const [index, spec] of template.sheets.entries()) {
    const tab = EXAM_TABS_CONFIG[index];
    const sheet = workbook.addWorksheet(spec.name, {
      properties: clone(spec.properties) as ExcelJS.WorksheetProperties,
      views: clone(spec.views) as unknown as ExcelJS.WorksheetView[],
      pageSetup: clone(spec.pageSetup) as unknown as ExcelJS.PageSetup,
      headerFooter: clone(spec.headerFooter),
    });
    sheet.columns = clone(spec.columns) as Partial<ExcelJS.Column>[];
    for (const row of spec.rows) {
      const target = sheet.getRow(row.number);
      target.height = row.height;
      target.hidden = row.hidden || false;
      for (const [column, value, style] of row.cells) {
        const cell = target.getCell(column as number);
        cell.value = clone(value) as ExcelJS.CellValue;
        cell.style = clone(template.styles[style as number]) as ExcelJS.Style;
      }
    }
    for (const range of spec.merges) sheet.mergeCells(range);
    (
      sheet as ExcelJS.Worksheet & { dataValidations: { model: unknown } }
    ).dataValidations.model = clone(spec.validations);
    for (const formatting of spec.conditionalFormattings)
      sheet.addConditionalFormatting(
        clone(formatting) as unknown as ExcelJS.ConditionalFormattingOptions,
      );
    const blocks: ExamBlock[] = clone(spec.blocks);
    const repairs: string[] = [];
    const grouped = new Map<string, ExamStudent[]>();
    for (const student of students)
      if (
        examTabForClass(classMap.get(student.class_id)!).sheetName === spec.name
      ) {
        const room = normalizeExamDigits(student.room_number!);
        grouped.set(room, [...(grouped.get(room) || []), student]);
      }
    const reserved = new Set<number>();
    const allocations: {
      block: ExamBlock;
      students: ExamStudent[];
      room: string;
    }[] = [];
    const shiftAddress = (address: string, delta: number) =>
      address.replace(
        /(\$?[A-Z]{1,3}\$?)(\d+)/g,
        (_, column, row) => column + String(Number(row) + delta),
      );
    const appendBlock = (): ExamBlock => {
      // Append a familiar continuation section. Never insert rows into an original room.
      const first = blocks[0],
        start = Math.max(...blocks.map((b) => b.summary)) + spec.footerRows + 1;
      const delta = start - first.start;
      const end = spec.blocks[1]?.start
        ? spec.blocks[1].start - 1
        : first.summary + spec.footerRows - 1;
      for (let r = first.start; r <= end; r++) {
        const source = sheet.getRow(r),
          target = sheet.getRow(r + delta);
        target.height = source.height;
        target.hidden = source.hidden;
        source.eachCell({ includeEmpty: true }, (cell) => {
          if (cell.isMerged && cell.master.address !== cell.address) return;
          const output = target.getCell(Number(cell.col));
          output.style = clone(cell.style);
          output.value =
            cell.type === ExcelJS.ValueType.Formula
              ? { formula: shiftAddress(cell.formula!, delta) }
              : clone(cell.value);
        });
      }
      for (const range of spec.merges) {
        const row = Number(range.match(/\d+/)![0]);
        if (row >= first.start && row <= end)
          sheet.mergeCells(shiftAddress(range, delta));
      }
      for (const formatting of spec.conditionalFormattings) {
        const refs = formatting.ref.split(" ").flatMap((ref) => {
          const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref);
          if (!match) return [];
          const lo = Math.max(Number(match[2]), first.start),
            hi = Math.min(Number(match[4]), end);
          return lo <= hi
            ? [`${match[1]}${lo + delta}:${match[3]}${hi + delta}`]
            : [];
        });
        if (refs.length) {
          const copy = clone(formatting);
          copy.ref = refs.join(" ");
          for (const rule of copy.rules)
            rule.formulae = rule.formulae.map((f) => shiftAddress(f, delta));
          sheet.addConditionalFormatting(
            copy as unknown as ExcelJS.ConditionalFormattingOptions,
          );
        }
      }
      const appended = {
        start,
        room: "",
        firstInput: first.firstInput + delta,
        lastInput: first.lastInput + delta,
        summary: first.summary + delta,
      };
      blocks.push(appended);
      reserved.add(blocks.length - 1);
      return appended;
    };
    // Reserve matching historical room slots first. No existing room's coordinates shift.
    for (const [room, list] of grouped) {
      const matched = blocks.findIndex(
        (b) => normalizeExamDigits(b.room) === room,
      );
      if (matched >= 0) {
        reserved.add(matched);
        allocations.push({ block: blocks[matched], students: list, room });
      }
    }
    for (const [room, list] of grouped)
      if (!allocations.some((a) => a.room === room)) {
        const free = blocks.findIndex((_, i) => !reserved.has(i));
        const block = free < 0 ? appendBlock() : blocks[free];
        if (free >= 0) reserved.add(free);
        allocations.push({ block, students: list, room });
      }
    // Oversized rooms continue after the original sections, preserving every existing coordinate.
    for (let i = 0; i < allocations.length; i++) {
      const allocation = allocations[i],
        capacity = allocation.block.lastInput - allocation.block.firstInput + 1;
      if (allocation.students.length > capacity) {
        const ordered = [...allocation.students].sort((a, b) =>
          normalizeExamDigits(a.desk_number!).localeCompare(
            normalizeExamDigits(b.desk_number!),
            "en",
            { numeric: true },
          ),
        );
        allocation.students = ordered.slice(0, capacity);
        allocations.push({
          block: appendBlock(),
          students: ordered.slice(capacity),
          room: allocation.room,
        });
      }
    }
    for (const block of blocks) {
      const start = block.start;
      sheet.getCell(start + 4, 3).value = "";
      if (schoolName) sheet.getCell(start + 3, 1).value = schoolName;
      // Keep source wording/positions, replacing only the old period/year/date.
      const originalTitle = spec.rows
        .find((r) => r.number === 6)!
        .cells.find((c) => c[0] === 1)![1] as string;
      const title = originalTitle
        .replace(/ប្រឡង.*?(?=ថ្នាក់ទី)/, `ប្រឡង${periodLabel} `)
        .replace(/ឆ្នាំសិក្សា\s*[០-៩\d-]+/, `ឆ្នាំសិក្សា ${academicYear}`);
      sheet.getCell(start + 5, 1).value = title;
      sheet.getCell(start + 6, 1).value = "សម័យប្រឡងៈ ថ្ងៃទី... ខែ... ឆ្នាំ...";
      headerMerge(sheet, `A${start + 2}:H${start + 2}`, repairs);
      headerMerge(sheet, `A${start + 3}:F${start + 3}`, repairs);
      for (const [, first, last] of formulaGroups(tab.grade)) {
        if (first !== last)
          headerMerge(
            sheet,
            `${first}${start + 7}:${last}${start + 7}`,
            repairs,
          );
      }
      for (let r = block.firstInput; r <= block.lastInput; r++) {
        // All manual inputs remain blank/editable in a fresh export.
        for (let c = 1; c <= spec.columnCount; c++) {
          const cell = sheet.getCell(r, c);
          cell.value = null;
          cell.protection = { locked: false };
        }
        for (const [destination, first, last] of formulaGroups(tab.grade)) {
          const cell = sheet.getCell(`${destination}${r}`);
          cell.value = { formula: blankAwareTotal(first, last, r) };
          cell.protection = { locked: true };
        }
      }
      // Rebuild only existing count formulas against the actual source entry region.
      sheet.getRow(block.summary).eachCell((cell) => {
        if (cell.type === ExcelJS.ValueType.Formula)
          cell.value = {
            formula: cell.formula!.replace(
              /\$?E\d+:\$?E\d+/g,
              `E${block.firstInput}:E${block.lastInput}`,
            ),
          };
      });
    }
    for (const { block, students: list, room } of allocations) {
      const sorted = [...list].sort((a, b) =>
        normalizeExamDigits(a.desk_number!).localeCompare(
          normalizeExamDigits(b.desk_number!),
          "en",
          { numeric: true },
        ),
      );
      sheet.getCell(block.start + 4, 3).value = room;
      sorted.forEach((student, i) => {
        const row = sheet.getRow(block.firstInput + i),
          classroom = classMap.get(student.class_id)!;
        const [family, ...given] = student.full_name.trim().split(/\s+/);
        const dob = /^(\d{4})-(\d{2})-(\d{2})$/.exec(student.dob || "");
        const grade = normalizeExamDigits(String(classroom.grade));
        const suffix = classroom.name
          .trim()
          .replace(new RegExp(`^${grade}\\s*`), "");
        const gender = /^(F|female|ស្រី)$/i.test(student.gender || "")
          ? "ស្រី"
          : /^(M|male|ប្រុស)$/i.test(student.gender || "")
            ? "ប្រុស"
            : "";
        [
          student.desk_number!,
          student.student_id_number || "",
          family,
          given.join(" "),
          gender,
          dob ? Number(dob[3]) : "",
          dob ? Number(dob[2]) : "",
          dob ? Number(dob[1]) : "",
          Number(grade),
          suffix,
        ].forEach((v, c) => {
          row.getCell(c + 1).value = v;
        });
      });
    }
    manifest.push({ name: spec.name, blocks, repairs });
  }
  return { workbook, manifest };
}

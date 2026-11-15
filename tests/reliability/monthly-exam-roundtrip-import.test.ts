import { test } from "node:test";
import assert from "node:assert/strict";
import { generateMonthlyExamWorkbook } from "../../lib/monthly-sheet-generator";
import { parseMasterExcel } from "../../lib/excel-parser";

test("filled reference export reimports only real rows and reads single calculated totals without adjacent subject contamination", async () => {
  const { workbook } = generateMonthlyExamWorkbook(
    [
      {
        id: "one",
        class_id: "class",
        full_name: "សាកល្បង មួយ",
        student_id_number: "000001",
        desk_number: "01",
        room_number: "1",
        gender: "F",
      },
      {
        id: "two",
        class_id: "class",
        full_name: "សាកល្បង ពីរ",
        student_id_number: "000002",
        desk_number: "01",
        room_number: "2",
        gender: "M",
      },
    ],
    [{ id: "class", name: "7QA", grade: 7, track: null }],
    "ប្រចាំខែ តុលា",
    "2026-2027",
  );
  const sheet = workbook.getWorksheet("G7")!;
  sheet.getCell("Q10").value = 7;
  sheet.getCell("R10").value = 2;
  sheet.getCell("S10").value = 3;
  sheet.getCell("BA10").value = {
    formula: 'IF(COUNT(Q10)=0,"",SUM(Q10))',
    result: 7,
  };
  sheet.getCell("BB10").value = {
    formula: 'IF(COUNT(R10:T10)=0,"",SUM(R10:T10))',
    result: 5,
  };
  const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
  const previous = Object.getOwnPropertyDescriptor(globalThis, "FileReader");
  class TestReader {
    onload?: (event: { target: { result: ArrayBuffer } }) => void;
    onerror?: (error: unknown) => void;
    readAsArrayBuffer(file: File) {
      void file
        .arrayBuffer()
        .then((result) => this.onload?.({ target: { result } }))
        .catch((error) => this.onerror?.(error));
    }
  }
  Object.defineProperty(globalThis, "FileReader", {
    value: TestReader,
    configurable: true,
  });
  try {
    const parsed = await parseMasterExcel(
      new File([bytes], "synthetic-filled.xlsx"),
    );
    const student = parsed.students.find(
      (row) => row.studentIdNumber === "000001",
    )!;
    assert.equal(
      student.scores.khmer_reading,
      7,
      "Reading must not include mathematics metric cells",
    );
    assert.equal(student.scores.math, 5);
    assert.equal(
      parsed.students.length,
      2,
      "Room banners, summaries and empty template rows are not students",
    );
    assert.deepEqual(
      parsed.students.map((row) => row.studentIdNumber),
      ["000001", "000002"],
    );
  } finally {
    if (previous) Object.defineProperty(globalThis, "FileReader", previous);
    else Reflect.deleteProperty(globalThis, "FileReader");
  }
});

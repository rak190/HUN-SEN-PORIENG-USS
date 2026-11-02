import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import template from "../../lib/excel/sec-template.json";
import { generateSecWorkbook } from "../../lib/excel/sec-export";
import { setSecCell } from "../../lib/excel/sec-xml";
import { buildSecReport } from "../../lib/sec/report";
import { secContext, secInput, secStudent } from "../helpers/sec-fixture";

test("SEC template adapter preserves adjacent rows when replacing self-closing cells", () => {
  const xml =
    '<sheetData><row r="10"><c r="D10" s="5"/></row><row r="11"><c r="A11" s="1"><v>2</v></c></row></sheetData>';
  const result = setSecCell(xml, "D10", "A & <B>");
  assert.ok(result.includes('<row r="11">'));
  assert.ok(result.includes("A &amp; &lt;B&gt;"));
  assert.throws(() => setSecCell(xml, "M1", null));
});
test("SEC export retains exact sheet, merges, styles, dimensions, formula positions, drawings and print layout", async () => {
  const report = buildSecReport(
    secContext(Array.from({ length: 52 }, (_, i) => secStudent(100 + i))),
    secInput(),
    "2026-11-02",
  );
  const bytes = await generateSecWorkbook(report),
    before = new ExcelJS.Workbook(),
    after = new ExcelJS.Workbook();
  await before.xlsx.load(Buffer.from(template.xlsxBase64, "base64") as never);
  await after.xlsx.load(bytes as never);
  const a = after.worksheets[0],
    b = before.worksheets[0];
  assert.equal(after.worksheets.length, 1);
  assert.equal(a.name, "Sheet1");
  assert.deepEqual(a.model.merges, template.merges);
  assert.equal(a.pageSetup.orientation, "portrait");
  assert.deepEqual(a.pageSetup, b.pageSetup);
  assert.equal(a.getCell("D6").value, report.teacher.name);
  assert.equal(a.getCell("K6").value, 0);
  assert.equal(a.getCell("B15").value, 52);
  assert.equal(a.getCell("C15").value, 26);
  assert.equal(a.getCell("F25").result, 52);
  assert.equal(a.getCell("G25").result, 26);
  assert.equal(a.getCell("K29").value, null);
  assert.equal(a.getCell("K14").value, 0);
  let formulas = 0;
  for (let r = 1; r <= 39; r++)
    for (let c = 1; c <= 12; c++) {
      const address = a.getCell(r, c).address;
      assert.deepEqual(a.getCell(r, c).style, b.getCell(r, c).style, address);
      if (a.getCell(r, c).type === ExcelJS.ValueType.Formula) formulas++;
    }
  assert.equal(formulas, 28);
  for (const [address, formula] of Object.entries(template.formulas))
    assert.equal(a.getCell(address).formula, formula);
  for (let c = 1; c <= 12; c++)
    assert.equal(a.getColumn(c).width, template.widths[c - 1]);
  for (let r = 1; r <= 39; r++)
    assert.equal(a.getRow(r).height ?? null, template.heights[r - 1]);
  const zip = await JSZip.loadAsync(bytes),
    old = await JSZip.loadAsync(Buffer.from(template.xlsxBase64, "base64"));
  const drawing = await zip.file("xl/drawings/drawing1.xml")!.async("string");
  for (const name of template.drawings)
    assert.ok(drawing.includes(`name="${name}"`));
  const shape = (x: string, name: string) =>
    x
      .match(/<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g)!
      .find((s) => s.includes(`name="${name}"`));
  const oldDrawing = await old
    .file("xl/drawings/drawing1.xml")!
    .async("string");
  for (const name of ["Oval 1", "TextBox 3"])
    assert.equal(shape(drawing, name), shape(oldDrawing, name));
  assert.ok(
    drawing.includes(report.reportingDate.split("-").reverse().join("/")),
  );
  assert.ok(String(a.getCell("A1").value).includes("សេចក្តីព្រាង"));
  await fs.mkdir("temp/sec-qa", { recursive: true });
  await fs.writeFile("temp/sec-qa/synthetic.xlsx", bytes);
});
test("SEC blank-aware formulas keep incomplete enrollment and indigenous totals blank; text cannot inject formulas", async () => {
  const r = buildSecReport(
    secContext([secStudent(100, { date_of_birth: null })]),
    secInput({ teacher: { name: '=HYPERLINK("bad")', gender: "F" } }),
    "2026-11-02",
  );
  const w = new ExcelJS.Workbook();
  const bytes = await generateSecWorkbook(r);
  await w.xlsx.load(bytes as never);
  const s = w.worksheets[0];
  assert.equal(s.getCell("B15").value, null);
  assert.equal(s.getCell("F25").result ?? "", "");
  assert.equal(s.getCell("D32").result ?? "", "");
  assert.equal(
    s.getCell("D32").formula,
    'IF(COUNT(D28:D31)=4,SUM(D28:D31),"")',
  );
  assert.equal(s.getCell("D6").type, ExcelJS.ValueType.String);
  const zip = await JSZip.loadAsync(bytes);
  const drawing = await zip.file("xl/drawings/drawing1.xml")!.async("string");
  assert.ok(drawing.includes("<xdr:col>5</xdr:col>"));
});
test("SEC bundled archive contains no sample identities/dates/counts, including unused shared strings and metadata", async () => {
  const zip = await JSZip.loadAsync(Buffer.from(template.xlsxBase64, "base64"));
  const w = new ExcelJS.Workbook();
  await w.xlsx.load(Buffer.from(template.xlsxBase64, "base64") as never);
  for (const address of template.dynamicCells)
    assert.equal(w.worksheets[0].getCell(address).value, null, address);
  const core = await zip.file("docProps/core.xml")!.async("string");
  assert.ok(!core.includes("lastModifiedBy"));
  assert.equal(zip.file("xl/calcChain.xml"), null);
  const drawing = await zip.file("xl/drawings/drawing1.xml")!.async("string");
  assert.ok(drawing.includes('hidden="1"'));
  assert.ok(!drawing.includes("ថ្ងៃទី២៨"));
  assert.ok(!drawing.includes("២៥៧០"));
  const strings = await zip.file("xl/sharedStrings.xml")!.async("string");
  assert.ok(!strings.includes("ICT-អង់គ្លេស"));
  assert.ok(!strings.includes("11/01/2026"));
});

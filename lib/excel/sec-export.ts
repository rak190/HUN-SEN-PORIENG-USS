import JSZip from "jszip";
import ExcelJS from "exceljs";
import template from "./sec-template.json";
import type { SecReport } from "../sec/report";
import {
  secFormulas,
  setSecCell,
  signatureText,
  updateSecShape,
} from "./sec-xml";

/** Retain untouched OOXML parts, including DrawingML shapes ExcelJS cannot round-trip. */
export async function generateSecWorkbook(report: SecReport): Promise<Buffer> {
  const zip = await JSZip.loadAsync(Buffer.from(template.xlsxBase64, "base64"));
  let xml = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
  const set = (cell: string, value: Parameters<typeof setSecCell>[2]) => {
    xml = setSecCell(xml, cell, value);
  };
  if (report.incomplete) set("A1", "សេចក្តីព្រាង — ទិន្នន័យមិនទាន់ពេញលេញ");
  set("A2", `ឆ្នាំសិក្សា ${report.year.name}`);
  set(
    "A3",
    `រាជធានី/ខេត្ត៖ ${report.school.province || "………"}      ក្រុង/ស្រុក/ខណ្ឌ៖ ${report.school.district || "………"}`,
  );
  set("A4", `សាលាមធ្យមសិក្សា៖ ${report.school.name}`);
  set("A5", `១.ព័ត៌មានសាវតាគ្រូទទួលបន្ទុកថ្នាក់ទី ${report.classroom.name}`);
  set("D6", report.teacher.name || null);
  set("E8", report.teacher.age ?? null);
  set("D10", report.teacher.qualification || null);
  set("K6", report.teacher.experience ?? null);
  set("K7", report.teacher.salary || null);
  set("K8", report.teacher.specialty || null);
  set("K9", report.teacher.subjects || null);
  if (report.teacher.indigenous)
    set(report.teacher.indigenous === "yes" ? "D9" : "G9", "✓");
  const date = report.reportingDate.split("-").reverse().join("/");
  set(
    "A11",
    `២.សិស្សថ្មី សិស្សឡើងថ្នាក់ និងសិស្សត្រួតថ្នាក់ក្នុងឆ្នាំសិក្សា ${report.year.name} (ចំនួនសិស្សរាប់គិតត្រឹមថ្ងៃទី ${date})`,
  );
  const results: Record<string, number | ""> = {};
  report.ages.forEach((age, i) => {
    const row = 15 + i;
    [age.newTotal, age.newFemale, age.repeatTotal, age.repeatFemale].forEach(
      (value, j) =>
        set(
          `${["B", "C", "D", "E"][j]}${row}`,
          report.enrollmentComplete ? value : null,
        ),
    );
    results[`F${row}`] = report.enrollmentComplete
      ? age.newTotal + age.repeatTotal
      : "";
    results[`G${row}`] = report.enrollmentComplete
      ? age.newFemale + age.repeatFemale
      : "";
  });
  for (const [i, col] of ["B", "C", "D", "E", "F", "G"].entries())
    results[`${col}25`] = report.enrollmentComplete
      ? report.ages.reduce(
          (sum, a) =>
            sum +
            [
              a.newTotal,
              a.newFemale,
              a.repeatTotal,
              a.repeatFemale,
              a.newTotal + a.repeatTotal,
              a.newFemale + a.repeatFemale,
            ][i],
          0,
        )
      : "";
  // Undefined age bands cannot be resolved by guessing. Their formulas stay in place with blank results.
  results.D32 = "";
  results.E32 = "";
  for (const [address, formula] of Object.entries(secFormulas()))
    set(address, { formula, result: results[address] });
  for (const stat of report.statistics) {
    set(`K${stat.row}`, stat.total);
    set(`L${stat.row}`, stat.female);
  }
  set("D39", report.teacher.name || null);
  zip.file("xl/worksheets/sheet1.xml", xml);
  let drawing = signatureText(
    await zip.file("xl/drawings/drawing1.xml")!.async("string"),
    [
      report.teacher.lunarDate || "",
      "",
      "",
      `${report.teacher.signaturePlace || report.school.name}, ថ្ងៃទី ${date}`,
      "ហត្ថលេខាគ្រូទទួលបន្ទុកថ្នាក់",
    ],
  );
  drawing = updateSecShape(drawing, "Oval 4", (shape) => {
    if (!report.teacher.gender) return shape;
    let selected = shape.replace(' hidden="1"', "");
    if (report.teacher.gender === "F") {
      selected = selected.replace(
        /<xdr:col>4<\/xdr:col>/g,
        "<xdr:col>5</xdr:col>",
      );
      const shift = Math.round((template.widths[4]! * 7 + 5) * 9525);
      selected = selected.replace(
        /(<a:off x=")(\d+)/,
        (_s, p: string, n: string) => p + (Number(n) + shift),
      );
    }
    return selected;
  });
  zip.file("xl/drawings/drawing1.xml", drawing);
  const workbookXml = await zip.file("xl/workbook.xml")!.async("string");
  zip.file(
    "xl/workbook.xml",
    workbookXml.replace(
      /<calcPr\b[^>]*\/>/,
      '<calcPr calcId="191029" fullCalcOnLoad="1" forceFullCalc="1"/>',
    ),
  );
  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  const check = new ExcelJS.Workbook();
  await check.xlsx.load(bytes as never);
  const sheet = check.worksheets[0];
  if (
    check.worksheets.length !== 1 ||
    sheet.name !== template.sheet ||
    JSON.stringify(sheet.model.merges) !== JSON.stringify(template.merges)
  )
    throw new Error("SEC template verification failed");
  for (const [cell, formula] of Object.entries(secFormulas()))
    if (sheet.getCell(cell).formula !== formula)
      throw new Error("SEC formula verification failed");
  return bytes;
}

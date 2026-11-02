import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import {
  setSecCell,
  secFormulas,
  signatureText,
  updateSecShape,
} from "../lib/excel/sec-xml";

// Explicit local source only. The original workbook is never copied into the repository.
async function main() {
  const source = process.argv[2];
  if (!source)
    throw new Error(
      "Usage: tsx scripts/extract-sec-template.ts <reference.xlsx>",
    );
  const raw = await fs.readFile(source),
    zip = await JSZip.loadAsync(raw);
  if (
    Object.keys(zip.files).some((name) =>
      /vbaProject|externalLinks|comments|embeddings/i.test(name),
    )
  )
    throw new Error("Unexpected active or annotated template content");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(raw as never);
  const sheet = workbook.worksheets[0];
  const formulas: string[] = [];
  for (let r = 1; r <= 39; r++)
    for (let c = 1; c <= 12; c++)
      if (sheet.getCell(r, c).type === ExcelJS.ValueType.Formula)
        formulas.push(sheet.getCell(r, c).address);
  if (
    workbook.worksheets.length !== 1 ||
    sheet.name !== "Sheet1" ||
    sheet.model.merges.length !== 37 ||
    formulas.length !== 28
  )
    throw new Error("Unexpected SEC reference structure");
  let xml = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
  const dynamic = [
    "A2",
    "A3",
    "A4",
    "A5",
    "D6",
    "E8",
    "K6",
    "K7",
    "K8",
    "K9",
    "D10",
    "A11",
    "D39",
  ];
  for (let row = 15; row <= 24; row++)
    for (const col of ["B", "C", "D", "E"]) dynamic.push(`${col}${row}`);
  for (let row = 14; row <= 32; row++)
    for (const col of ["K", "L"]) dynamic.push(`${col}${row}`);
  for (const address of dynamic) xml = setSecCell(xml, address, null);
  for (const [address, formula] of Object.entries(secFormulas()))
    xml = setSecCell(xml, address, { formula });
  zip.file("xl/worksheets/sheet1.xml", xml);
  // Clear unused shared strings as well as visible cells: deleted sample names must not survive in the ZIP.
  const used = new Set(
    [...xml.matchAll(/<c\b[^>]*t="s"[^>]*>\s*<v>(\d+)<\/v>/g)].map((m) =>
      Number(m[1]),
    ),
  );
  let index = 0;
  zip.file(
    "xl/sharedStrings.xml",
    (await zip.file("xl/sharedStrings.xml")!.async("string")).replace(
      /<si>[\s\S]*?<\/si>/g,
      (si) => (used.has(index++) ? si : "<si><t></t></si>"),
    ),
  );
  let drawing = signatureText(
    await zip.file("xl/drawings/drawing1.xml")!.async("string"),
    ["", "", "", "", "ហត្ថលេខាគ្រូទទួលបន្ទុកថ្នាក់"],
  );
  drawing = updateSecShape(drawing, "Oval 4", (shape) =>
    shape.replace(/(<xdr:cNvPr\b[^>]*?)(\/?>)/, '$1 hidden="1"$2'),
  );
  zip.file("xl/drawings/drawing1.xml", drawing);
  zip.file(
    "docProps/core.xml",
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"/>',
  );
  zip.remove("xl/calcChain.xml");
  for (const file of ["[Content_Types].xml", "xl/_rels/workbook.xml.rels"])
    zip.file(
      file,
      (await zip.file(file)!.async("string")).replace(
        /<(?:Override|Relationship)\b[^>]*(?:calcChain)[^>]*\/>/g,
        "",
      ),
    );
  const bytes = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });
  const specification = {
    sourceSha256: createHash("sha256").update(raw).digest("hex"),
    sheet: "Sheet1",
    range: "A1:L39",
    merges: sheet.model.merges,
    formulas: secFormulas(),
    widths: Array.from({ length: 12 }, (_, i) => sheet.getColumn(i + 1).width),
    heights: Array.from(
      { length: 39 },
      (_, i) => sheet.getRow(i + 1).height ?? null,
    ),
    pageSetup: sheet.pageSetup,
    drawings: ["Oval 1", "TextBox 2", "TextBox 3", "Oval 4"],
    dynamicCells: dynamic,
    xlsxBase64: bytes.toString("base64"),
  };
  await fs.writeFile(
    "lib/excel/sec-template.json",
    JSON.stringify(specification) + "\n",
  );
  console.log(
    "Sanitized SEC template extracted: 1 sheet, 37 merges, 28 formulas, 4 drawings.",
  );
}
main().catch((error) => {
  console.error(
    "SEC extraction failed:",
    error instanceof Error ? error.message : "unknown error",
  );
  process.exitCode = 1;
});

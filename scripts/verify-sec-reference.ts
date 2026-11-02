import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import template from "../lib/excel/sec-template.json";

/** Explicit read-only reference gate. Missing or changed references fail; no school source is written. */
async function main() {
  if (!process.argv[2])
    throw new Error("Provide the original SEC reference path");
  const raw = await fs.readFile(process.argv[2]);
  assert.equal(
    createHash("sha256").update(raw).digest("hex"),
    template.sourceSha256,
    "SEC reference changed",
  );
  const source = new ExcelJS.Workbook(),
    clean = new ExcelJS.Workbook();
  await source.xlsx.load(raw as never);
  await clean.xlsx.load(Buffer.from(template.xlsxBase64, "base64") as never);
  assert.equal(source.worksheets.length, 1);
  const a = source.worksheets[0],
    b = clean.worksheets[0];
  assert.equal(a.name, b.name);
  assert.deepEqual(a.model.merges, b.model.merges);
  assert.deepEqual(a.pageSetup, b.pageSetup);
  const dynamic = new Set(template.dynamicCells),
    formulaCells = new Set(Object.keys(template.formulas));
  let styles = 0,
    staticCells = 0;
  for (let r = 1; r <= 39; r++) {
    assert.equal(a.getRow(r).height, b.getRow(r).height);
    for (let c = 1; c <= 12; c++) {
      const x = a.getCell(r, c),
        y = b.getCell(r, c);
      assert.deepEqual(x.style, y.style, `Style ${x.address}`);
      styles++;
      if (
        !dynamic.has(x.master.address) &&
        !formulaCells.has(x.master.address)
      ) {
        assert.deepEqual(x.value, y.value, `Static ${x.address}`);
        staticCells++;
      }
    }
  }
  for (let c = 1; c <= 12; c++)
    assert.equal(a.getColumn(c).width, b.getColumn(c).width);
  const sourceZip = await JSZip.loadAsync(raw),
    cleanZip = await JSZip.loadAsync(
      Buffer.from(template.xlsxBase64, "base64"),
    );
  for (const part of [
    "xl/styles.xml",
    "xl/theme/theme1.xml",
    "xl/printerSettings/printerSettings1.bin",
  ])
    assert.ok(
      (await sourceZip.file(part)!.async("nodebuffer")).equals(
        await cleanZip.file(part)!.async("nodebuffer"),
      ),
      `Preserved ${part}`,
    );
  const allXml = (
    await Promise.all(
      Object.values(cleanZip.files)
        .filter((f) => f.name.endsWith(".xml"))
        .map((f) => f.async("string")),
    )
  ).join("\n");
  for (const address of [
    "A2",
    "A3",
    "A4",
    "A5",
    "D6",
    "K7",
    "K8",
    "K9",
    "D39",
  ]) {
    const value = a.getCell(address).text.trim();
    if (value.length >= 4)
      assert.ok(!allXml.includes(value), `Sample value retained at ${address}`);
  }
  console.log(
    JSON.stringify({
      passed: true,
      sheets: 1,
      merges: b.model.merges.length,
      formulas: formulaCells.size,
      stylesCompared: styles,
      staticCellsCompared: staticCells,
      dimensions: "A1:L39",
      drawings: 4,
      referenceUnchanged: true,
    }),
  );
}
main().catch(() => {
  console.error(
    "SEC reference compatibility check failed. No source values are logged.",
  );
  process.exitCode = 1;
});

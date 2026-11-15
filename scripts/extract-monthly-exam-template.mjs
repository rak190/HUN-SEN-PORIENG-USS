/* Read-only extraction: never writes to Google or includes source students/scores. */
import fs from "node:fs";
import crypto from "node:crypto";
import ExcelJS from "exceljs";

async function extract(source) {
  const workbook = new ExcelJS.Workbook();
  const bytes = fs.readFileSync(source);
  await workbook.xlsx.load(bytes);
  const names = ["G7", "G8", "G9", "G10", "G11 SC", "G11SS", "G12SC", "G12SS"];
  if (
    JSON.stringify(workbook.worksheets.map((s) => s.name)) !==
    JSON.stringify(names)
  )
    throw new Error("Reference tabs changed");
  const styles = [],
    styleKeys = new Map();
  const styleId = (style) => {
    const key = JSON.stringify(style);
    if (!styleKeys.has(key)) {
      styleKeys.set(key, styles.length);
      styles.push(style);
    }
    return styleKeys.get(key);
  };
  const sheets = workbook.worksheets.map((sheet) => {
    const starts = [];
    sheet.eachRow((row) => {
      if (String(row.getCell(1).value || "").includes("ព្រះរាជាណាចក្រកម្ពុជា"))
        starts.push(row.number);
    });
    const blocks = starts.map((start, index) => {
      let summary;
      for (let r = start + 9; r < (starts[index + 1] || sheet.rowCount); r++) {
        if (String(sheet.getCell(r, 2).value || "").includes("បញ្ឈប់")) {
          summary = r;
          break;
        }
      }
      if (!summary) throw new Error(`Missing summary: ${sheet.name}/${start}`);
      let lastInput = summary - 1;
      while (
        lastInput > start + 8 &&
        !sheet.getCell(lastInput, 11).border?.bottom
      )
        lastInput--;
      return {
        start,
        room: String(sheet.getCell(start + 4, 3).value),
        firstInput: start + 9,
        lastInput,
        summary,
      };
    });
    const rows = [];
    sheet.eachRow({ includeEmpty: true }, (row) => {
      const block = blocks.find(
        (b, i) =>
          row.number >= b.start &&
          row.number < (blocks[i + 1]?.start || sheet.rowCount + 1),
      );
      const header = block && row.number < block.firstInput;
      const summary = block && row.number === block.summary;
      const cells = [];
      row.eachCell({ includeEmpty: true }, (cell) => {
        if (cell.isMerged && cell.master.address !== cell.address) return;
        let value = null;
        if (header) value = cell.value;
        // Retain summary labels and existing count formulas, never cached historical totals.
        if (summary && typeof cell.value === "string") value = cell.value;
        if (summary && cell.type === ExcelJS.ValueType.Formula)
          value = { formula: cell.formula };
        const style = cell.style;
        if (value !== null || Object.keys(style).length)
          cells.push([cell.col, value, styleId(style)]);
      });
      if (cells.length || row.height || row.hidden)
        rows.push({
          number: row.number,
          height: row.height,
          hidden: row.hidden,
          cells,
        });
    });
    const firstSummary = blocks[0].summary;
    const footerRows = Math.max(
      8,
      (blocks[1]?.start || firstSummary + 12) - firstSummary,
    );
    return {
      name: sheet.name,
      columnCount: sheet.columnCount,
      rowCount: sheet.rowCount,
      columns: sheet.columns.map((c) => ({
        width: c.width,
        hidden: c.hidden,
        outlineLevel: c.outlineLevel,
        style: c.style,
      })),
      properties: sheet.properties,
      views: sheet.views,
      pageSetup: sheet.pageSetup,
      headerFooter: sheet.headerFooter || {},
      merges: sheet.model.merges,
      validations: sheet.dataValidations.model,
      conditionalFormattings: sheet.conditionalFormattings,
      blocks,
      footerRows,
      rows,
    };
  });
  return {
    source:
      "https://docs.google.com/spreadsheets/d/1ohiwNr3Do0njBfOAGgxNwus6e6P96wIZpqspxeJV_A0/edit",
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
    styles,
    sheets,
  };
}
extract(process.argv[2])
  .then((spec) => {
    fs.writeFileSync(process.argv[3], JSON.stringify(spec));
    console.log(
      JSON.stringify({
        sheets: spec.sheets.map((s) => ({
          name: s.name,
          rooms: s.blocks.length,
        })),
        styles: spec.styles.length,
      }),
    );
  })
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });

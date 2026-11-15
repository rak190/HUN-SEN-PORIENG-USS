import type ExcelJS from "exceljs";
import template from "./monthly-exam-template.json";

const canonical = (cell: ExcelJS.Cell | undefined) =>
  cell?.type === 6
    ? { formula: cell.formula?.replace(/^=/, "").toUpperCase() }
    : (cell?.value ?? null);
const stable = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(stable)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, item]) => [key, stable(item)]),
        )
      : value;
function conditionalRules(sheet: ExcelJS.Worksheet) {
  const formats = (
    sheet as ExcelJS.Worksheet & {
      conditionalFormattings: {
        ref: string;
        rules: Record<string, unknown>[];
      }[];
    }
  ).conditionalFormattings;
  return stable(
    formats.map((format) => ({
      ref: format.ref,
      rules: format.rules.map((rule) => {
        // ExcelJS attaches serialization-only indices/repeated ranges while writing.
        const { dxfId, ref, ...meaning } = rule;
        void dxfId;
        void ref;
        return meaning;
      }),
    })),
  );
}
/** Compare the relevant original coordinates, not just file existence or formula counts. */
export function compareExamWorkbooks(
  expected: ExcelJS.Workbook,
  actual: ExcelJS.Workbook,
) {
  const errors: string[] = [];
  if (
    JSON.stringify(expected.worksheets.map((s) => s.name)) !==
    JSON.stringify(actual.worksheets.map((s) => s.name))
  )
    errors.push("Worksheet names/order differ");
  for (const source of expected.worksheets) {
    const target = actual.getWorksheet(source.name);
    if (!target) continue;
    if (
      JSON.stringify([...source.model.merges].sort()) !==
      JSON.stringify([...target.model.merges].sort())
    )
      errors.push(`${source.name}: merged ranges differ`);
    const spec = template.sheets.find((s) => s.name === source.name)!;
    const nativeModel = (sheet: ExcelJS.Worksheet) =>
      sheet as ExcelJS.Worksheet & {
        dataValidations: { model: unknown };
        conditionalFormattings: unknown[];
      };
    if (
      JSON.stringify(nativeModel(source).dataValidations.model) !==
      JSON.stringify(nativeModel(target).dataValidations.model)
    )
      errors.push(`${source.name}: input validations differ`);
    if (
      JSON.stringify(conditionalRules(source)) !==
      JSON.stringify(conditionalRules(target))
    )
      errors.push(`${source.name}: conditional formatting differs`);
    // Original headers, every input/result coordinate, room summaries and appended continuation sections.
    source.eachRow((row) =>
      row.eachCell({ includeEmpty: true }, (cell) => {
        if (cell.isMerged && cell.master.address !== cell.address) return;
        const other = target.getCell(cell.address);
        if (
          JSON.stringify(canonical(cell)) !== JSON.stringify(canonical(other))
        )
          errors.push(`${source.name}!${cell.address}: value/formula differs`);
        const style = (c: ExcelJS.Cell) => ({
          font: {
            name: c.font?.name,
            size: c.font?.size,
            bold: !!c.font?.bold,
            italic: !!c.font?.italic,
            color: c.font?.color,
            underline: c.font?.underline || false,
            strike: !!c.font?.strike,
            vertAlign: c.font?.vertAlign,
          },
          fill:
            c.fill?.type === "pattern"
              ? {
                  pattern: c.fill.pattern,
                  fg: c.fill.fgColor,
                  bg: c.fill.bgColor,
                }
              : c.fill,
          border: Object.fromEntries(
            Object.entries(c.border || {}).map(([k, v]) => [
              k,
              {
                style: (v as ExcelJS.Border).style,
                color: (v as ExcelJS.Border).color,
              },
            ]),
          ),
          alignment: {
            horizontal: c.alignment?.horizontal,
            vertical: c.alignment?.vertical,
            wrapText: !!c.alignment?.wrapText,
            textRotation: c.alignment?.textRotation || 0,
            indent: c.alignment?.indent || 0,
            shrinkToFit: !!c.alignment?.shrinkToFit,
            readingOrder: c.alignment?.readingOrder,
          },
          numFmt: c.numFmt === "General" ? undefined : c.numFmt,
        });
        if (
          JSON.stringify(stable(style(cell))) !==
          JSON.stringify(stable(style(other)))
        )
          errors.push(`${source.name}!${cell.address}: formatting differs`);
      }),
    );
    // The expected-range scan cannot see new columns, rows or content in previously empty rows.
    // Inspect populated readback cells too, without creating cells in the source workbook.
    target.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.isMerged && cell.master.address !== cell.address) return;
        const expectedRow = source.findRow(Number(cell.row));
        const coveredBySourceScan =
          expectedRow?.hasValues && Number(cell.col) <= expectedRow.cellCount;
        if (
          !coveredBySourceScan &&
          cell.value !== null &&
          cell.value !== "" &&
          JSON.stringify(canonical(source.findCell(cell.row, cell.col))) !==
            JSON.stringify(canonical(cell))
        )
          errors.push(
            `${source.name}!${cell.address}: unexpected content outside the expected template`,
          );
        const result = cell.type === 6 ? cell.result : cell.value;
        if (result && typeof result === "object" && "error" in result)
          errors.push(
            `${source.name}!${cell.address}: ${cell.type === 6 ? "formula" : "cell"} error`,
          );
      }),
    );
    for (let c = 1; c <= spec.columnCount; c++) {
      if (
        Math.abs(
          (source.getColumn(c).width || 0) - (target.getColumn(c).width || 0),
        ) > 0.15
      )
        errors.push(`${source.name}: column ${c} width differs`);
      if (!!source.getColumn(c).hidden !== !!target.getColumn(c).hidden)
        errors.push(`${source.name}: column ${c} visibility differs`);
    }
    source.eachRow({ includeEmpty: true }, (row) => {
      if (
        Math.abs(
          (row.height || source.properties.defaultRowHeight) -
            (target.getRow(row.number).height ||
              target.properties.defaultRowHeight),
        ) > 0.75
      )
        errors.push(`${source.name}: row ${row.number} height differs`);
      if (!!row.hidden !== !!target.getRow(row.number).hidden)
        errors.push(`${source.name}: row ${row.number} visibility differs`);
    });
    for (const key of ["orientation", "paperSize"] as const)
      if (source.pageSetup[key] !== target.pageSetup[key])
        errors.push(`${source.name}: print ${key} differs`);
    for (const key of [
      "left",
      "right",
      "top",
      "bottom",
      "header",
      "footer",
    ] as const)
      if (
        Math.abs(
          (source.pageSetup.margins?.[key] || 0) -
            (target.pageSetup.margins?.[key] || 0),
        ) > 0.01
      )
        errors.push(`${source.name}: print ${key} margin differs`);
    const views = (sheet: ExcelJS.Worksheet) =>
      sheet.views.map((view) => ({
        state: view.state,
        rightToLeft: !!view.rightToLeft,
        showGridLines: view.showGridLines !== false,
        split:
          view.state === "frozen" || view.state === "split"
            ? [view.xSplit, view.ySplit]
            : undefined,
      }));
    if (JSON.stringify(views(source)) !== JSON.stringify(views(target)))
      errors.push(`${source.name}: worksheet panes differ`);
  }
  return { passed: errors.length === 0, errors };
}

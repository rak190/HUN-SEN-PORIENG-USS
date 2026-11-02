/** Small, closed template adapter. Never accepts arbitrary XML or cell addresses from requests. */
export function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
}
export type XmlValue =
  | string
  | number
  | null
  | { formula: string; result?: number | "" };
export function setSecCell(
  xml: string,
  address: string,
  value: XmlValue,
): string {
  if (!/^[A-L](?:[1-9]|[12]\d|3[0-9])$/.test(address))
    throw new Error("SEC cell outside template");
  const pattern = new RegExp(
    `<c\\b(?=[^>]*\\br="${address}")[^>]*?(?:\\/>|>[\\s\\S]*?<\\/c>)`,
  );
  const found = xml.match(pattern)?.[0];
  const attrs = found
    ? found
        .slice(2, found.indexOf(">"))
        .replace(/\/$/, "")
        .replace(/\s+t="[^"]*"/g, "")
    : ` r="${address}"`;
  const content =
    value === null
      ? ""
      : typeof value === "number"
        ? `<v>${value}</v>`
        : typeof value === "string"
          ? `<is><t xml:space="preserve">${escapeXml(value)}</t></is>`
          : `<f>${escapeXml(value.formula)}</f>${value.result === undefined ? "" : `<v>${value.result}</v>`}`;
  const cell = `<c${attrs}${typeof value === "string" ? ' t="inlineStr"' : value && typeof value === "object" && value.result === "" ? ' t="str"' : ""}>${content}</c>`;
  if (found) return xml.replace(pattern, () => cell);
  const row = address.match(/\d+/)![0],
    col = address.charCodeAt(0);
  const rowPattern = new RegExp(
    `(<row\\b(?=[^>]*\\br="${row}")[^>]*>)([\\s\\S]*?)(<\\/row>)`,
  );
  if (!rowPattern.test(xml)) throw new Error(`Missing SEC row ${row}`);
  return xml.replace(
    rowPattern,
    (_whole, start: string, body: string, end: string) => {
      const next = body
        .match(
          new RegExp(
            `<c\\b[^>]*r="([A-L])${row}"[^>]*?(?:\\/>|>[\\s\\S]*?<\\/c>)`,
            "g",
          ),
        )
        ?.find((c) => c.match(/r="([A-L])/)![1].charCodeAt(0) > col);
      return (
        start +
        (next ? body.replace(next, () => cell + next) : body + cell) +
        end
      );
    },
  );
}
export function updateSecShape(
  xml: string,
  name: string,
  update: (shape: string) => string,
) {
  let found = false;
  const output = xml.replace(
    /<xdr:(twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/xdr:\1>/g,
    (shape) => {
      if (!shape.includes(`name="${name}"`)) return shape;
      found = true;
      return update(shape);
    },
  );
  if (!found) throw new Error(`Missing SEC shape: ${name}`);
  return output;
}
export function signatureText(xml: string, lines: string[]) {
  return updateSecShape(xml, "TextBox 2", (shape) => {
    let index = 0;
    return shape.replace(
      /<a:t>[\s\S]*?<\/a:t>/g,
      () => `<a:t>${escapeXml(lines[index++] || "")}</a:t>`,
    );
  });
}
export function secFormulas(): Record<string, string> {
  const formulas: Record<string, string> = {};
  for (let row = 15; row <= 24; row++) {
    formulas[`F${row}`] = `IF(COUNT(B${row},D${row})=2,B${row}+D${row},"")`;
    formulas[`G${row}`] = `IF(COUNT(C${row},E${row})=2,C${row}+E${row},"")`;
  }
  for (const col of ["B", "C", "D", "E", "F", "G"])
    formulas[`${col}25`] =
      `IF(COUNT(${col}15:${col}24)=10,SUM(${col}15:${col}24),"")`;
  formulas.D32 = 'IF(COUNT(D28:D31)=4,SUM(D28:D31),"")';
  formulas.E32 = 'IF(COUNT(E28:E31)=4,SUM(E28:E31),"")';
  return formulas;
}

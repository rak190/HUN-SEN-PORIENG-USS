import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { clientFixture } from "../helpers/client-fixture";

test("actual Google export uploads the same XLSX privately, reads native conversion back and rejects corruption without touching reference", async () => {
  const requests: { action: string; args: unknown }[] = [];
  let payload: Buffer,
    corrupt = false;
  const drive = {
    files: {
      create: async (args: {
        media: { body: AsyncIterable<Buffer> };
        requestBody: { mimeType: string };
      }) => {
        requests.push({ action: "create", args: args.requestBody });
        const chunks = [];
        for await (const chunk of args.media.body)
          chunks.push(Buffer.from(chunk));
        payload = Buffer.concat(chunks);
        assert.equal(
          args.requestBody.mimeType,
          "application/vnd.google-apps.spreadsheet",
        );
        return {
          data: {
            id: "new-private-test-file",
            webViewLink:
              "https://docs.google.com/spreadsheets/d/new-private-test-file/edit",
            mimeType: "application/vnd.google-apps.spreadsheet",
          },
        };
      },
      export: async (args: unknown) => {
        requests.push({ action: "export", args });
        if (corrupt) {
          const book = new ExcelJS.Workbook();
          await book.xlsx.load(payload! as unknown as ExcelJS.Buffer);
          book.getWorksheet("G7")!.getCell("AY10").value = {
            formula: "SUM(N10:P10)",
          };
          return { data: await book.xlsx.writeBuffer() };
        }
        return { data: payload! };
      },
      update: async (args: unknown) => {
        requests.push({ action: "update", args });
        return { data: {} };
      },
    },
  };
  Object.assign(globalThis, { monthlyGoogleFixture: { drive, checks: 0 } });
  const service = await clientFixture<
    typeof import("../../lib/services/googleSheetsService")
  >("lib/services/googleSheetsService.ts", {
    "./googleExamDrive": `export async function examDriveClient(){return {drive:globalThis.monthlyGoogleFixture.drive,config:{mode:'oauth'}}} export async function assertPrivateDriveFile(){globalThis.monthlyGoogleFixture.checks++;}`,
  });
  const options = {
    examMonth: "ប្រចាំខែ តុលា",
    academicYearName: "2026-2027",
    schoolId: "school",
    academicYearId:'00000000-0000-4000-8000-000000000001',
    students: [],
    classes: [],
  };
  const result = await service.createLiveExamGoogleSheet(options);
  assert.equal(result.verified, true);
  assert.equal(result.spreadsheetId, "new-private-test-file");
  assert.equal(requests.filter((r) => r.action === "update").length, 0);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(payload! as unknown as ExcelJS.Buffer);
  assert.equal(workbook.worksheets.length, 8);
  assert.equal(
    workbook.getWorksheet("G12SC")!.getCell("AR10").formula,
    'IF(COUNT(K10:M10)=0,"",SUM(K10:M10))',
  );
  corrupt = true;
  await assert.rejects(
    service.createLiveExamGoogleSheet(options),
    /មិនត្រូវគ្នា/,
  );
  assert.deepEqual(
    requests.filter((r) => r.action === "update").map((r) => r.args),
    [
      {
        fileId: "new-private-test-file",
        supportsAllDrives: true,
        requestBody: { trashed: true },
      },
    ],
  );
  assert.ok(
    !JSON.stringify(requests).includes(
      "1ohiwNr3Do0njBfOAGgxNwus6e6P96wIZpqspxeJV_A0",
    ),
    "Reference is never a write target",
  );
  Reflect.deleteProperty(globalThis, "monthlyGoogleFixture");
});

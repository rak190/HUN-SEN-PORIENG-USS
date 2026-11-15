import { test } from "node:test";
import assert from "node:assert/strict";
import { clientFixture } from "../helpers/client-fixture";

test("private Google import authenticates, validates school/year metadata and never proxies arbitrary or synthetic files", async () => {
  const school = "00000000-0000-4000-8000-000000000001",
    year = "00000000-0000-4000-8000-000000000002";
  const state = {
    authorized: true,
    yearAllowed: true,
    googleCalls: 0,
    exports: 0,
    metadata: {
      id: "private-file-id",
      mimeType: "application/vnd.google-apps.spreadsheet",
      appProperties: {
        schoolId: school,
        academicYearId: year,
        sourceTemplate: "a".repeat(64),
        syntheticOnly: "false",
      },
      trashed: false,
    },
  };
  const filters: Record<string, unknown> = {};
  const query = {
    select: () => query,
    eq: (k: string, v: unknown) => {
      filters[k] = v;
      return query;
    },
    single: async () => ({
      data: state.yearAllowed ? { id: year } : null,
      error: null,
    }),
  };
  const drive = {
    files: {
      get: async () => {
        state.googleCalls++;
        return { data: state.metadata };
      },
      export: async () => {
        state.exports++;
        return { data: new Uint8Array([1, 2, 3]).buffer };
      },
    },
  };
  Object.assign(globalThis, {
    privateExamImportFixture: { state, drive, query, school },
  });
  const route = await clientFixture<
    typeof import("../../app/api/admin/master-scores/google-workbook/route")
  >("app/api/admin/master-scores/google-workbook/route.ts", {
    "@/lib/monthly-exam-export-server": `export async function examExportAdmin(){const f=globalThis.privateExamImportFixture;if(!f.state.authorized)throw Error('Denied');return {schoolId:f.school,db:{from:()=>f.query}}}`,
    "@/lib/services/googleExamDrive": `export async function examDriveClient(){return {drive:globalThis.privateExamImportFixture.drive}} export async function assertPrivateDriveFile(){}`,
  });
  const request = (fileId = "private-file-id", yearId = year) =>
    route.GET(
      new Request(
        "http://localhost/api/admin/master-scores/google-workbook?" +
          new URLSearchParams({ fileId, academicYearId: yearId }),
      ),
    );
  try {
    state.authorized = false;
    assert.equal((await request()).status, 403);
    assert.equal(state.googleCalls, 0);
    state.authorized = true;
    assert.equal((await request("../../auth.users")).status, 400);
    assert.equal(state.googleCalls, 0);
    state.yearAllowed = false;
    assert.equal((await request()).status, 403);
    assert.equal(state.googleCalls, 0);
    state.yearAllowed = true;
    for (const key of [
      "schoolId",
      "academicYearId",
      "sourceTemplate",
      "syntheticOnly",
    ] as const) {
      const previous = state.metadata.appProperties[key];
      state.metadata.appProperties[key] =
        key === "syntheticOnly" ? "true" : "forged";
      assert.equal((await request()).status, 403);
      state.metadata.appProperties[key] = previous;
    }
    assert.equal(state.exports, 0, "No rejected file is downloaded");
    const result = await request();
    assert.equal(result.status, 200);
    assert.deepEqual(
      [...new Uint8Array(await result.arrayBuffer())],
      [1, 2, 3],
    );
    assert.equal(result.headers.get("Cache-Control"), "private, no-store");
    assert.equal(filters.school_id, school);
    assert.equal(filters.id, year);
    assert.equal(state.exports, 1);
  } finally {
    Reflect.deleteProperty(globalThis, "privateExamImportFixture");
  }
});

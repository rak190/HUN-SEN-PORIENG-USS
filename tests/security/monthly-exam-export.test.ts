import { test } from "node:test";
import assert from "node:assert/strict";
import { clientFixture } from "../helpers/client-fixture";
import {
  googleExamDestination,
  assertPrivateDriveFile,
} from "../../lib/services/googleExamDrive";
import type { drive_v3 } from "googleapis";

test("Google authentication requires school-bound OAuth or a verified real Shared Drive, never service-account My Drive", async () => {
  const school = "00000000-0000-4000-8000-000000000001";
  assert.throws(() => googleExamDestination(school, {}), /SCHOOL_ID/);
  assert.throws(
    () =>
      googleExamDestination(school, {
        GOOGLE_EXPORT_SCHOOL_ID: school,
        GOOGLE_SERVICE_ACCOUNT_EMAIL: "dummy@example.invalid",
        GOOGLE_PRIVATE_KEY: "dummy",
        GOOGLE_DRIVE_FOLDER_ID: "legacy",
      }),
    /OAuth/,
  );
  assert.throws(
    () =>
      googleExamDestination(school, {
        GOOGLE_EXPORT_SCHOOL_ID: school,
        GOOGLE_OAUTH_CLIENT_ID: "dummy",
      }),
    /មិនពេញលេញ/,
  );
  const config = googleExamDestination(school, {
    GOOGLE_EXPORT_SCHOOL_ID: school,
    GOOGLE_OAUTH_CLIENT_ID: "dummy",
    GOOGLE_OAUTH_CLIENT_SECRET: "dummy",
    GOOGLE_OAUTH_REFRESH_TOKEN: "dummy",
    GOOGLE_DRIVE_FOLDER_ID: "legacy",
  });
  assert.equal(config.mode, "oauth");
  assert.equal(
    config.folderId,
    undefined,
    "A legacy service-account folder is not silently reused under drive.file",
  );
  let calls = 0;
  const drive = {
    permissions: {
      list: async () => ({
        data:
          ++calls === 1
            ? { permissions: [{ type: "user" }], nextPageToken: "next" }
            : { permissions: [{ type: "anyone", role: "reader" }] },
      }),
    },
  } as unknown as drive_v3.Drive;
  await assert.rejects(
    assertPrivateDriveFile(drive, "only-created-file"),
    /ចែករំលែក/,
  );
  assert.equal(
    calls,
    2,
    "Inherited/public permissions are checked through every page",
  );
});

test("Shared Drive mode rejects My Drive and foreign-drive folders before permitting creation", async () => {
  const keys = [
    "GOOGLE_EXPORT_SCHOOL_ID",
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "GOOGLE_OAUTH_REFRESH_TOKEN",
    "GOOGLE_SHARED_DRIVE_ID",
    "GOOGLE_DRIVE_FOLDER_ID",
    "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    "GOOGLE_PRIVATE_KEY",
  ];
  const previous = Object.fromEntries(
    keys.map((key) => [key, process.env[key]]),
  );
  for (const key of keys) delete process.env[key];
  Object.assign(process.env, {
    GOOGLE_EXPORT_SCHOOL_ID: "school",
    GOOGLE_SHARED_DRIVE_ID: "approved-drive",
    GOOGLE_DRIVE_FOLDER_ID: "private-folder",
    GOOGLE_SERVICE_ACCOUNT_EMAIL: "dummy@example.invalid",
    GOOGLE_PRIVATE_KEY: "dummy",
  });
  const state = {
    folder: {
      mimeType: "application/vnd.google-apps.folder",
      driveId: undefined as string | undefined,
      capabilities: { canAddChildren: true },
    },
    scopes: [] as string[],
    permissions: 0,
  };
  const drive = {
    files: { get: async () => ({ data: state.folder }) },
    permissions: {
      list: async () => {
        state.permissions++;
        return { data: { permissions: [{ type: "user", role: "writer" }] } };
      },
    },
  };
  Object.assign(globalThis, { sharedDriveExamFixture: { state, drive } });
  try {
    const service = await clientFixture<
      typeof import("../../lib/services/googleExamDrive")
    >("lib/services/googleExamDrive.ts", {
      googleapis: `export const google={auth:{GoogleAuth:class{constructor(options){globalThis.sharedDriveExamFixture.state.scopes=options.scopes}}},drive:()=>globalThis.sharedDriveExamFixture.drive};`,
    });
    await assert.rejects(service.examDriveClient("school"), /Shared Drive/);
    state.folder.driveId = "foreign-drive";
    await assert.rejects(service.examDriveClient("school"), /Shared Drive/);
    assert.equal(state.permissions, 0);
    state.folder.driveId = "approved-drive";
    const result = await service.examDriveClient("school");
    assert.equal(result.config.mode, "shared-drive");
    assert.equal(state.permissions, 1);
    assert.deepEqual(state.scopes, ["https://www.googleapis.com/auth/drive"]);
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
    Reflect.deleteProperty(globalThis, "sharedDriveExamFixture");
  }
});

test("actual roster loader rejects inactive/unauthorized actors and foreign years; scopes and paginates all reads without touching grades", async () => {
  const school = "00000000-0000-4000-8000-000000000001",
    year = "00000000-0000-4000-8000-000000000002";
  const calls: {
    table: string;
    filters: Record<string, unknown>;
    range?: number[];
    select?: string;
  }[] = [];
  const state = {
    role: "admin",
    active: true,
    school,
    foreign: false,
    broken: false,
    createCalls: 0,
  };
  const enrollments = Array.from({ length: 1003 }, (_, i) => ({
    id: String(i),
    class_id: "class",
    desk_number: String(i + 1),
    room_number: "1",
    students: {
      id: String(i),
      student_id_number: "000" + i,
      full_name: "សាកល្បង " + i,
      gender: "F",
      date_of_birth: null,
    },
  }));
  const db = {
    from: (table: string) => {
      const log = { table, filters: {} } as (typeof calls)[number];
      calls.push(log);
      const query = {
        select: (columns: string) => {
          log.select = columns;
          return query;
        },
        eq: (key: string, value: unknown) => {
          log.filters[key] = value;
          return query;
        },
        order: () => query,
        range: (lo: number, hi: number) => {
          log.range = [lo, hi];
          return query;
        },
        single: () => query,
        then: (resolve: (value: unknown) => unknown) => {
          let data: unknown;
          if (table === "academic_years")
            data = state.foreign
              ? null
              : { id: year, name: "2026-2027", school_id: school };
          else if (table === "classes")
            data = [{ id: "class", name: "7A", grade: "7", track: null }];
          else if (table === "student_enrollments")
            data = state.broken
              ? [{ ...enrollments[0], students: null }]
              : enrollments.slice(log.range![0], log.range![1] + 1);
          else throw new Error("Unexpected table access: " + table);
          return Promise.resolve({ data, error: null }).then(resolve);
        },
      };
      return query;
    },
  };
  Object.assign(globalThis, { monthlyExamFixture: { state, db } });
  const loader = await clientFixture<
    typeof import("../../lib/monthly-exam-export-server")
  >("lib/monthly-exam-export-server.ts", {
    "@/lib/auth-server": `export async function getServerAuth(){const s=globalThis.monthlyExamFixture.state;return {user:{id:'actor'},role:s.role,profile:{school_id:s.school,is_active:s.active}}}`,
    "@/lib/supabase/server": `export async function createClient(){globalThis.monthlyExamFixture.state.createCalls++;return globalThis.monthlyExamFixture.db}`,
  });
  for (const role of ["teacher", "monitor", "parent"]) {
    state.role = role;
    await assert.rejects(loader.loadMonthlyExamExport(year), /សិទ្ធិ/);
  }
  state.role = "admin";
  state.active = false;
  await assert.rejects(loader.loadMonthlyExamExport(year), /សិទ្ធិ/);
  assert.equal(state.createCalls, 0);
  state.active = true;
  state.foreign = true;
  await assert.rejects(loader.loadMonthlyExamExport(year), /សាលា/);
  state.foreign = false;
  calls.length = 0;
  const context = await loader.loadMonthlyExamExport(year);
  assert.equal(context.students.length, 1003);
  assert.equal(new Set(context.students.map((s) => s.id)).size, 1003);
  assert.deepEqual(
    calls.filter((c) => c.table === "student_enrollments").map((c) => c.range),
    [
      [0, 499],
      [500, 999],
      [1000, 1499],
    ],
  );
  for (const call of calls.filter((c) => c.table === "student_enrollments")) {
    assert.equal(call.filters.academic_year_id, year);
    assert.equal(call.filters.enrollment_status, "active");
    assert.equal(call.filters["classes.school_id"], school);
    assert.equal(call.filters["classes.academic_year_id"], year);
    assert.ok(
      !Object.hasOwn(call.filters, "students.school_id"),
      "Student school scope is canonical enrollment/class scope; students has no school_id column",
    );
  }
  state.broken = true;
  await assert.rejects(loader.loadMonthlyExamExport(year), /សម្គាល់/);
  assert.ok(!calls.some((c) => /grades|publication/.test(c.table)));
  Reflect.deleteProperty(globalThis, "monthlyExamFixture");
});

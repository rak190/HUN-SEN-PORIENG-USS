import { test } from "node:test";
import assert from "node:assert/strict";
import { clientFixture } from "../helpers/client-fixture";
import {
  secContext,
  secInput,
  secStudent,
  secId,
} from "../helpers/sec-fixture";
import type { secResponse } from "../../lib/sec/http";

test("SEC real endpoints enforce active teacher, school/class/year scope, paging and stale-preview protection", async () => {
  const context = secContext(
    Array.from({ length: 1003 }, (_, i) => secStudent(10000 + i)),
  );
  const profile = {
    ...context.teacher,
    role: "teacher",
    school_id: context.school.id,
    is_active: true,
  };
  const state = {
    profile: profile as typeof profile | null,
    role: "teacher",
    failure: "",
    queries: [] as {
      table: string;
      filters: Record<string, unknown>;
      range?: number[];
    }[],
  };
  const db = {
    from(table: string) {
      const query = {
        table,
        filters: {} as Record<string, unknown>,
        range: undefined as number[] | undefined,
      };
      const chain = {
        select(columns: string) {
          assert.ok(columns.length > 0);
          assert.ok(
            ![
              "grades",
              "attendance_records",
              "student_health_records",
              "support_cases",
            ].includes(table),
          );
          return chain;
        },
        eq(key: string, value: unknown) {
          query.filters[key] = value;
          return chain;
        },
        order() {
          return chain;
        },
        range(start: number, end: number) {
          query.range = [start, end];
          return chain;
        },
        maybeSingle() {
          return execute(true);
        },
        then(
          resolve: (result: unknown) => unknown,
          reject: (error: unknown) => unknown,
        ) {
          return execute(false).then(resolve, reject);
        },
      };
      async function execute(single: boolean) {
        state.queries.push(structuredClone(query));
        if (state.failure === table)
          return { data: null, error: { message: "synthetic failure" } };
        let rows: Record<string, unknown>[];
        if (table === "academic_years")
          rows = [
            {
              ...context.year,
              school_id: context.school.id,
              is_active: true,
              status: "active",
            },
          ];
        else if (table === "classes")
          rows = [{ ...context.classroom, is_archived: false }];
        else if (table === "schools") rows = [context.school];
        else if (table === "student_enrollments")
          rows = context.enrollments.map((e) => ({
            ...e,
            class_id: context.classroom.id,
            academic_year_id: context.year.id,
          }));
        else throw new Error(`Unexpected table ${table}`);
        rows = rows.filter((r) =>
          Object.entries(query.filters).every(([k, v]) => r[k] === v),
        );
        if (query.range) rows = rows.slice(query.range[0], query.range[1] + 1);
        return { data: single ? (rows[0] ?? null) : rows, error: null };
      }
      return chain;
    },
  };
  Object.assign(globalThis, { secEndpointFixture: { state, db } });
  const endpoints = await clientFixture<{ secResponse: typeof secResponse }>(
    "lib/sec/http.ts",
    {
      "../auth-server": `export async function getServerAuth(){const s=globalThis.secEndpointFixture.state;return {user:s.profile?{id:s.profile.id}:null,profile:s.profile,role:s.role}}`,
      "../supabase/server": `export async function createClient(){return globalThis.secEndpointFixture.db}`,
    },
  );
  const request = (body: unknown) =>
    new Request("http://localhost/api/homeroom/sec/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  for (const role of ["monitor", "parent", "principal", "admin"]) {
    state.role = role;
    assert.equal(
      (await endpoints.secResponse(request(secInput()))).status,
      403,
    );
  }
  state.role = "teacher";
  state.profile = { ...profile, is_active: false };
  assert.equal((await endpoints.secResponse(request(secInput()))).status, 401);
  state.profile = null;
  assert.equal((await endpoints.secResponse(request(secInput()))).status, 401);
  state.profile = profile;
  assert.equal(
    (await endpoints.secResponse(request(secInput({ classId: secId(999) }))))
      .status,
    403,
  );
  state.profile = { ...profile, school_id: "foreign-school" };
  assert.equal((await endpoints.secResponse(request(secInput()))).status, 409);
  state.profile = profile;
  context.classroom.teacher_id = secId(2);
  assert.equal((await endpoints.secResponse(request(secInput()))).status, 403);
  context.classroom.teacher_id = profile.id;
  state.failure = "student_enrollments";
  assert.equal((await endpoints.secResponse(request(secInput()))).status, 503);
  state.failure = "";
  const response = await endpoints.secResponse(request(secInput()));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const preview = await response.json();
  assert.equal(preview.report.total, 1003);
  assert.equal(
    preview.report.statistics.find((s: { key: string }) => s.key === "hiv")
      .total,
    null,
  );
  const reads = state.queries.filter((q) => q.table === "student_enrollments");
  assert.deepEqual(
    reads.slice(-3).map((q) => q.range),
    [
      [0, 499],
      [500, 999],
      [1000, 1499],
    ],
  );
  for (const q of reads) {
    assert.equal(q.filters.class_id, context.classroom.id);
    assert.equal(q.filters.academic_year_id, context.year.id);
  }
  const body = { ...secInput(), fingerprint: preview.fingerprint };
  assert.equal(
    (await endpoints.secResponse(request(body), true)).status,
    409,
    "draft acknowledgment is required",
  );
  const exported = await endpoints.secResponse(
    request({ ...body, acknowledgeDraft: true }),
    true,
  );
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-type")!, /spreadsheetml/);
  assert.ok((await exported.arrayBuffer()).byteLength > 1000);
  context.enrollments[0].student!.status = "repeater";
  assert.equal(
    (
      await endpoints.secResponse(
        request({ ...body, acknowledgeDraft: true }),
        true,
      )
    ).status,
    409,
  );
  context.classroom.teacher_id = secId(2);
  assert.equal(
    (
      await endpoints.secResponse(
        request({ ...body, acknowledgeDraft: true }),
        true,
      )
    ).status,
    403,
  );
  state.profile = profile;
  context.classroom.teacher_id = profile.id;
  assert.equal(
    (
      await endpoints.secResponse(
        request({ ...secInput(), schoolId: "forged" }),
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await endpoints.secResponse(
        new Request("http://localhost", { method: "POST", body: "{}" }),
      )
    ).status,
    415,
  );
  delete (globalThis as Record<string, unknown>).secEndpointFixture;
});

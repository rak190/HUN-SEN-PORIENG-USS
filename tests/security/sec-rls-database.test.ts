import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { secId } from "../helpers/sec-fixture";

// Executes the existing class/enrollment ownership predicates in real isolated PostgreSQL.
// This is not a replay of every historical policy or a live Supabase Auth/PostgREST test.
test("SEC relevant existing RLS ownership predicates permit assigned teacher and reject other school/classes", async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE authenticated; CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS UUID LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      CREATE TABLE profiles(id UUID PRIMARY KEY,role TEXT,school_id TEXT);
      CREATE TABLE classes(id UUID PRIMARY KEY,teacher_id UUID,school_id TEXT);
      CREATE TABLE student_enrollments(student_id UUID,class_id UUID);
      CREATE FUNCTION is_admin() RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND role='admin') $$;
      CREATE FUNCTION is_principal() RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER AS $$ SELECT EXISTS(SELECT 1 FROM profiles WHERE id=auth.uid() AND role='principal') $$;
      CREATE FUNCTION user_school_id() RETURNS TEXT LANGUAGE sql SECURITY DEFINER AS $$ SELECT school_id FROM profiles WHERE id=auth.uid() $$;
      ALTER TABLE classes ENABLE ROW LEVEL SECURITY;ALTER TABLE student_enrollments ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON profiles,classes,student_enrollments TO authenticated;
      INSERT INTO profiles VALUES('${secId(1)}','teacher','one'),('${secId(2)}','teacher','two');
      INSERT INTO classes VALUES('${secId(10)}','${secId(1)}','one'),('${secId(11)}','${secId(2)}','two');
      INSERT INTO student_enrollments VALUES('${secId(100)}','${secId(10)}'),('${secId(101)}','${secId(11)}');`);
    const classSql = fs
      .readFileSync(
        "supabase/migrations/039_fix_teacher_role_security.sql",
        "utf8",
      )
      .match(/CREATE POLICY "Classes manage scope"[\s\S]*?;/)?.[0];
    const enrollmentSql = fs
      .readFileSync("supabase/migrations/029_final_hardening.sql", "utf8")
      .match(/CREATE POLICY "Enrollments select scope"[\s\S]*?;/)?.[0];
    assert.ok(classSql);
    assert.ok(enrollmentSql);
    await db.exec(classSql + enrollmentSql);
    await db.exec(
      `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${secId(1)}',false);`,
    );
    assert.deepEqual(
      (await db.query("SELECT student_id FROM student_enrollments")).rows,
      [{ student_id: secId(100) }],
    );
    assert.equal(
      (await db.query(`SELECT id FROM classes WHERE id='${secId(11)}'`)).rows
        .length,
      0,
    );
    await db.exec(
      `SELECT set_config('request.jwt.claim.sub','${secId(2)}',false);`,
    );
    assert.deepEqual(
      (await db.query("SELECT student_id FROM student_enrollments")).rows,
      [{ student_id: secId(101) }],
    );
    await db.exec(`SELECT set_config('request.jwt.claim.sub','',false);`);
    assert.equal(
      (await db.query("SELECT * FROM student_enrollments")).rows.length,
      0,
    );
  } finally {
    await db.close();
  }
});

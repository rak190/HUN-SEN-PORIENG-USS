import { createHash } from "node:crypto";
import { getServerAuth } from "../auth-server";
import { createClient } from "../supabase/server";
import {
  buildSecReport,
  SecInputSchema,
  type SecContext,
  type SecEnrollment,
} from "./report";

export class SecError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export async function secAccess() {
  const { user, profile, role } = await getServerAuth();
  if (!user || !profile || profile.is_active !== true)
    throw new SecError("សូមចូលប្រព័ន្ធឡើងវិញ", 401);
  if (role !== "teacher" || !profile.school_id || profile.id !== user.id)
    throw new SecError("មុខងារនេះសម្រាប់គ្រូបន្ទុកថ្នាក់ប៉ុណ្ណោះ", 403);
  return { profile, supabase: await createClient() };
}
export async function loadSecSetup() {
  const { profile, supabase } = await secAccess();
  const { data: year, error: yearError } = await supabase
    .from("academic_years")
    .select("id,name,start_date,end_date")
    .eq("school_id", profile.school_id)
    .eq("is_active", true)
    .eq("status", "active")
    .maybeSingle();
  if (yearError)
    throw new SecError("មិនអាចផ្ទុកឆ្នាំសិក្សា សូមព្យាយាមម្ដងទៀត", 503);
  if (!year)
    return { profile, supabase, year: null, classes: [], school: null };
  const [classes, school] = await Promise.all([
    supabase
      .from("classes")
      .select("id,name,grade,teacher_id,school_id,academic_year_id")
      .eq("teacher_id", profile.id)
      .eq("school_id", profile.school_id)
      .eq("academic_year_id", year.id)
      .eq("is_archived", false)
      .order("name"),
    supabase
      .from("schools")
      .select("id,name,province,district")
      .eq("id", profile.school_id)
      .maybeSingle(),
  ]);
  if (classes.error || school.error || !school.data)
    throw new SecError("មិនអាចផ្ទុកព័ត៌មានថ្នាក់/សាលា សូមព្យាយាមម្ដងទៀត", 503);
  return {
    profile,
    supabase,
    year,
    classes: classes.data || [],
    school: school.data,
  };
}
export async function prepareSecReport(raw: unknown) {
  const parsed = SecInputSchema.safeParse(raw);
  if (!parsed.success)
    throw new SecError(
      "ទិន្នន័យបញ្ចូលមិនត្រឹមត្រូវ សូមពិនិត្យកាលបរិច្ឆេទ និងចំនួន",
    );
  const input = parsed.data;
  const setup = await loadSecSetup();
  if (!setup.year || !setup.school)
    throw new SecError("មិនមានឆ្នាំសិក្សាសកម្មទេ", 409);
  const classroom = input.classId
    ? setup.classes.find((c) => c.id === input.classId)
    : setup.classes[0];
  if (!classroom)
    throw new SecError(
      "អ្នកមិនទាន់មានថ្នាក់ទទួលបន្ទុក ឬគ្មានសិទ្ធិលើថ្នាក់នេះ",
      403,
    );
  const enrollments: SecEnrollment[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await setup.supabase
      .from("student_enrollments")
      .select(
        "id,student_id,enrollment_status,year_result,student:students!student_enrollments_student_id_fkey(id,full_name,gender,date_of_birth,is_active,status,indigenous,orphan,disability,id_poor)",
      )
      .eq("class_id", classroom.id)
      .eq("academic_year_id", setup.year.id)
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw new SecError("មិនអាចផ្ទុកបញ្ជីសិស្ស សូមព្យាយាមម្ដងទៀត", 503);
    enrollments.push(...((data || []) as unknown as SecEnrollment[]));
    if (!data || data.length < 500) break;
  }
  const context: SecContext = {
    teacher: setup.profile,
    school: setup.school,
    year: setup.year,
    classroom,
    enrollments,
  };
  let report;
  try {
    report = buildSecReport(context, input);
  } catch (error) {
    throw new SecError(
      error instanceof Error ? error.message : "ទិន្នន័យមិនត្រឹមត្រូវ",
    );
  }
  // The client never supplies canonical counts. Re-read sources and bind all export-only inputs.
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        context,
        input: {
          ...input,
          fingerprint: undefined,
          acknowledgeDraft: undefined,
        },
      }),
    )
    .digest("hex");
  return { input, report, fingerprint };
}

import { createClient } from "@/lib/supabase/server";
import { getServerAuth } from "@/lib/auth-server";
import { z } from "zod";
import { EXAM_TABS_CONFIG, examTabForClass } from "./monthly-exam-config";
import type { ExamStudent, ExamClass } from "./monthly-sheet-generator";

export async function examExportAdmin() {
  const auth = await getServerAuth();
  if (
    !auth.user ||
    !auth.profile?.school_id ||
    auth.profile.is_active !== true ||
    !["admin", "principal"].includes(auth.role || "")
  )
    throw new Error("មិនមានសិទ្ធិបង្កើតឯកសារប្រឡងទេ។");
  return {
    ...auth,
    schoolId: auth.profile.school_id,
    db: await createClient(),
  };
}
export async function loadExamExportYears() {
  const { db, schoolId } = await examExportAdmin();
  const { data, error } = await db
    .from("academic_years")
    .select("id,name,is_active,status")
    .eq("school_id", schoolId)
    .order("start_date", { ascending: false });
  if (error) throw new Error("មិនអាចផ្ទុកឆ្នាំសិក្សាបានទេ។");
  return data || [];
}
export async function loadMonthlyExamExport(academicYearId: string) {
  z.uuid().parse(academicYearId);
  const { db, schoolId, user } = await examExportAdmin();
  const { data: year, error: yearError } = await db
    .from("academic_years")
    .select("id,name,school_id")
    .eq("id", academicYearId)
    .eq("school_id", schoolId)
    .single();
  if (yearError || !year)
    throw new Error("ឆ្នាំសិក្សាមិនស្ថិតក្នុងសាលារបស់អ្នកទេ។");
  const { data: classes, error: classError } = await db
    .from("classes")
    .select("id,name,grade,track")
    .eq("school_id", schoolId)
    .eq("academic_year_id", year.id)
    .order("id");
  if (classError) throw new Error("មិនអាចផ្ទុកថ្នាក់រៀនបានទេ។");
  const classList = (classes || []) as ExamClass[];
  const students: ExamStudent[] = [];
  // Page explicitly: a school roster can exceed PostgREST's default 1,000-row limit.
  // Students have no school_id column. Enrollment's class/year is canonical school scope;
  // filtering a student's legacy current class would corrupt historical-year exports.
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .from("student_enrollments")
      .select(
        "id,class_id,desk_number,room_number,students(id,student_id_number,full_name,gender,date_of_birth),classes!inner(school_id,academic_year_id)",
      )
      .eq("academic_year_id", year.id)
      .eq("enrollment_status", "active")
      .eq("classes.school_id", schoolId)
      .eq("classes.academic_year_id", year.id)
      .order("id")
      .range(offset, offset + 499);
    if (error)
      throw new Error("មិនអាចផ្ទុកបញ្ជីសិស្សពេញលេញបានទេ។ សូមសាកម្ដងទៀត។");
    for (const enrollment of data || []) {
      const student = Array.isArray(enrollment.students)
        ? enrollment.students[0]
        : enrollment.students;
      if (!student) throw new Error("ព័ត៌មានសម្គាល់សិស្សមិនពេញលេញ។");
      students.push({
        id: student.id,
        student_id_number: student.student_id_number,
        full_name: student.full_name,
        gender: student.gender,
        dob: student.date_of_birth,
        desk_number: enrollment.desk_number,
        room_number: enrollment.room_number,
        class_id: enrollment.class_id,
      });
    }
    if (!data || data.length < 500) break;
  }
  const readiness = Object.fromEntries(
    EXAM_TABS_CONFIG.map((t) => [t.sheetName, { total: 0, seated: 0 }]),
  );
  const seen = new Set<string>();
  for (const student of students) {
    if (seen.has(student.id))
      throw new Error("មានសិស្សស្ទួនក្នុងបញ្ជីចុះឈ្មោះ។");
    seen.add(student.id);
    const classroom = classList.find((c) => c.id === student.class_id);
    if (!classroom) throw new Error("ការចុះឈ្មោះសិស្ស និងថ្នាក់មិនត្រូវគ្នា។");
    const stat = readiness[examTabForClass(classroom).sheetName];
    stat.total++;
    if (student.desk_number?.trim() && student.room_number?.trim())
      stat.seated++;
  }
  return {
    academicYearId: year.id,
    academicYearName: year.name,
    schoolId,
    userId: user!.id,
    students,
    classes: classList,
    readiness,
  };
}

import { z } from "zod";
import {
  calculateStudentAge,
  phnomPenhDate,
} from "../students/derived-profile";
import { parseStudentDob } from "../utils/student-date";

const text = z.string().trim().max(250);
const pairSchema = z
  .object({
    total: z.number().int().nonnegative(),
    female: z.number().int().nonnegative(),
    confirmed: z.literal(true),
  })
  .strict();
export const SEC_CATEGORIES = [
  ["disability", 14, "សិស្សពិការ"],
  ["movement", 15, "ពិបាកក្នុងការធ្វើចលនា"],
  ["hearing", 16, "ពិបាកក្នុងការស្ដាប់"],
  ["speech", 17, "ពិបាកក្នុងការនិយាយ"],
  ["vision", 18, "ពិបាកក្នុងការមើល"],
  ["internal", 19, "ពិការសរីរាង្គខាងក្នុង"],
  ["intellectual", 20, "ពិការសតិបញ្ញា"],
  ["mental", 21, "ពិបាកខាងផ្លូវចិត្ត"],
  ["otherDisability", 22, "ពិការផ្សេងៗ"],
  ["health", 23, "សិស្សលំបាកផ្នែកសុខភាព"],
  ["malnutrition", 24, "ខ្វះអាហារូបត្ថម្ភធ្ងន់ធ្ងរ"],
  ["chronicIllness", 25, "សុខភាព/ជំងឺប្រចាំកាយ"],
  ["relocation", 27, "គ្រួសារផ្លាស់ប្ដូរទីលំនៅ"],
  ["orphan", 28, "កុមារកំព្រា"],
  ["hiv", 29, "កុមាររងគ្រោះដោយ HIV/AIDS"],
  ["violence", 30, "អំពើហិង្សាក្នុងគ្រួសារ"],
  ["labor", 31, "ការកេងប្រវ័ញ្ចពលកម្ម"],
  ["poverty", 32, "គ្រួសារក្រីក្រ"],
] as const;
export type Category = (typeof SEC_CATEGORIES)[number][0];
const category = z.enum(
  SEC_CATEGORIES.map((c) => c[0]) as [Category, ...Category[]],
);
export const SecInputSchema = z
  .object({
    classId: z.string().uuid().optional(),
    reportingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    teacher: z
      .object({
        name: text.optional(),
        gender: z.enum(["M", "F"]).optional(),
        age: z.number().int().min(18).max(120).optional(),
        indigenous: z.enum(["yes", "no"]).optional(),
        qualification: text.optional(),
        experience: z.number().int().min(0).max(80).optional(),
        salary: text.optional(),
        specialty: text.optional(),
        subjects: text.optional(),
        lunarDate: text.optional(),
        signaturePlace: text.optional(),
      })
      .strict()
      .default({}),
    classifications: z
      .record(z.string().uuid(), z.enum(["new", "repeater"]))
      .default({}),
    aggregates: z.partialRecord(category, pairSchema).default({}),
    fingerprint: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    acknowledgeDraft: z.boolean().default(false),
  })
  .strict();
export type SecInput = z.infer<typeof SecInputSchema>;
export interface SecStudent {
  id: string;
  full_name: string;
  gender: string | null;
  date_of_birth: string | null;
  is_active: boolean | null;
  status: string | null;
  indigenous: string | null;
  orphan: string | null;
  disability: string | null;
  id_poor: string | null;
}
export interface SecEnrollment {
  id: string;
  student_id: string;
  enrollment_status: string | null;
  year_result: string | null;
  student: SecStudent | null;
}
export interface SecContext {
  teacher: {
    id: string;
    full_name: string;
    qualification_level?: string | null;
    subject_specialty?: string | null;
    subject?: string | null;
  };
  school: {
    id: string;
    name: string;
    province?: string | null;
    district?: string | null;
  };
  year: { id: string; name: string; start_date: string; end_date: string };
  classroom: {
    id: string;
    name: string;
    grade: string;
    teacher_id: string;
    school_id: string;
    academic_year_id: string;
  };
  enrollments: SecEnrollment[];
}
export interface SecStatistic {
  key: Category;
  row: number;
  label: string;
  total: number | null;
  female: number | null;
  knownTotal: number;
  knownFemale: number;
  unknown: number;
  source: "profile" | "confirmed" | "missing";
}
export interface SecReport {
  reportingDate: string;
  school: SecContext["school"];
  year: SecContext["year"];
  classroom: SecContext["classroom"];
  teacher: SecInput["teacher"] & {
    name: string;
    qualification: string;
    specialty: string;
    subjects: string;
  };
  total: number;
  female: number;
  unknownGender: number;
  enrollmentComplete: boolean;
  ages: {
    label: string;
    newTotal: number;
    newFemale: number;
    repeatTotal: number;
    repeatFemale: number;
  }[];
  unresolved: {
    id: string;
    name: string;
    reason: string;
    needsClassification: boolean;
  }[];
  classificationCandidates: { id: string; name: string }[];
  indigenous: { knownTotal: number; knownFemale: number; unknown: number };
  statistics: SecStatistic[];
  issues: string[];
  incomplete: boolean;
}
const female = (gender: string | null) => gender === "F" || gender === "ស្រី";
const knownGender = (gender: string | null) =>
  female(gender) || gender === "M" || gender === "ប្រុស";
const active = new Set(["active", "enrolled"]);
const inactive = new Set([
  "transferred_out",
  "dropped_out",
  "graduated",
  "suspended",
]);

/** Pure report rules. No health-note parsing, enrollment mutation, or implicit unknown-to-zero conversion. */
export function buildSecReport(
  context: SecContext,
  input: SecInput,
  today = phnomPenhDate(),
): SecReport {
  if (
    parseStudentDob(input.reportingDate) !== input.reportingDate ||
    input.reportingDate > today ||
    input.reportingDate < context.year.start_date ||
    input.reportingDate > context.year.end_date
  )
    throw new Error(
      "កាលបរិច្ឆេទត្រូវស្ថិតក្នុងឆ្នាំសិក្សានេះ និងមិនលើសថ្ងៃនេះ",
    );
  const issues: string[] = [];
  const unique = new Map<string, SecEnrollment>();
  for (const e of context.enrollments) {
    if (!e.student || e.student.id !== e.student_id)
      throw new Error("ទិន្នន័យសិស្សមិនពេញលេញ សូមផ្ទុកឡើងវិញ");
    const previous = unique.get(e.student_id);
    if (
      previous &&
      JSON.stringify({ ...previous, id: "" }) !==
        JSON.stringify({ ...e, id: "" })
    )
      throw new Error("មានកំណត់ត្រាចុះឈ្មោះស្ទួនដែលមិនត្រូវគ្នា");
    unique.set(e.student_id, e);
  }
  const students: SecStudent[] = [];
  for (const e of unique.values()) {
    if (
      inactive.has(e.enrollment_status || "") ||
      e.student?.is_active === false
    )
      continue;
    if (
      !active.has(e.enrollment_status || "") ||
      e.student?.is_active !== true
    ) {
      issues.push(
        "មានស្ថានភាពចុះឈ្មោះចាស់/មិនច្បាស់លាស់ដែលមិនបានរាប់ សូមផ្ទៀងផ្ទាត់",
      );
      continue;
    }
    students.push(e.student);
  }
  const teacher = {
    name: context.teacher.full_name,
    qualification: context.teacher.qualification_level || "",
    specialty: context.teacher.subject_specialty || "",
    subjects: context.teacher.subject || "",
    ...input.teacher,
  };
  for (const [key, label] of Object.entries({
    name: "ឈ្មោះគ្រូ",
    gender: "ភេទគ្រូ",
    age: "អាយុគ្រូ",
    indigenous: "ជនជាតិដើមភាគតិចរបស់គ្រូ",
    qualification: "កម្រិតវប្បធម៌",
    experience: "ឆ្នាំបម្រើការងារ",
    salary: "កម្រិតកាំប្រាក់",
    specialty: "មុខជំនាញដើម",
    subjects: "មុខវិជ្ជាបង្រៀន",
  }))
    if (
      teacher[key as keyof typeof teacher] === undefined ||
      teacher[key as keyof typeof teacher] === ""
    )
      issues.push(`មិនទាន់មានទិន្នន័យ៖ ${label}`);
  if (
    !context.school.name ||
    !context.school.province ||
    !context.school.district
  )
    issues.push("ព័ត៌មានសាលា/ខេត្ត/ស្រុកមិនទាន់ពេញលេញ");
  const ages = Array.from({ length: 10 }, (_, i) => ({
    label: i === 9 ? "21+" : String(12 + i),
    newTotal: 0,
    newFemale: 0,
    repeatTotal: 0,
    repeatFemale: 0,
  }));
  const unresolved: SecReport["unresolved"] = [];
  const classificationIds = new Set<string>();
  let unknownGender = 0;
  for (const s of students) {
    const age = calculateStudentAge(s.date_of_birth, input.reportingDate);
    const reasons: string[] = [];
    if (!knownGender(s.gender)) {
      unknownGender++;
      reasons.push("ភេទមិនច្បាស់លាស់");
    }
    if (age === null) reasons.push("ថ្ងៃខែឆ្នាំកំណើតមិនមាន/មិនត្រឹមត្រូវ");
    else if (age < 12) reasons.push("អាយុក្រោម១២ឆ្នាំ គ្មានក្រុមក្នុងគំរូ");
    const needsClassification = s.status !== "new" && s.status !== "repeater";
    if (needsClassification) classificationIds.add(s.id);
    const registration = needsClassification
      ? input.classifications[s.id]
      : s.status;
    if (!registration) reasons.push("សូមបញ្ជាក់សិស្សថ្មី/ឡើង ឬត្រួតថ្នាក់");
    if (reasons.length)
      unresolved.push({
        id: s.id,
        name: s.full_name,
        reason: reasons.join(" • "),
        needsClassification: needsClassification && !registration,
      });
    if (age !== null && age >= 12 && registration && knownGender(s.gender)) {
      const row = ages[Math.min(age - 12, 9)];
      if (registration === "new") {
        row.newTotal++;
        if (female(s.gender)) row.newFemale++;
      } else {
        row.repeatTotal++;
        if (female(s.gender)) row.repeatFemale++;
      }
    }
  }
  for (const id of Object.keys(input.classifications))
    if (!classificationIds.has(id))
      throw new Error("ការបញ្ជាក់ប្រភេទសិស្សមិនត្រូវនឹងបញ្ជីថ្នាក់បច្ចុប្បន្ន");
  if (unresolved.length)
    issues.push(
      `សិស្ស ${unresolved.length} នាក់ត្រូវផ្ទៀងផ្ទាត់អាយុ ភេទ ឬប្រភេទចុះឈ្មោះ`,
    );
  const indigenousStudents = students.filter((s) => s.indigenous === "yes");
  const indigenous = {
    knownTotal: indigenousStudents.length,
    knownFemale: indigenousStudents.filter((s) => female(s.gender)).length,
    unknown: students.filter((s) => !["yes", "no"].includes(s.indigenous || ""))
      .length,
  };
  issues.push(
    "ក្រុមអាយុជនជាតិដើមភាគតិច 12–14 មានស្ទួនក្នុងគំរូ៖ រង់ចាំសាលាបញ្ជាក់។ ផ្នែកនេះមិនទាន់អាចចេញជាផ្លូវការ",
  );
  const statistics: SecStatistic[] = SEC_CATEGORIES.map(([key, row, label]) => {
    let knownTotal = 0,
      knownFemale = 0,
      unknown = 0;
    for (const s of students) {
      const value =
        key === "disability"
          ? s.disability === "none"
            ? false
            : ["mild", "severe"].includes(s.disability || "")
              ? true
              : null
          : key === "orphan"
            ? s.orphan === "yes"
              ? true
              : s.orphan === "no"
                ? false
                : null
            : key === "poverty"
              ? ["level_1", "level_2"].includes(s.id_poor || "")
                ? true
                : null
              : null;
      if (value === null || (value && !knownGender(s.gender))) unknown++;
      if (value === true) {
        knownTotal++;
        if (female(s.gender)) knownFemale++;
      }
    }
    // Absence of a structured source remains unknown even for an empty roster.
    const supported = key === "disability" || key === "orphan";
    const complete = supported && unknown === 0;
    const override = input.aggregates[key];
    if (
      override &&
      (complete ||
        override.female > override.total ||
        override.total > students.length ||
        override.female >
          students.filter((s) => female(s.gender)).length + unknownGender ||
        override.total - override.female >
          students.length - students.filter((s) => female(s.gender)).length ||
        override.total < knownTotal ||
        override.female < knownFemale)
    )
      throw new Error(
        `ចំនួនមិនត្រឹមត្រូវ ឬមិនត្រូវនឹងទិន្នន័យដែលមាន៖ ${label}`,
      );
    return {
      key,
      row,
      label,
      knownTotal,
      knownFemale,
      unknown,
      total: complete ? knownTotal : (override?.total ?? null),
      female: complete ? knownFemale : (override?.female ?? null),
      source: complete ? "profile" : override ? "confirmed" : "missing",
    };
  });
  const missing = statistics.filter((s) => s.source === "missing");
  if (missing.length)
    issues.push(
      `ប្រភេទការលំបាក ${missing.length} មិនទាន់មានទិន្នន័យ ឬការបញ្ជាក់ចំនួន`,
    );
  if (indigenous.unknown)
    issues.push(`ព័ត៌មានជនជាតិដើមភាគតិចមិនទាន់មាន ${indigenous.unknown} នាក់`);
  return {
    reportingDate: input.reportingDate,
    school: context.school,
    year: context.year,
    classroom: context.classroom,
    teacher,
    total: students.length,
    female: students.filter((s) => female(s.gender)).length,
    unknownGender,
    enrollmentComplete:
      unresolved.length === 0 &&
      !issues.some((s) => s.includes("ស្ថានភាពចុះឈ្មោះ")),
    ages,
    unresolved,
    classificationCandidates: students
      .filter((s) => classificationIds.has(s.id))
      .map((s) => ({ id: s.id, name: s.full_name })),
    indigenous,
    statistics,
    issues,
    incomplete: issues.length > 0,
  };
}

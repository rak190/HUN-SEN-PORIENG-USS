import type { SecContext, SecInput, SecStudent } from "../../lib/sec/report";
export const secId = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export function secStudent(
  n: number,
  patch: Partial<SecStudent> = {},
): SecStudent {
  return {
    id: secId(n),
    full_name: `Synthetic ${n}`,
    gender: n % 2 ? "M" : "F",
    date_of_birth: "2013-11-01",
    is_active: true,
    status: "new",
    indigenous: "no",
    orphan: "no",
    disability: "none",
    id_poor: "none",
    ...patch,
  };
}
export function secContext(
  students: SecStudent[] = [secStudent(100), secStudent(101)],
): SecContext {
  return {
    teacher: {
      id: secId(1),
      full_name: "គ្រូ សាកល្បង",
      subject: "ICT",
      subject_specialty: "ICT",
      qualification_level: "បរិញ្ញាបត្រ",
    },
    school: {
      id: "synthetic-school",
      name: "សាលាសាកល្បង",
      province: "ខេត្តសាកល្បង",
      district: "ស្រុកសាកល្បង",
    },
    classroom: {
      id: secId(10),
      name: "8ខ",
      grade: "8",
      teacher_id: secId(1),
      school_id: "synthetic-school",
      academic_year_id: secId(20),
    },
    year: {
      id: secId(20),
      name: "2026-2027",
      start_date: "2026-01-01",
      end_date: "2027-12-31",
    },
    enrollments: students.map((student, i) => ({
      id: secId(1000 + i),
      student_id: student.id,
      enrollment_status: "active",
      year_result: "enrolled",
      student,
    })),
  };
}
export function secInput(patch: Partial<SecInput> = {}): SecInput {
  return {
    classId: secId(10),
    reportingDate: "2026-01-01",
    teacher: {
      gender: "M",
      age: 30,
      indigenous: "no",
      experience: 0,
      salary: "TEST",
    },
    aggregates: {},
    classifications: {},
    acknowledgeDraft: false,
    ...patch,
  };
}

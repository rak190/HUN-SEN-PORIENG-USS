import { NextResponse } from "next/server";
import { loadMonthlyExamExport } from "@/lib/monthly-exam-export-server";
import { generateMonthlyExamWorkbook } from "@/lib/monthly-sheet-generator";
import { ACADEMIC_PERIODS } from "@/lib/academic-periods";
import { examPeriodTitle } from "@/lib/monthly-exam-config";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const period = ACADEMIC_PERIODS.find((p) => p.id === params.get("period"));
    if (!period)
      return NextResponse.json(
        { error: "ខែប្រឡងមិនត្រឹមត្រូវ។" },
        { status: 400 },
      );
    const context = await loadMonthlyExamExport(
      params.get("academicYearId") || "",
    );
    const { workbook } = generateMonthlyExamWorkbook(
      context.students,
      context.classes,
      examPeriodTitle(period),
      context.academicYearName,
    );
    const bytes = await workbook.xlsx.writeBuffer();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="monthly-exam.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "មិនអាចបង្កើតឯកសារបានទេ។",
      },
      { status: 400 },
    );
  }
}

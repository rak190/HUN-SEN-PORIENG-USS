import { NextResponse } from "next/server";
import { examExportAdmin } from "@/lib/monthly-exam-export-server";
import {
  examDriveClient,
  assertPrivateDriveFile,
} from "@/lib/services/googleExamDrive";
import { z } from "zod";
export const runtime = "nodejs";
export const maxDuration = 60;

/** Private read for the existing score-import link field. Never proxies arbitrary URLs/files. */
export async function GET(request: Request) {
  try {
    const { schoolId, db } = await examExportAdmin();
    const params = new URL(request.url).searchParams;
    const fileId = params.get("fileId") || "";
    if (!/^[A-Za-z0-9_-]{10,200}$/.test(fileId))
      return NextResponse.json(
        { error: "សូមប្រើតំណ Google Sheets ធម្មតា ឬអាប់ឡូត Excel ដោយផ្ទាល់។" },
        { status: 400 },
      );
    const academicYearId = z.uuid().parse(params.get("academicYearId"));
    const { data: year, error: yearError } = await db
      .from("academic_years")
      .select("id")
      .eq("id", academicYearId)
      .eq("school_id", schoolId)
      .single();
    if (yearError || !year)
      return NextResponse.json(
        { error: "ឆ្នាំសិក្សាមិនស្ថិតក្នុងសាលារបស់អ្នកទេ។" },
        { status: 403 },
      );
    const { drive } = await examDriveClient(schoolId);
    const { data: file } = await drive.files.get({
      fileId,
      supportsAllDrives: true,
      fields: "id,mimeType,appProperties,trashed",
    });
    if (
      file.trashed ||
      file.mimeType !== "application/vnd.google-apps.spreadsheet" ||
      file.appProperties?.schoolId !== schoolId ||
      file.appProperties?.academicYearId !== year.id ||
      file.appProperties?.syntheticOnly === "true" ||
      !/^[a-f0-9]{64}$/.test(file.appProperties?.sourceTemplate || "")
    )
      return NextResponse.json(
        {
          error:
            "តំណនេះមិនមែនជាឯកសារប្រឡងសម្រាប់សាលា និងឆ្នាំសិក្សាដែលបានជ្រើសទេ។ សូមពិនិត្យតំណ ឬទាញយក Excel តាមគណនីដែលមានសិទ្ធិ។",
        },
        { status: 403 },
      );
    await assertPrivateDriveFile(drive, fileId);
    const exported = await drive.files.export(
      {
        fileId,
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      { responseType: "arraybuffer" },
    );
    return new Response(new Uint8Array(exported.data as ArrayBuffer), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="school-exam.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error:
          "មិនអាចអានឯកសារឯកជនតាម Google OAuth បានទេ។ សូមអ្នកគ្រប់គ្រងពិនិត្យការតភ្ជាប់ ឬទាញយក Excel តាមគណនីដែលមានសិទ្ធិ។ មិនចាំបាច់បើកជាសាធារណៈទេ។",
      },
      { status: 403 },
    );
  }
}

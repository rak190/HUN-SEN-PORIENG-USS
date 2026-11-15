import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { examDriveClient, assertPrivateDriveFile } from "./googleExamDrive";
import {
  generateMonthlyExamWorkbook,
  MONTHLY_EXAM_REFERENCE,
  type ExamClass,
  type ExamStudent,
} from "../monthly-sheet-generator";
import { compareExamWorkbooks } from "../excel/monthly-exam-comparison";

/** New private native Google Sheet, converted from exactly the same workbook as offline export. */
export async function createLiveExamGoogleSheet(options: {
  examMonth: string;
  academicYearName: string;
  academicYearId:string;
  schoolId: string;
  students: ExamStudent[];
  classes: ExamClass[];
}) {
  const { workbook } = generateMonthlyExamWorkbook(
    options.students,
    options.classes,
    options.examMonth,
    options.academicYearName,
  );
  return uploadNativeExamWorkbook(workbook, {
    schoolId: options.schoolId,
    academicYearId:options.academicYearId,
    name: `បញ្ជីឈ្មោះសិស្សប្រឡង${options.examMonth} ឆ្នាំសិក្សា ${options.academicYearName}`,
  });
}

export class ExamTemplateConversionError extends Error {
  constructor(readonly mismatches: string[]) {
    super(
      "ការបម្លែង Google Sheets មិនត្រូវគ្នានឹងគំរូដើម។ សូមប្រើ Excel ហើយឱ្យអ្នកគ្រប់គ្រងពិនិត្យការបម្លែង។",
    );
  }
}

/** Internal server operation shared with the synthetic live verification gate; not a Server Action. */
export async function uploadNativeExamWorkbook(
  workbook: ExcelJS.Workbook,
  options: { schoolId: string; name: string; academicYearId:string; syntheticOnly?:boolean },
) {
  const { drive, config } = await examDriveClient(options.schoolId);
  const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
  let spreadsheetId: string | undefined;
  try {
    const file = await drive.files.create({
      supportsAllDrives: true,
      requestBody: {
        name: options.name,
        mimeType: "application/vnd.google-apps.spreadsheet",
        parents: config.folderId ? [config.folderId] : undefined,
        appProperties: {
          sourceTemplate: MONTHLY_EXAM_REFERENCE.sha256,
          schoolId: options.schoolId,
          academicYearId:options.academicYearId,
          syntheticOnly:options.syntheticOnly?'true':'false',
        },
      },
      media: {
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        body: Readable.from(bytes),
      },
      fields: "id,webViewLink,mimeType",
    });
    spreadsheetId = file.data.id || undefined;
    if (
      !spreadsheetId ||
      file.data.mimeType !== "application/vnd.google-apps.spreadsheet" ||
      !file.data.webViewLink
    )
      throw new Error("Google Drive មិនបានបញ្ជាក់ឯកសារដែលបានបង្កើតទេ។");
    await assertPrivateDriveFile(drive, spreadsheetId);
    // Verify the native conversion by exporting it back. Formula text/merges alone cannot prove fidelity.
    const converted = await drive.files.export(
      {
        fileId: spreadsheetId,
        mimeType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
      { responseType: "arraybuffer" },
    );
    const readback = new ExcelJS.Workbook();
    await readback.xlsx.load(converted.data as ExcelJS.Buffer);
    const comparison = compareExamWorkbooks(workbook, readback);
    if (!comparison.passed)
      throw new ExamTemplateConversionError(comparison.errors.slice(0, 100));
    return {
      spreadsheetId,
      url: file.data.webViewLink,
      verified: true as const,
    };
  } catch (error) {
    if (spreadsheetId) {
      try {
        await drive.files.update({
          fileId: spreadsheetId,
          supportsAllDrives: true,
          requestBody: { trashed: true },
        });
      } catch {
        throw new Error(
          "ការផ្ទៀងផ្ទាត់ឯកសារបរាជ័យ។ មិនអាចផ្លាស់ទីឯកសារថ្មីទៅធុងសំរាមបានទេ។ សូមអ្នកគ្រប់គ្រងពិនិត្យ Google Drive។",
        );
      }
    }
    // Do not return Google request configs, credentials, raw student values or token-bearing errors.
    if (error instanceof Error && /[\u1780-\u17ff]/.test(error.message))
      throw error;
    throw new Error(
      "មិនអាចបង្កើត Google Sheets បានទេ។ សូមពិនិត្យ OAuth, សិទ្ធិថត និងសេវា Google Drive។",
    );
  }
}

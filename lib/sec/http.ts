import { prepareSecReport, SecError } from "./server";
import { generateSecWorkbook } from "../excel/sec-export";

export async function secResponse(request: Request, download = false) {
  try {
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      throw new SecError("ទម្រង់សំណើមិនត្រឹមត្រូវ", 415);
    const body = await request.text();
    if (body.length > 64000) throw new SecError("សំណើធំពេក", 413);
    let raw: unknown;
    try {
      raw = JSON.parse(body);
    } catch {
      throw new SecError("ទិន្នន័យមិនត្រឹមត្រូវ");
    }
    const { input, report, fingerprint } = await prepareSecReport(raw);
    if (!download)
      return Response.json(
        { report, fingerprint },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    if (input.fingerprint !== fingerprint)
      throw new SecError("ទិន្នន័យបានផ្លាស់ប្ដូរ សូមមើលជាមុនម្ដងទៀត", 409);
    if (report.incomplete && !input.acknowledgeDraft)
      throw new SecError("សូមបញ្ជាក់ការទាញយកសេចក្តីព្រាងដែលមិនទាន់ពេញលេញ", 409);
    const bytes = await generateSecWorkbook(report);
    const filename =
      `SEC_ថ្នាក់_${report.classroom.name}_${report.year.name}.xlsx`.replace(
        /[\\/:*?"<>|\r\n]/g,
        "_",
      );
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="SEC.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const expected = error instanceof SecError;
    return Response.json(
      {
        error: expected
          ? error.message
          : "មិនអាចបង្កើតតារាង SEC សូមព្យាយាមម្ដងទៀត",
      },
      {
        status: expected ? error.status : 500,
        headers: { "Cache-Control": "private, no-store" },
      },
    );
  }
}

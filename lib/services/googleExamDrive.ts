import { google, type drive_v3 } from "googleapis";

export function googleExamDestination(
  schoolId: string,
  env: Record<string, string | undefined> = process.env,
) {
  if (!env.GOOGLE_EXPORT_SCHOOL_ID || env.GOOGLE_EXPORT_SCHOOL_ID !== schoolId)
    throw new Error(
      "សូមឱ្យអ្នកគ្រប់គ្រងកំណត់ GOOGLE_EXPORT_SCHOOL_ID សម្រាប់ Google Drive របស់សាលា។",
    );
  const oauth = [
    env.GOOGLE_OAUTH_CLIENT_ID,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_OAUTH_REFRESH_TOKEN,
  ];
  if (oauth.some(Boolean)) {
    if (!oauth.every(Boolean))
      throw new Error(
        "ការកំណត់ Google OAuth មិនពេញលេញ។ ត្រូវការ CLIENT_ID, CLIENT_SECRET និង REFRESH_TOKEN នៅម៉ាស៊ីនមេ។",
      );
    const auth = new google.auth.OAuth2(oauth[0], oauth[1]);
    auth.setCredentials({ refresh_token: oauth[2] });
    return {
      auth,
      folderId: env.GOOGLE_OAUTH_FOLDER_ID,
      sharedDriveId: undefined,
      mode: "oauth" as const,
    };
  }
  if (
    !env.GOOGLE_SHARED_DRIVE_ID ||
    !env.GOOGLE_DRIVE_FOLDER_ID ||
    !env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    !env.GOOGLE_PRIVATE_KEY
  )
    throw new Error(
      "សូមកំណត់ Google OAuth សម្រាប់ My Drive ឬ Shared Drive របស់អង្គការ។ Service Account មិនអាចរក្សាទុកឯកសារក្នុង My Drive បានទេ។",
    );
  const auth = new google.auth.GoogleAuth({
    credentials: {
      client_email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      private_key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, "\n"),
    },
    // The organization's ACL-limited service account must inspect an existing Shared Drive folder.
    // This does not broaden the normal user's OAuth drive.file grant.
    scopes: ["https://www.googleapis.com/auth/drive"],
  });
  return {
    auth,
    folderId: env.GOOGLE_DRIVE_FOLDER_ID,
    sharedDriveId: env.GOOGLE_SHARED_DRIVE_ID,
    mode: "shared-drive" as const,
  };
}
/** Broad inherited access is never repaired by weakening sharing. Reject the destination. */
export async function assertPrivateDriveFile(
  drive: drive_v3.Drive,
  fileId: string,
) {
  let pageToken: string | undefined;
  do {
    const response = await drive.permissions.list({
      fileId,
      supportsAllDrives: true,
      pageSize: 100,
      pageToken,
      fields: "nextPageToken,permissions(type,role,deleted)",
    });
    if (
      response.data.permissions?.some(
        (p) => !p.deleted && (p.type === "anyone" || p.type === "domain"),
      )
    )
      throw new Error(
        "ថត Google Drive នេះមានការចែករំលែកទូលំទូលាយ។ សូមប្រើថតឯកជនសម្រាប់ព័ត៌មានសិស្ស។",
      );
    pageToken = response.data.nextPageToken || undefined;
  } while (pageToken);
}
export async function examDriveClient(schoolId: string) {
  const config = googleExamDestination(schoolId);
  const drive = google.drive({ version: "v3", auth: config.auth });
  if (config.folderId) {
    const { data: folder } = await drive.files.get({
      fileId: config.folderId,
      supportsAllDrives: true,
      fields: "id,mimeType,driveId,trashed,capabilities(canAddChildren)",
    });
    if (
      folder.trashed ||
      folder.mimeType !== "application/vnd.google-apps.folder" ||
      !folder.capabilities?.canAddChildren
    )
      throw new Error("មិនមានសិទ្ធិបង្កើតឯកសារក្នុងថត Google Drive នេះទេ។");
    if (
      config.mode === "shared-drive" &&
      folder.driveId !== config.sharedDriveId
    )
      throw new Error("ថតដែលបានកំណត់មិនស្ថិតក្នុង Shared Drive របស់អង្គការទេ។");
    await assertPrivateDriveFile(drive, config.folderId);
  }
  return { drive, config };
}

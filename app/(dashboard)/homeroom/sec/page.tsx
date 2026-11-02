import { redirect } from "next/navigation";
import { AlertCircle } from "lucide-react";
import { loadSecSetup, SecError } from "@/lib/sec/server";
import SecClient from "./SecClient";

export const dynamic = "force-dynamic";
export default async function SecPage() {
  let setup;
  try {
    setup = await loadSecSetup();
  } catch (error) {
    if (error instanceof SecError && error.status === 401) redirect("/login");
    if (error instanceof SecError && error.status === 403) redirect("/");
    return (
      <div className="max-w-4xl mx-auto p-8 bg-white rounded-3xl border border-slate-200 shadow-sm">
        <AlertCircle className="text-amber-500 mb-3" />
        <p role="alert" className="font-bold">
          មិនអាចផ្ទុកតារាង SEC សូមផ្ទុកទំព័រឡើងវិញ
        </p>
      </div>
    );
  }
  if (!setup.year || setup.classes.length === 0)
    return (
      <div className="max-w-4xl mx-auto p-12 text-center bg-white rounded-3xl border border-slate-200 shadow-sm">
        <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h1 className="text-xl font-black text-slate-900 mb-2">តារាង SEC</h1>
        <p className="font-semibold text-slate-500">
          {!setup.year
            ? "មិនមានឆ្នាំសិក្សាសកម្មទេ សូមទាក់ទងអ្នកគ្រប់គ្រងប្រព័ន្ធ។"
            : "អ្នកមិនទាន់មានថ្នាក់ទទួលបន្ទុកក្នុងឆ្នាំសិក្សានេះទេ សូមទាក់ទងអ្នកគ្រប់គ្រង។"}
        </p>
      </div>
    );
  return (
    <SecClient
      classes={setup.classes}
      year={setup.year}
      teacher={{
        name: setup.profile.full_name,
        qualification: setup.profile.qualification_level || "",
        specialty: setup.profile.subject_specialty || "",
        subjects: setup.profile.subject || "",
      }}
    />
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
} from "lucide-react";
import { phnomPenhDate } from "@/lib/students/derived-profile";
import { type Category, type SecInput, type SecReport } from "@/lib/sec/report";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";

interface Props {
  classes: { id: string; name: string }[];
  year: { id: string; name: string };
  teacher: SecInput["teacher"];
}
type AggregateDraft = { total: string; female: string; confirmed: boolean };
const field =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold disabled:opacity-50 disabled:cursor-not-allowed";
const teacherFields = [
  ["name", "ឈ្មោះគ្រូជាអក្សរខ្មែរ"],
  ["age", "អាយុគ្រូ"],
  ["qualification", "កម្រិតវប្បធម៌"],
  ["experience", "ចំនួនឆ្នាំបម្រើការងារអប់រំ"],
  ["salary", "កម្រិតកាំប្រាក់"],
  ["specialty", "មុខជំនាញដើម"],
  ["subjects", "មុខវិជ្ជាបង្រៀន"],
  ["signaturePlace", "ទីកន្លែងចុះហត្ថលេខា (ជាជម្រើស)"],
  ["lunarDate", "កាលបរិច្ឆេទចន្ទគតិដែលបានផ្ទៀងផ្ទាត់ (ជាជម្រើស)"],
] as const;

export default function SecClient({
  classes,
  year,
  teacher: initialTeacher,
}: Props) {
  const [classId, setClassId] = useState(classes[0].id),
    [reportingDate, setDate] = useState(phnomPenhDate);
  const [teacher, setTeacher] = useState(initialTeacher),
    [classifications, setClassifications] = useState<
      SecInput["classifications"]
    >({});
  const [aggregates, setAggregates] = useState<
    Partial<Record<Category, AggregateDraft>>
  >({});
  const [preview, setPreview] = useState<{
      report: SecReport;
      fingerprint: string;
    } | null>(null),
    [review, setReview] = useState<SecReport | null>(null);
  const [acknowledgeDraft, setAcknowledge] = useState(false),
    [busy, setBusy] = useState<"preview" | "export" | null>(null),
    [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);
  const submitting = useRef(false);
  useUnsavedChanges(dirty);
  useEffect(() => {
    const click = (event: MouseEvent) => {
      const link = (event.target as Element)?.closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        dirty &&
        link &&
        !link.download &&
        ["http:", "https:"].includes(link.protocol) &&
        link.target !== "_blank" &&
        link.origin === location.origin &&
        link.pathname !== location.pathname &&
        !window.confirm(
          "មានព័ត៌មានបញ្ចូលសម្រាប់ការនាំចេញដែលមិនបានរក្សាទុក។ តើចាកចេញមែនទេ?",
        )
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const navigation = (window as unknown as { navigation?: EventTarget })
      .navigation;
    const traverse = (event: Event) => {
      const navigate = event as Event & {
        navigationType?: string;
        destination?: { url: string };
      };
      if (
        dirty &&
        navigate.cancelable &&
        navigate.navigationType === "traverse" &&
        navigate.destination &&
        new URL(navigate.destination.url).pathname !== location.pathname &&
        !window.confirm("មានព័ត៌មានបញ្ចូលសម្រាប់ឯកសារនេះ។ តើចាកចេញមែនទេ?")
      )
        navigate.preventDefault();
    };
    navigation?.addEventListener("navigate", traverse);
    document.addEventListener("click", click, true);
    return () => {
      navigation?.removeEventListener("navigate", traverse);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  function changed() {
    setDirty(true);
    setPreview(null);
    setAcknowledge(false);
    setError("");
  }
  function payload(): SecInput {
    const confirmed: SecInput["aggregates"] = {};
    for (const [key, value] of Object.entries(aggregates))
      if (value?.confirmed) {
        if (!/^\d+$/.test(value.total) || !/^\d+$/.test(value.female))
          throw new Error(
            "សូមបំពេញចំនួនសរុប និងស្រីឱ្យបានច្បាស់ រួមទាំងលេខ 0 ប្រសិនបើគ្មាន",
          );
        confirmed[key as Category] = {
          total: Number(value.total),
          female: Number(value.female),
          confirmed: true,
        };
      }
    return {
      classId,
      reportingDate,
      teacher,
      classifications,
      aggregates: confirmed,
      acknowledgeDraft,
    };
  }
  async function submit(download = false) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(download ? "export" : "preview");
    setError("");
    try {
      const body = {
        ...payload(),
        ...(download ? { fingerprint: preview?.fingerprint } : {}),
      };
      const response = await fetch(
        `/api/homeroom/sec/${download ? "export" : "preview"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          cache: "no-store",
        },
      );
      if (!response.ok) {
        const failure = await response.json();
        if (response.status === 409) setPreview(null);
        throw new Error(failure.error || "សំណើមិនបានជោគជ័យ");
      }
      if (download) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download =
          `SEC_ថ្នាក់_${review?.classroom.name || ""}_${year.name}.xlsx`.replace(
            /[\\/:*?"<>|\r\n]/g,
            "_",
          );
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const result = await response.json();
        setPreview(result);
        setReview(result.report);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "មិនអាចតភ្ជាប់ សូមព្យាយាមម្ដងទៀត",
      );
    } finally {
      submitting.current = false;
      setBusy(null);
    }
  }
  const report = preview?.report;
  function teacherChange(
    key: (typeof teacherFields)[number][0],
    value: string,
  ) {
    changed();
    setTeacher((previous) => {
      const next = { ...previous };
      if (key === "age" || key === "experience") {
        if (value === "") delete next[key];
        else next[key] = Number(value);
      } else next[key] = value;
      return next;
    });
  }
  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-8">
      <div className="flex items-center gap-3">
        <div className="p-3 rounded-2xl bg-blue-50 text-[#155EEF]">
          <FileSpreadsheet className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-900">តារាង SEC</h1>
          <p className="text-sm font-semibold text-slate-500 mt-1">
            បូកស្រង់ស្ថិតិសិស្សតាមថ្នាក់ និងទាញយកឯកសារ Excel
          </p>
        </div>
      </div>
      <section className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-5">
        <fieldset disabled={!!busy} className="space-y-5 disabled:opacity-70">
          <div className="flex flex-wrap items-center gap-3">
            <span className="bg-blue-50 text-blue-700 rounded-xl px-3 py-2 text-sm font-bold">
              ឆ្នាំសិក្សា {year.name}
            </span>
            {classes.length === 1 ? (
              <span className="bg-slate-100 text-slate-700 rounded-xl px-3 py-2 text-sm font-bold">
                ថ្នាក់ {classes[0].name}
              </span>
            ) : (
              <label className="text-sm font-bold">
                ថ្នាក់ទទួលបន្ទុក
                <select
                  aria-label="ថ្នាក់ទទួលបន្ទុក"
                  className={field}
                  value={classId}
                  onChange={(e) => {
                    if (
                      dirty &&
                      !window.confirm(
                        "ប្ដូរថ្នាក់នឹងលុបការបញ្ជាក់ចំនួន និងប្រភេទសិស្ស។ បន្តមែនទេ?",
                      )
                    )
                      return;
                    changed();
                    setClassId(e.target.value);
                    setClassifications({});
                    setAggregates({});
                    setReview(null);
                  }}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label className="block max-w-xs text-sm font-bold text-slate-700">
            កាលបរិច្ឆេទយោងស្ថិតិ
            <input
              aria-label="កាលបរិច្ឆេទយោងស្ថិតិ"
              type="date"
              value={reportingDate}
              max={phnomPenhDate()}
              className={`${field} mt-2`}
              onChange={(e) => {
                changed();
                setDate(e.target.value);
              }}
            />
          </label>
          <p className="text-sm text-slate-500 font-medium">
            ប្រើបញ្ជីសិស្សបច្ចុប្បន្ន។ កាលបរិច្ឆេទនេះសម្រាប់គណនាអាយុ
            មិនមែនស្ដារបញ្ជីសិស្សពីអតីតកាលទេ។
          </p>
          <details className="rounded-2xl border border-slate-200 p-4" open>
            <summary className="font-bold cursor-pointer text-slate-800">
              ព័ត៌មានគ្រូ និងហត្ថលេខា
            </summary>
            <p className="text-xs text-slate-500 mt-2 mb-4">
              ព័ត៌មានបំពេញនៅទីនេះប្រើសម្រាប់ឯកសារនេះប៉ុណ្ណោះ
              មិនកែប្រែប្រវត្តិរូបទេ។
            </p>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {teacherFields.map(([key, label]) => (
                <label key={key} className="text-sm font-bold text-slate-700">
                  {label}
                  <input
                    aria-label={label}
                    className={`${field} mt-2`}
                    type={
                      key === "age" || key === "experience" ? "number" : "text"
                    }
                    min={key === "age" ? 18 : 0}
                    max={
                      key === "age"
                        ? 120
                        : key === "experience"
                          ? 80
                          : undefined
                    }
                    maxLength={250}
                    value={teacher[key] ?? ""}
                    onChange={(e) => teacherChange(key, e.target.value)}
                  />
                </label>
              ))}
              <label className="text-sm font-bold text-slate-700">
                ភេទគ្រូ
                <select
                  aria-label="ភេទគ្រូ"
                  className={`${field} mt-2`}
                  value={teacher.gender ?? ""}
                  onChange={(e) => {
                    changed();
                    setTeacher({
                      ...teacher,
                      gender: (e.target.value || undefined) as
                        | "M"
                        | "F"
                        | undefined,
                    });
                  }}
                >
                  <option value="">មិនទាន់បញ្ជាក់</option>
                  <option value="M">ប្រុស</option>
                  <option value="F">ស្រី</option>
                </select>
              </label>
              <label className="text-sm font-bold text-slate-700">
                គ្រូជនជាតិដើមភាគតិច
                <select
                  aria-label="គ្រូជនជាតិដើមភាគតិច"
                  className={`${field} mt-2`}
                  value={teacher.indigenous ?? ""}
                  onChange={(e) => {
                    changed();
                    setTeacher({
                      ...teacher,
                      indigenous: (e.target.value || undefined) as
                        | "yes"
                        | "no"
                        | undefined,
                    });
                  }}
                >
                  <option value="">មិនទាន់បញ្ជាក់</option>
                  <option value="yes">ពិតមែន</option>
                  <option value="no">ទេ</option>
                </select>
              </label>
            </div>
          </details>
          {review && (
            <details className="rounded-2xl border border-slate-200 p-4">
              <summary className="font-bold cursor-pointer text-slate-800">
                បញ្ជាក់ព័ត៌មានខ្វះ និងចំនួនសរុប
              </summary>
              {review.unresolved.length > 0 && (
                <div className="mt-4 space-y-3">
                  <h2 className="font-bold">សិស្សត្រូវផ្ទៀងផ្ទាត់</h2>
                  {review.unresolved.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl bg-amber-50 p-3 text-sm"
                    >
                      <p className="font-bold">{s.name}</p>
                      <p className="text-amber-800 mt-1">{s.reason}</p>
                      {s.needsClassification && (
                        <select
                          aria-label={`ប្រភេទចុះឈ្មោះ ${s.name}`}
                          className={`${field} mt-2 max-w-xs`}
                          value={classifications[s.id] || ""}
                          onChange={(e) => {
                            changed();
                            setClassifications((previous) => {
                              const next = { ...previous };
                              if (e.target.value)
                                next[s.id] = e.target.value as
                                  | "new"
                                  | "repeater";
                              else delete next[s.id];
                              return next;
                            });
                          }}
                        >
                          <option value="">សូមផ្ទៀងផ្ទាត់ និងជ្រើសរើស</option>
                          <option value="new">សិស្សថ្មី / ឡើងថ្នាក់</option>
                          <option value="repeater">សិស្សត្រួតថ្នាក់</option>
                        </select>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {review.classificationCandidates
                .filter(
                  (s) =>
                    !review.unresolved.some(
                      (u) => u.id === s.id && u.needsClassification,
                    ),
                )
                .map((s) => (
                  <label key={s.id} className="block text-sm font-bold mt-3">
                    ប្រភេទចុះឈ្មោះ {s.name}
                    <select
                      aria-label={`ប្រភេទចុះឈ្មោះ ${s.name}`}
                      className={`${field} mt-2 max-w-xs`}
                      value={classifications[s.id] || ""}
                      onChange={(e) => {
                        changed();
                        setClassifications((previous) => {
                          const next = { ...previous };
                          if (e.target.value)
                            next[s.id] = e.target.value as "new" | "repeater";
                          else delete next[s.id];
                          return next;
                        });
                      }}
                    >
                      <option value="">សូមផ្ទៀងផ្ទាត់ និងជ្រើសរើស</option>
                      <option value="new">សិស្សថ្មី / ឡើងថ្នាក់</option>
                      <option value="repeater">សិស្សត្រួតថ្នាក់</option>
                    </select>
                  </label>
                ))}
              <p className="text-sm text-slate-500 my-4">
                បំពេញតែចំនួនដែលបានផ្ទៀងផ្ទាត់។ លេខ 0 មានន័យថាបានបញ្ជាក់ថាគ្មាន។
                សិស្សម្នាក់អាចមានការលំបាកច្រើនប្រភេទ។
              </p>
              <div className="space-y-3">
                {review.statistics
                  .filter((s) => s.source !== "profile")
                  .map((s) => {
                    const value = aggregates[s.key] || {
                      total: "",
                      female: "",
                      confirmed: false,
                    };
                    const update = (patch: Partial<AggregateDraft>) => {
                      changed();
                      setAggregates((previous) => ({
                        ...previous,
                        [s.key]: { ...value, ...patch },
                      }));
                    };
                    return (
                      <div
                        key={s.key}
                        className="rounded-xl border border-slate-200 p-3 grid gap-3 sm:grid-cols-[1fr_90px_90px] items-start"
                      >
                        <div>
                          <p className="text-sm font-bold">{s.label}</p>
                          <p className="text-xs text-slate-500 mt-1">
                            បានដឹងយ៉ាងតិច {s.knownTotal} នាក់ (ស្រី{" "}
                            {s.knownFemale})
                          </p>
                          <label className="flex items-center gap-2 text-xs font-semibold mt-2">
                            <input
                              type="checkbox"
                              checked={value.confirmed}
                              onChange={(e) =>
                                update({ confirmed: e.target.checked })
                              }
                            />
                            ខ្ញុំបានផ្ទៀងផ្ទាត់ចំនួននេះ
                          </label>
                        </div>
                        <label className="text-xs font-bold">
                          សរុប
                          <input
                            aria-label={`${s.label} សរុប`}
                            type="number"
                            min="0"
                            max={review.total}
                            value={value.total}
                            className={`${field} mt-1`}
                            onChange={(e) => update({ total: e.target.value })}
                          />
                        </label>
                        <label className="text-xs font-bold">
                          ស្រី
                          <input
                            aria-label={`${s.label} ស្រី`}
                            type="number"
                            min="0"
                            max={review.total}
                            value={value.female}
                            className={`${field} mt-1`}
                            onChange={(e) => update({ female: e.target.value })}
                          />
                        </label>
                      </div>
                    );
                  })}
              </div>
            </details>
          )}
        </fieldset>
        <div className="border-t border-slate-100 pt-5 space-y-3">
          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 text-red-700 p-3 text-sm font-bold"
            >
              {error}
            </p>
          )}
          {report?.incomplete && (
            <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 font-semibold">
              <input
                type="checkbox"
                className="mt-1"
                disabled={!!busy}
                checked={acknowledgeDraft}
                onChange={(e) => setAcknowledge(e.target.checked)}
              />
              ខ្ញុំយល់ថាឯកសារនេះជាសេចក្តីព្រាង និងមិនទាន់មានទិន្នន័យពេញលេញ។
            </label>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!!busy}
              className={`${button} bg-blue-50 text-[#155EEF]`}
              onClick={() => void submit()}
            >
              {busy === "preview" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
              មើលជាមុន
            </button>
            <button
              type="button"
              disabled={
                !!busy || !preview || (report?.incomplete && !acknowledgeDraft)
              }
              className={`${button} bg-[#155EEF] text-white shadow-sm`}
              onClick={() => void submit(true)}
            >
              {busy === "export" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              ទាញយកតារាង SEC
            </button>
          </div>
          {!preview && review && (
            <p className="text-sm font-semibold text-amber-700">
              មានការផ្លាស់ប្ដូរ សូមចុច មើលជាមុន ម្ដងទៀត។
            </p>
          )}
        </div>
      </section>
      {report && (
        <section
          className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-5"
          aria-label="មើលតារាង SEC ជាមុន"
        >
          <h2 className="text-lg font-black text-slate-900">
            សេចក្តីសង្ខេបមុនទាញយក
          </h2>
          <p className="text-sm font-semibold text-slate-500">
            ទិន្នន័យសិស្សត្រូវបានបូកស្រង់ដោយស្វ័យប្រវត្តិ។
            សូមផ្ទៀងផ្ទាត់មុនទាញយក។
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-blue-50 rounded-2xl p-4">
              <p className="text-sm font-bold text-blue-700">សិស្សសរុប</p>
              <p className="text-3xl font-black text-slate-900 mt-2">
                {report.total}
              </p>
            </div>
            <div className="bg-slate-50 rounded-2xl p-4">
              <p className="text-sm font-bold text-slate-600">សិស្សស្រី</p>
              <p className="text-3xl font-black text-slate-900 mt-2">
                {report.female}
                {report.unknownGender > 0 ? " + មិនទាន់បញ្ជាក់" : ""}
              </p>
            </div>
          </div>
          <div className="rounded-2xl bg-amber-50 p-4 text-amber-900">
            <div className="flex gap-2 font-bold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              ព័ត៌មានត្រូវផ្ទៀងផ្ទាត់
            </div>
            <ul className="list-disc pl-5 mt-3 space-y-2 text-sm">
              {report.issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-sm text-left">
              <caption className="text-left p-3 font-bold">
                ស្ថិតិតាមអាយុ{" "}
                {report.enrollmentComplete
                  ? ""
                  : "(ចំនួនដែលបានដឹងប៉ុណ្ណោះ — Excel នឹងទុកទទេរហូតដល់បញ្ជាក់គ្រប់)"}
              </caption>
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "អាយុ",
                    "ថ្មី/ឡើង",
                    "ស្រី",
                    "ត្រួតថ្នាក់",
                    "ស្រី",
                    "សរុប",
                  ].map((h, i) => (
                    <th key={i} className="p-3 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.ages.map((a) => (
                  <tr key={a.label} className="border-t border-slate-100">
                    <th className="p-3">{a.label}</th>
                    {[
                      a.newTotal,
                      a.newFemale,
                      a.repeatTotal,
                      a.repeatFemale,
                      a.newTotal + a.repeatTotal,
                    ].map((n, i) => (
                      <td key={i} className="p-3">
                        {n}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm font-bold text-slate-700">
            ជនជាតិដើមភាគតិចដែលបានដឹង៖ {report.indigenous.knownTotal} នាក់ (ស្រី{" "}
            {report.indigenous.knownFemale})។ មិនទាន់មានទិន្នន័យ{" "}
            {report.indigenous.unknown} នាក់។ ក្រុមអាយុក្នុង Excel
            ទុកទទេរង់ចាំសាលាបញ្ជាក់។
          </p>
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50">
                <tr>
                  <th className="p-3">ការលំបាក</th>
                  <th className="p-3">សរុប</th>
                  <th className="p-3">ស្រី</th>
                  <th className="p-3">ប្រភព</th>
                </tr>
              </thead>
              <tbody>
                {report.statistics.map((s) => (
                  <tr key={s.key} className="border-t border-slate-100">
                    <th className="p-3 font-semibold">{s.label}</th>
                    <td className="p-3">{s.total ?? "មិនទាន់មានទិន្នន័យ"}</td>
                    <td className="p-3">{s.female ?? "—"}</td>
                    <td className="p-3">
                      {s.source === "profile" ? (
                        "ប្រវត្តិរូប"
                      ) : s.source === "confirmed" ? (
                        <span className="inline-flex items-center gap-1 text-green-700">
                          <CheckCircle2 className="w-4 h-4" />
                          គ្រូបានបញ្ជាក់
                        </span>
                      ) : (
                        "រង់ចាំបញ្ជាក់"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

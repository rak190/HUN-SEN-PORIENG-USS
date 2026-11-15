"use client";
import React, { useState, useEffect, useRef } from "react";
import {
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Copy,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import { ACADEMIC_PERIODS } from "@/lib/academic-periods";
import { EXAM_TABS_CONFIG } from "@/lib/monthly-exam-config";
import {
  generateLiveExamGoogleSheetAction,
  getExamExportYearsAction,
  getExamExportReadinessAction,
} from "@/app/(dashboard)/admin/master-scores/actions";
interface MonthlyExamSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPeriod: string;
  academicYearId?: string;
}
interface ExportYear {
  id: string;
  name: string;
  is_active: boolean;
  status: string;
}
export function MonthlyExamSheetModal({
  isOpen,
  onClose,
  selectedPeriod,
  academicYearId: initialYear,
}: MonthlyExamSheetModalProps) {
  return isOpen ? (
    <MonthlyExamSheetContent
      isOpen={isOpen}
      onClose={onClose}
      selectedPeriod={selectedPeriod}
      academicYearId={initialYear}
    />
  ) : null;
}
function MonthlyExamSheetContent({
  isOpen,
  onClose,
  selectedPeriod,
  academicYearId: initialYear,
}: MonthlyExamSheetModalProps) {
  const [loading, setLoading] = useState(false),
    [creatingLive, setCreatingLive] = useState(false);
  const [period, setPeriod] = useState(selectedPeriod || "mar");
  const [years, setYears] = useState<ExportYear[]>([]),
    [academicYearId, setAcademicYearId] = useState("");
  const [isSuccess, setIsSuccess] = useState(false),
    [googleUrl, setGoogleUrl] = useState(""),
    [errorMessage, setErrorMessage] = useState(""),
    [copySuccess, setCopySuccess] = useState(false);
  const [roster, setRoster] = useState<{
    yearId: string;
    readiness?: Record<string, { total: number; seated: number }>;
  }>();
  const readiness =
    roster?.yearId === academicYearId ? roster.readiness || {} : {};
  const loadingReadiness =
    !!academicYearId && roster?.yearId !== academicYearId;
  const busy = useRef(false);
  const academicYear = years.find((y) => y.id === academicYearId)?.name || "";
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void getExamExportYearsAction()
      .then((result) => {
        if (cancelled) return;
        if (!result.success) {
          setErrorMessage(result.error);
          return;
        }
        setYears(result.years);
        setAcademicYearId(
          result.years.find((y) => y.id === initialYear)?.id ||
            result.years.find((y) => y.is_active)?.id ||
            "",
        );
      })
      .catch(() => {
        if (!cancelled)
          setErrorMessage("មិនអាចផ្ទុកឆ្នាំសិក្សាបានទេ។ សូមបិទ និងបើកម្ដងទៀត។");
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialYear, selectedPeriod]);
  useEffect(() => {
    if (!isOpen || !academicYearId) return;
    let cancelled = false;
    void getExamExportReadinessAction(academicYearId)
      .then((result) => {
        if (cancelled) return;
        if (result.success)
          setRoster({ yearId: academicYearId, readiness: result.readiness });
        else {
          setRoster({ yearId: academicYearId });
          setErrorMessage(result.error);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoster({ yearId: academicYearId });
          setErrorMessage("មិនអាចផ្ទុកបញ្ជីសិស្សបានទេ។");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [academicYearId, isOpen]);
  const currentPeriodObj = ACADEMIC_PERIODS.find((p) => p.id === period);
  const ready =
    !!academicYearId &&
    !!currentPeriodObj &&
    !loadingReadiness &&
    Object.keys(readiness).length === 8;
  const handleCreateLiveSheet = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setCreatingLive(true);
    setErrorMessage("");
    setIsSuccess(false);
    setGoogleUrl("");
    try {
      const result = await generateLiveExamGoogleSheetAction(
        period,
        academicYearId,
      );
      if (!result.success) throw new Error(result.error);
      setGoogleUrl(result.url);
      setIsSuccess(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "មិនអាចបង្កើត Google Sheets បានទេ។",
      );
    } finally {
      busy.current = false;
      setCreatingLive(false);
    }
  };
  const handleGenerateAndDownload = async () => {
    if (busy.current || !ready) return;
    busy.current = true;
    setLoading(true);
    setErrorMessage("");
    setIsSuccess(false);
    setGoogleUrl("");
    try {
      const response = await fetch(
        "/api/admin/master-scores/exam-workbook?" +
          new URLSearchParams({ period, academicYearId }),
        { cache: "no-store" },
      );
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error || "មិនអាចទាញយកឯកសារបានទេ។");
      }
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement("a");
      link.href = url;
      link.download =
        "តារាងពិន្ទុប្រឡង_" + period + "_" + academicYear + ".xlsx";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setIsSuccess(true);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : "មិនអាចទាញយកឯកសារបានទេ។",
      );
    } finally {
      busy.current = false;
      setLoading(false);
    }
  };
  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    } catch {
      setErrorMessage(
        "មិនអាចចម្លងតំណបានទេ។ សូមបើកឯកសារហើយចម្លងពីរបារអាសយដ្ឋាន។",
      );
    }
  };
  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        if (!busy.current) onClose();
      }}
      size="3xl"
      icon={
        <div className="w-10 h-10 bg-emerald-500/10 text-emerald-600 rounded-2xl flex items-center justify-center shadow-xs">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
      }
      title="បង្កើត Google Sheet ប្រឡងប្រចាំខែ (៨ Tabs ស្តង់ដារ MoEYS)"
    >
      <div className="p-6 sm:p-8 space-y-6">
        {!isSuccess && (
          <p className="text-xs text-slate-500 font-medium leading-relaxed">
            ប្រព័ន្ធនឹងបង្កើតឯកសារ Excel ដែលមាន **៨ Tabs តាមកម្រិតថ្នាក់**
            ដោយស្រង់ឈ្មោះសិស្ស លេខតុ និងក្បាលតារាងមុខវិជ្ជា MoEYS ជាស្រេច។
            អ្នកអាចបង្កើតវាដោយផ្ទាល់ចូល Google Drive របស់អ្នកដោយចុច &quot;បង្កើត
            Google Sheet&quot;។
          </p>
        )}

        {errorMessage && (
          <div className="p-4 bg-rose-50 text-rose-700 rounded-xl border border-rose-100 text-sm font-bold flex items-start gap-3 whitespace-pre-wrap">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <p>{errorMessage}</p>
          </div>
        )}

        {isSuccess && googleUrl && (
          <div className="p-6 bg-emerald-50 rounded-2xl border border-emerald-200 shadow-sm animate-in fade-in duration-300">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-black text-emerald-800">
                Google Sheet ប្រឡងត្រូវបានបង្កើត និងរក្សាទុកក្នុង Google Drive
                រួចរាល់!
              </h3>
              <p className="text-sm font-medium text-emerald-600">
                ឯកសារនេះមានសិទ្ធិចូលប្រើតាម Google Drive របស់សាលា
                និងមិនបើកជាសាធារណៈទេ។
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                <a
                  href={googleUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md transition-all text-sm flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  បើកមើល Google Sheet
                </a>
                <button
                  onClick={() => copyToClipboard(googleUrl)}
                  className="px-6 py-2.5 bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-700 font-black rounded-xl shadow-sm transition-all text-sm flex items-center gap-2 cursor-pointer"
                >
                  {copySuccess ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  {copySuccess
                    ? "បានចម្លង (Copied)"
                    : "ចម្លង Link ផ្ញើទៅ Telegram"}
                </button>
              </div>
            </div>
          </div>
        )}

        {isSuccess && !googleUrl && (
          <div className="p-4 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100 text-sm font-bold flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <div>
              <p>បានទាញយកឯកសារ Excel (.xlsx) ដោយជោគជ័យ!</p>
              <p className="text-xs mt-1 text-emerald-600 font-medium">
                សូមកុំភ្លេចយកវាទៅ upload ចូល Google Drive
                មុនផ្ញើទៅកាន់គ្រូបង្រៀន។
              </p>
            </div>
          </div>
        )}

        {creatingLive && (
          <div className="p-6 bg-blue-50 rounded-2xl border border-blue-100 flex flex-col items-center justify-center space-y-3 animate-in fade-in zoom-in duration-300">
            <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
            <p className="text-sm font-bold text-blue-800 text-center leading-relaxed">
              កំពុងបង្កើត Google Sheet ៨ Tabs ក្នុង Google Drive របស់ Admin...
              <br />
              <span className="text-xs font-medium text-blue-600 text-opacity-80">
                សូមរង់ចាំការបង្កើត និងផ្ទៀងផ្ទាត់គំរូឯកសារ
              </span>
            </p>
          </div>
        )}

        {/* Form Controls */}
        {!isSuccess && !creatingLive && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">
                  ខែប្រឡង / រយៈពេល
                </label>
                <select
                  aria-label="ខែប្រឡង"
                  disabled={loading || creatingLive}
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-[#155EEF]"
                >
                  {ACADEMIC_PERIODS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-700">
                  ឆ្នាំសិក្សា
                </label>
                <select
                  aria-label="ឆ្នាំសិក្សាឯកសារប្រឡង"
                  value={academicYearId}
                  onChange={(e) => {
                    setAcademicYearId(e.target.value);
                    setErrorMessage("");
                  }}
                  disabled={loading || creatingLive}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-3 text-sm font-bold text-slate-700 focus:outline-none focus:border-[#155EEF]"
                >
                  <option value="">ជ្រើសរើសឆ្នាំសិក្សា</option>
                  {years.map((year) => (
                    <option key={year.id} value={year.id}>
                      {year.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* 8-Tab Preview Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  រចនាសម្ព័ន្ធ ៨ Tabs ក្នុងឯកសារតែមួយ (Multi-Tab Template
                  Layout):
                </label>
                {loadingReadiness && (
                  <Loader2 className="w-3 h-3 animate-spin text-slate-400" />
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {EXAM_TABS_CONFIG.map((t, i) => {
                  const stat = readiness[t.sheetName] || {
                    total: 0,
                    seated: 0,
                  };
                  const isReady = stat.total > 0 && stat.seated === stat.total;
                  const hasMissing = stat.total > 0 && stat.seated < stat.total;

                  return (
                    <div
                      key={i}
                      className={`p-3 border rounded-xl shadow-2xs ${hasMissing ? "bg-orange-50 border-orange-200" : "bg-slate-50 border-slate-200"}`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            Tab {i + 1}
                          </span>
                          <p
                            className={`font-extrabold text-xs ${hasMissing ? "text-orange-900" : "text-slate-800"}`}
                          >
                            {t.sheetName}
                          </p>
                        </div>
                        {isReady && stat.total > 0 ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : hasMissing ? (
                          <AlertCircle className="w-4 h-4 text-orange-500" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-slate-300"></span>
                        )}
                      </div>
                      <div className="mt-2 text-[10px] font-semibold text-slate-600">
                        {stat.total === 0 ? (
                          "គ្មានសិស្ស"
                        ) : (
                          <span
                            className={
                              isReady ? "text-emerald-700" : "text-orange-700"
                            }
                          >
                            មានតុ {stat.seated}/{stat.total}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="p-6 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-end gap-3">
        {!isSuccess && !creatingLive && (
          <button
            onClick={handleGenerateAndDownload}
            disabled={loading || creatingLive || !ready}
            className="px-5 py-2.5 text-slate-600 font-bold border border-slate-300 hover:bg-slate-200 bg-white rounded-xl transition-colors text-sm disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            ទាញយកជា File .xlsx (Offline Backup)
          </button>
        )}

        {!isSuccess && !creatingLive && (
          <button
            onClick={handleCreateLiveSheet}
            disabled={loading || creatingLive || !ready}
            className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl shadow-md shadow-emerald-500/20 transition-all text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            បង្កើត Google Sheet ដោយផ្ទាល់ (Direct to Google Drive)
          </button>
        )}

        {(isSuccess || creatingLive) && (
          <button
            onClick={onClose}
            disabled={loading || creatingLive}
            className="px-5 py-2.5 text-slate-600 font-bold hover:bg-slate-200 bg-slate-100 rounded-xl transition-colors text-sm cursor-pointer"
          >
            បិទ (Close)
          </button>
        )}
      </div>
    </Modal>
  );
}

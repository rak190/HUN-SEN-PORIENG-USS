export const EXAM_TABS_CONFIG = [
  { sheetName: "G7", grade: "7", track: null, label: "ថ្នាក់ទី៧" },
  { sheetName: "G8", grade: "8", track: null, label: "ថ្នាក់ទី៨" },
  { sheetName: "G9", grade: "9", track: null, label: "ថ្នាក់ទី៩" },
  { sheetName: "G10", grade: "10", track: null, label: "ថ្នាក់ទី១០" },
  {
    sheetName: "G11 SC",
    grade: "11",
    track: "science",
    label: "ថ្នាក់ទី១១ វិទ្យាសាស្ត្រពិត",
  },
  {
    sheetName: "G11SS",
    grade: "11",
    track: "social",
    label: "ថ្នាក់ទី១១ វិទ្យាសាស្ត្រសង្គម",
  },
  {
    sheetName: "G12SC",
    grade: "12",
    track: "science",
    label: "ថ្នាក់ទី១២ វិទ្យាសាស្ត្រពិត",
  },
  {
    sheetName: "G12SS",
    grade: "12",
    track: "social",
    label: "ថ្នាក់ទី១២ វិទ្យាសាស្ត្រសង្គម",
  },
] as const;

// The separate room-printing dialog retains its established display labels.
export const EXAM_ROOM_PRINT_TABS_CONFIG = EXAM_TABS_CONFIG.map(
  (tab, index) => ({
    ...tab,
    sheetName: [
      "ថ្នាក់ទី ៧",
      "ថ្នាក់ទី ៨",
      "ថ្នាក់ទី ៩",
      "ថ្នាក់ទី ១០",
      "11 SC",
      "11 SS",
      "12 SC",
      "12 SS",
    ][index],
  }),
);

export function examPeriodTitle(period: { id: string; label: string }) {
  const label = period.label.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return /^(nov|dec|jan|feb|mar|apr|may|jun|jul)$/.test(period.id)
    ? `ប្រចាំខែ ${label.replace(/^ខែ/, "")}`
    : label.replace(/^ប្រលង/, "");
}

export function normalizeExamDigits(value: string) {
  return value
    .replace(/[០-៩]/g, (char) => String("០១២៣៤៥៦៧៨៩".indexOf(char)))
    .trim();
}
export function examTabForClass(classroom: {
  grade: string | number;
  track?: string | null;
}) {
  const grade = normalizeExamDigits(String(classroom.grade));
  if (!["7", "8", "9", "10", "11", "12"].includes(grade))
    throw new Error("កម្រិតថ្នាក់មិនគាំទ្រដោយគំរូប្រឡងនេះទេ។");
  if (Number(grade) <= 10)
    return EXAM_TABS_CONFIG.find((tab) => tab.grade === grade)!;
  const track = String(classroom.track || "")
    .toLowerCase()
    .trim();
  const social = /social|^art$|សង្គម/.test(track);
  const science = /science|^sci$|ពិត|វិទ្យាសាស្ត្រ/.test(track);
  if (!social && !science)
    throw new Error(
      `សូមកំណត់កម្មវិធីវិទ្យាសាស្ត្រ ឬសង្គមសម្រាប់ថ្នាក់ទី ${grade} មុនបង្កើតឯកសារ។`,
    );
  return EXAM_TABS_CONFIG.find(
    (tab) =>
      tab.grade === grade && tab.track === (social ? "social" : "science"),
  )!;
}

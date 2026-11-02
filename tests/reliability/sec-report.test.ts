import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSecReport, SecInputSchema } from "../../lib/sec/report";
import {
  secContext,
  secStudent,
  secInput,
  secId,
} from "../helpers/sec-fixture";

test("SEC counts a 52-student class, female students, exact birthdays and 21+ without persisted ages", () => {
  const report = buildSecReport(
    secContext(
      Array.from({ length: 52 }, (_, i) =>
        secStudent(100 + i, { status: i < 2 ? "repeater" : "new" }),
      ),
    ),
    secInput(),
    "2026-11-02",
  );
  assert.equal(report.total, 52);
  assert.equal(report.female, 26);
  assert.equal(report.ages[0].repeatTotal, 2);
  assert.equal(report.ages[0].newTotal, 50);
  const c = secContext([
    secStudent(1, { date_of_birth: "2013-01-01" }),
    secStudent(2, { date_of_birth: "2000-01-01" }),
  ]);
  const r = buildSecReport(c, secInput(), "2026-11-02");
  assert.equal(r.ages[1].newTotal, 1);
  assert.equal(r.ages[9].newTotal, 1);
});
test("SEC leap-day convention, missing DOB, invalid dates, unknown gender and below-minimum ages remain unresolved", () => {
  const c = secContext([
    secStudent(1, { date_of_birth: "2012-02-29" }),
    secStudent(2, { date_of_birth: null }),
    secStudent(3, { date_of_birth: "2013-02-30" }),
    secStudent(4, { gender: null }),
    secStudent(5, { date_of_birth: "2020-01-01" }),
  ]);
  const feb = buildSecReport(
    c,
    secInput({ reportingDate: "2026-02-28" }),
    "2026-11-02",
  );
  assert.equal(feb.ages[1].newTotal, 1);
  assert.equal(feb.unresolved.length, 4);
  assert.equal(feb.enrollmentComplete, false);
  const march = buildSecReport(
    c,
    secInput({ reportingDate: "2026-03-01" }),
    "2026-11-02",
  );
  assert.equal(march.ages[2].newTotal, 1);
  for (const date of ["2026-02-30", "2028-01-01", "2025-01-01"])
    assert.throws(() =>
      buildSecReport(c, secInput({ reportingDate: date }), "2026-11-02"),
    );
});
test("SEC enrollment membership, outcomes, transfer confirmations, duplicates and inactive records", () => {
  const c = secContext([
    secStudent(1, { status: "transfer" }),
    secStudent(2, { status: "repeater" }),
    secStudent(3, { is_active: false }),
    secStudent(4),
    secStudent(5),
  ]);
  c.enrollments[1].year_result = "promoted";
  c.enrollments[3].enrollment_status = "transferred_out";
  c.enrollments[4].enrollment_status = null;
  c.enrollments.push({ ...c.enrollments[1], id: secId(999) });
  const r = buildSecReport(c, secInput(), "2026-11-02");
  assert.equal(r.total, 2);
  assert.equal(r.ages[0].repeatTotal, 1);
  assert.equal(r.unresolved[0].needsClassification, true);
  const confirmed = buildSecReport(
    c,
    secInput({ classifications: { [secId(1)]: "new" } }),
    "2026-11-02",
  );
  assert.equal(confirmed.ages[0].newTotal, 1);
  assert.equal(confirmed.classificationCandidates.length, 1);
  assert.throws(() =>
    buildSecReport(
      c,
      secInput({ classifications: { [secId(2)]: "new" } }),
      "2026-11-02",
    ),
  );
  c.enrollments.push({
    ...c.enrollments[1],
    id: secId(998),
    enrollment_status: "dropped_out",
  });
  assert.throws(() => buildSecReport(c, secInput(), "2026-11-02"), /ស្ទួន/);
});
test("SEC indigenous and orphan data use explicit structured values; sensitive unknowns never become zero", () => {
  const r = buildSecReport(
    secContext([
      secStudent(2, { indigenous: "yes", orphan: "yes", disability: "mild" }),
      secStudent(1, { indigenous: null, orphan: null, disability: null }),
    ]),
    secInput(),
    "2026-11-02",
  );
  assert.deepEqual(r.indigenous, { knownTotal: 1, knownFemale: 1, unknown: 1 });
  assert.equal(r.statistics.find((s) => s.key === "orphan")?.total, null);
  assert.equal(r.statistics.find((s) => s.key === "disability")?.knownTotal, 1);
  for (const key of [
    "movement",
    "hiv",
    "relocation",
    "malnutrition",
    "poverty",
  ])
    assert.equal(r.statistics.find((s) => s.key === key)?.total, null);
  assert.ok(r.incomplete);
  assert.ok(r.issues.some((i) => i.includes("12–14")));
});
test("SEC independent confirmed counts accept explicit zero and reject invalid/contradictory pairs", () => {
  const c = secContext();
  const r = buildSecReport(
    c,
    secInput({
      aggregates: {
        hiv: { total: 0, female: 0, confirmed: true },
        violence: { total: 2, female: 1, confirmed: true },
        labor: { total: 2, female: 1, confirmed: true },
      },
    }),
    "2026-11-02",
  );
  assert.equal(r.statistics.find((s) => s.key === "hiv")?.total, 0);
  assert.equal(r.statistics.find((s) => s.key === "labor")?.total, 2);
  for (const aggregate of [
    { total: 3, female: 0, confirmed: true },
    { total: 1, female: 2, confirmed: true },
    { total: 2, female: 0, confirmed: true },
  ])
    assert.throws(() =>
      buildSecReport(
        c,
        secInput({ aggregates: { hiv: aggregate as never } }),
        "2026-11-02",
      ),
    );
  for (const total of [NaN, Infinity, -1, 0.2])
    assert.equal(
      SecInputSchema.safeParse(
        secInput({
          aggregates: { hiv: { total, female: 0, confirmed: true } },
        }),
      ).success,
      false,
    );
  assert.equal(
    SecInputSchema.safeParse({ ...secInput(), schoolId: "forged" }).success,
    false,
  );
});
test("SEC teacher prefill is verified, missing data remains missing and generating never mutates source", () => {
  const c = secContext();
  const before = JSON.stringify(c);
  const r = buildSecReport(
    c,
    secInput({ teacher: { experience: 0 } }),
    "2026-11-02",
  );
  assert.equal(r.teacher.name, c.teacher.full_name);
  assert.equal(r.teacher.qualification, c.teacher.qualification_level);
  assert.equal(r.teacher.age, undefined);
  assert.equal(r.teacher.experience, 0);
  assert.equal(JSON.stringify(c), before);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import { clientFixture } from "../helpers/client-fixture";
import { EXAM_TABS_CONFIG } from "../../lib/monthly-exam-config";

test("existing modal uses the selected real year, ignores stale previews, blocks duplicates and recovers from OAuth failure", async () => {
  const dom = new JSDOM("<html><body></body></html>", {
    url: "http://localhost/admin/master-scores",
  });
  for (const key of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "HTMLAnchorElement",
    "Node",
    "Event",
  ])
    Object.defineProperty(globalThis, key, {
      value: (dom.window as unknown as Record<string, unknown>)[key],
      configurable: true,
      writable: true,
    });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const queued: { year: string; resolve: (value: unknown) => void }[] = [];
  const native: {
    period: string;
    year: string;
    resolve: (value: unknown) => void;
  }[] = [];
  Object.assign(globalThis, { monthlyModalFixture: { queued, native } });
  const component = await clientFixture<{
    MonthlyExamSheetModal: React.ComponentType<{
      isOpen: boolean;
      onClose: () => void;
      selectedPeriod: string;
      academicYearId: string;
    }>;
  }>("components/admin/MonthlyExamSheetModal.tsx", {
    "@/app/(dashboard)/admin/master-scores/actions": `
      export async function getExamExportYearsAction(){return {success:true,years:[{id:'year1',name:'2025-2026',is_active:false,status:'closed'},{id:'year2',name:'2026-2027',is_active:true,status:'active'}]}}
      export function getExamExportReadinessAction(year){return new Promise(resolve=>globalThis.monthlyModalFixture.queued.push({year,resolve}))}
      export function generateLiveExamGoogleSheetAction(period,year){return new Promise(resolve=>globalThis.monthlyModalFixture.native.push({period,year,resolve}))}
    `,
  });
  const { render, fireEvent, waitFor, cleanup, act } = await import(
    "@testing-library/react"
  );
  let closes = 0;
  const props = {
    isOpen: false,
    onClose: () => {
      closes++;
    },
    selectedPeriod: "nov",
    academicYearId: "year2",
  };
  const ready = {
    success: true,
    readiness: Object.fromEntries(
      EXAM_TABS_CONFIG.map((t) => [t.sheetName, { total: 1, seated: 1 }]),
    ),
  };
  try {
    const view = render(
      React.createElement(component.MonthlyExamSheetModal, props),
    );
    assert.equal(queued.length, 0);
    view.rerender(
      React.createElement(component.MonthlyExamSheetModal, {
        ...props,
        isOpen: true,
      }),
    );
    await waitFor(() => assert.equal(queued.length, 1));
    const selector = view.getByLabelText(
      "ឆ្នាំសិក្សាឯកសារប្រឡង",
    ) as HTMLSelectElement;
    assert.equal(selector.value, "year2");
    assert.equal(queued[0].year, "year2");
    const create = () =>
      view.getByRole("button", {
        name: /បង្កើត Google Sheet ដោយផ្ទាល់/,
      }) as HTMLButtonElement;
    assert.equal(create().disabled, true);
    fireEvent.change(selector, { target: { value: "year1" } });
    await waitFor(() => assert.equal(queued.length, 2));
    await act(async () => queued[0].resolve(ready));
    assert.equal(
      create().disabled,
      true,
      "An old year response never enables a new year export",
    );
    await act(async () => queued[1].resolve(ready));
    await waitFor(() => assert.equal(create().disabled, false));
    const button = create();
    fireEvent.click(button);
    fireEvent.click(button);
    assert.equal(native.length, 1);
    assert.equal(native[0].year, "year1");
    assert.equal(native[0].period, "nov");
    fireEvent.keyDown(window, { key: "Escape" });
    assert.equal(closes, 0);
    await act(async () =>
      native[0].resolve({
        success: false,
        error: "សូមកំណត់ OAuth សម្រាប់សាលា។",
      }),
    );
    await waitFor(() =>
      assert.ok(view.getByText("សូមកំណត់ OAuth សម្រាប់សាលា។")),
    );
    assert.equal(create().disabled, false);
    fireEvent.click(create());
    await act(async () =>
      native[1].resolve({
        success: true,
        url: "https://docs.google.com/spreadsheets/d/disposable-synthetic-test/edit",
        spreadsheetId: "disposable-synthetic-test",
        verified: true,
      }),
    );
    await waitFor(() =>
      assert.ok(view.getByRole("link", { name: "បើកមើល Google Sheet" })),
    );
    view.rerender(React.createElement(component.MonthlyExamSheetModal, props));
    view.rerender(
      React.createElement(component.MonthlyExamSheetModal, {
        ...props,
        isOpen: true,
      }),
    );
    await waitFor(() => assert.equal(queued.length, 3));
    assert.ok(
      !view.queryByRole("link", { name: "បើកមើល Google Sheet" }),
      "Reopening cannot reuse an old success URL",
    );
  } finally {
    cleanup();
    dom.window.close();
    Reflect.deleteProperty(globalThis, "monthlyModalFixture");
  }
});

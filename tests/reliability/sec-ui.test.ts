import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import { clientFixture } from "../helpers/client-fixture";
import { buildSecReport } from "../../lib/sec/report";
import { secContext, secInput, secId } from "../helpers/sec-fixture";

test("SEC actual client invalidates previews, blocks duplicate requests, requires draft consent and recovers from failures", async () => {
  const dom = new JSDOM("<html><body></body></html>", {
    url: "http://localhost/homeroom/sec",
  });
  for (const key of [
    "window",
    "document",
    "navigator",
    "HTMLElement",
    "HTMLAnchorElement",
    "Node",
    "Event",
    "location",
  ])
    Object.defineProperty(globalThis, key, {
      value: (dom.window as unknown as Record<string, unknown>)[key],
      configurable: true,
      writable: true,
    });
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const pending: {
    url: string;
    body: Record<string, unknown>;
    resolve: (value: Response) => void;
  }[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((url: string, init: RequestInit) =>
    new Promise<Response>((resolve) =>
      pending.push({ url, body: JSON.parse(String(init.body)), resolve }),
    )) as typeof fetch;
  const { default: Component } = await clientFixture<{
    default: React.ComponentType<{
      classes: { id: string; name: string }[];
      year: { id: string; name: string };
      teacher: Record<string, string>;
    }>;
  }>("app/(dashboard)/homeroom/sec/SecClient.tsx", {});
  const { render, fireEvent, waitFor, act, cleanup } = await import(
    "@testing-library/react"
  );
  try {
    const c = secContext(),
      report = buildSecReport(c, secInput(), "2026-11-02");
    const ui = render(
      React.createElement(Component, {
        classes: [{ id: secId(10), name: "8ខ" }],
        year: c.year,
        teacher: { name: "គ្រូ សាកល្បង" },
      }),
    );
    const preview = ui.getByRole("button", { name: "មើលជាមុន" }),
      download = ui.getByRole("button", { name: "ទាញយកតារាង SEC" });
    assert.equal((download as HTMLButtonElement).disabled, true);
    fireEvent.click(preview);
    fireEvent.click(preview);
    assert.equal(pending.length, 1);
    await act(async () =>
      pending[0].resolve(
        Response.json({ report, fingerprint: "a".repeat(64) }),
      ),
    );
    await waitFor(() => assert.ok(ui.getByText("សេចក្តីសង្ខេបមុនទាញយក")));
    assert.equal((download as HTMLButtonElement).disabled, true);
    fireEvent.click(
      ui.getByRole("checkbox", { name: /ឯកសារនេះជាសេចក្តីព្រាង/ }),
    );
    assert.equal((download as HTMLButtonElement).disabled, false);
    fireEvent.click(download);
    assert.equal(pending[1].body.fingerprint, "a".repeat(64));
    assert.equal(pending[1].body.acknowledgeDraft, true);
    await act(async () =>
      pending[1].resolve(
        Response.json({ error: "ទិន្នន័យបានផ្លាស់ប្ដូរ" }, { status: 409 }),
      ),
    );
    await waitFor(() =>
      assert.match(ui.getByRole("alert").textContent || "", /ផ្លាស់ប្ដូរ/),
    );
    assert.equal((download as HTMLButtonElement).disabled, true);
    fireEvent.click(preview);
    await act(async () =>
      pending[2].resolve(
        Response.json({ report, fingerprint: "b".repeat(64) }),
      ),
    );
    fireEvent.change(ui.getByLabelText("ឈ្មោះគ្រូជាអក្សរខ្មែរ"), {
      target: { value: "គ្រូ កែតម្រូវ" },
    });
    assert.equal(dom.window.__HAS_UNSAVED_CHANGES__, true);
    assert.equal((download as HTMLButtonElement).disabled, true);
    assert.equal(ui.queryByText("សេចក្តីសង្ខេបមុនទាញយក"), null);
    fireEvent.click(preview);
    await act(async () =>
      pending[3].resolve(
        Response.json({ error: "មិនអាចផ្ទុកបញ្ជីសិស្ស" }, { status: 503 }),
      ),
    );
    await waitFor(() =>
      assert.equal((preview as HTMLButtonElement).disabled, false),
    );
    assert.equal(
      (ui.getByLabelText("ឈ្មោះគ្រូជាអក្សរខ្មែរ") as HTMLInputElement).value,
      "គ្រូ កែតម្រូវ",
    );
  } finally {
    cleanup();
    globalThis.fetch = originalFetch;
    dom.window.close();
  }
});

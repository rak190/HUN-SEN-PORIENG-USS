import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { clientFixture } from "../helpers/client-fixture";

test("SEC page explains missing active year, unassigned teachers and recoverable load errors", async () => {
  const state = { year: null as { id: string } | null, error: false };
  Object.assign(globalThis, { secPageFixture: state });
  const { default: page } = await clientFixture<{
    default: () => Promise<ReactNode>;
  }>("app/(dashboard)/homeroom/sec/page.tsx", {
    "@/lib/sec/server": `export class SecError extends Error{};export async function loadSecSetup(){const s=globalThis.secPageFixture;if(s.error)throw new Error('synthetic failure');return {year:s.year,classes:[]}}`,
    "next/navigation": `export function redirect(){throw new Error('Unexpected fixture redirect')}`,
    "./SecClient": `export default function SecClient(){throw new Error('No SEC editor without assignment')}`,
  });
  assert.ok(
    renderToStaticMarkup(await page()).includes("មិនមានឆ្នាំសិក្សាសកម្មទេ"),
  );
  state.year = { id: "synthetic" };
  assert.ok(
    renderToStaticMarkup(await page()).includes("មិនទាន់មានថ្នាក់ទទួលបន្ទុក"),
  );
  state.error = true;
  assert.ok(
    renderToStaticMarkup(await page()).includes("មិនអាចផ្ទុកតារាង SEC"),
  );
  delete (globalThis as Record<string, unknown>).secPageFixture;
});

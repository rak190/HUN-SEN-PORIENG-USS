import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { clientFixture } from "../helpers/client-fixture";

test("SEC sidebar link uses existing management group and is visible only for teachers", async () => {
  const state = { role: "teacher" };
  Object.assign(globalThis, {
    secSidebarFixture: state,
    secSidebarReact: React,
  });
  const { default: Sidebar } = await clientFixture<{
    default: React.ComponentType;
  }>("components/layout/Sidebar.tsx", {
    "@/lib/auth-context": `export function useAuth(){return {profile:{role:globalThis.secSidebarFixture.role,full_name:'Synthetic'},logout:async()=>{}}}`,
    "next/navigation": `export const usePathname=()=>'/homeroom/sec';export const useSearchParams=()=>new URLSearchParams();export const useRouter=()=>({push(){}});`,
    "next/link": `export default function Link({children,...props}){return globalThis.secSidebarReact.createElement('a',props,children)}`,
    "next/image": `export default function Image(){return null}`,
    "@/components/ui/Modal": `export default function Modal(){return null}`,
  });
  const teacher = renderToStaticMarkup(React.createElement(Sidebar));
  assert.match(teacher, /href="\/homeroom\/sec"/);
  assert.ok(teacher.includes("តារាង SEC"));
  assert.ok(
    teacher.indexOf('href="/reports"') <
      teacher.indexOf('href="/homeroom/sec"'),
  );
  for (const role of ["monitor", "parent", "principal", "admin"]) {
    state.role = role;
    assert.ok(
      !renderToStaticMarkup(React.createElement(Sidebar)).includes(
        'href="/homeroom/sec"',
      ),
    );
  }
  delete (globalThis as Record<string, unknown>).secSidebarFixture;
  delete (globalThis as Record<string, unknown>).secSidebarReact;
});

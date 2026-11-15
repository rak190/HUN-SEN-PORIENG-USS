/** Actual modal/download route; simulated authenticated roster and Google failures. Synthetic data only. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { clientFixture } from "../helpers/client-fixture";
import { EXAM_TABS_CONFIG } from "../../lib/monthly-exam-config";
const years = [
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "2026-2027",
    is_active: true,
    status: "active",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "2025-2026",
    is_active: false,
    status: "closed",
  },
];
async function main() {
  const staticRoot = path.resolve(".next/static"),
    cssRoot = path.join(staticRoot, "css");
  if (!fs.existsSync(cssRoot))
    throw Error("Run production build before browser QA.");
  const css = fs
    .readdirSync(cssRoot)
    .filter((f) => f.endsWith(".css"))
    .map((f) => fs.readFileSync(path.join(cssRoot, f), "utf8"))
    .join("\n");
  const classes = EXAM_TABS_CONFIG.map((t, i) => ({
    id: String(i),
    name: t.grade + "QA",
    grade: t.grade,
    track: t.track,
  }));
  Object.assign(globalThis, {
    monthlyBrowserRoster: async (yearId: string) => {
      const year = years.find((y) => y.id === yearId);
      if (!year) throw Error("Invalid fixture year");
      return {
        classes,
        students: [
          {
            id: "synthetic",
            class_id: "0",
            full_name: "សាកល្បង QA",
            student_id_number: year.name === "2026-2027" ? "000001" : "000002",
            desk_number: "01",
            room_number: "1",
            gender: "F",
          },
        ],
        academicYearName: year.name,
      };
    },
  });
  const route = await clientFixture<
    typeof import("../../app/api/admin/master-scores/exam-workbook/route")
  >("app/api/admin/master-scores/exam-workbook/route.ts", {
    "@/lib/monthly-exam-export-server":
      "export const loadMonthlyExamExport=globalThis.monthlyBrowserRoster;",
  });
  const actionPath = "@/app/(dashboard)/admin/master-scores/actions";
  const actionStub = `export async function getExamExportYearsAction(){return (await fetch('/fixture/years')).json()} export async function getExamExportReadinessAction(year){return (await fetch('/fixture/readiness?year='+year)).json()} export async function generateLiveExamGoogleSheetAction(period,year){return (await fetch('/fixture/google?year='+year+'&period='+period)).json()}`;
  const entry = `import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {MonthlyExamSheetModal} from './components/admin/MonthlyExamSheetModal';function Fixture(){const[open,setOpen]=useState(true);return <><button onClick={()=>setOpen(true)}>Open exam export</button><MonthlyExamSheetModal isOpen={open} onClose={()=>setOpen(false)} selectedPeriod="nov" academicYearId="${years[1].id}"/></>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
  const bundle = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [
      {
        name: "fixture-actions",
        setup(builder) {
          builder.onResolve({ filter: /.*/ }, (args) =>
            args.path === actionPath
              ? { path: args.path, namespace: "fixture" }
              : undefined,
          );
          builder.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({
            contents: actionStub,
            loader: "js",
          }));
        },
      },
    ],
  });
  http
    .createServer(async (request, response) => {
      try {
        const url = new URL(request.url || "/", "http://127.0.0.1:4189");
        if (url.pathname === "/fixture.js") {
          response.setHeader("Content-Type", "text/javascript");
          response.end(bundle.outputFiles[0].contents);
          return;
        }
        if (url.pathname === "/fixture.css") {
          response.setHeader("Content-Type", "text/css");
          response.end(css);
          return;
        }
        if (url.pathname.startsWith("/_next/static/")) {
          const target = path.resolve(
            staticRoot,
            "." +
              decodeURIComponent(url.pathname.slice("/_next/static".length)),
          );
          if (
            !target.startsWith(staticRoot + path.sep) ||
            !fs.existsSync(target)
          ) {
            response.writeHead(404).end();
            return;
          }
          response.setHeader(
            "Content-Type",
            target.endsWith(".woff2")
              ? "font/woff2"
              : "application/octet-stream",
          );
          fs.createReadStream(target).pipe(response);
          return;
        }
        if (url.pathname === "/api/admin/master-scores/exam-workbook") {
          const result = await route.GET(new Request(url));
          response.writeHead(result.status, Object.fromEntries(result.headers));
          response.end(Buffer.from(await result.arrayBuffer()));
          return;
        }
        if (url.pathname.startsWith("/fixture/")) {
          response.setHeader("Content-Type", "application/json");
          if (url.pathname === "/fixture/years")
            response.end(JSON.stringify({ success: true, years }));
          else if (url.pathname === "/fixture/readiness")
            response.end(
              JSON.stringify({
                success: true,
                readiness: Object.fromEntries(
                  EXAM_TABS_CONFIG.map((t, i) => [
                    t.sheetName,
                    { total: i === 0 ? 1 : 0, seated: i === 0 ? 1 : 0 },
                  ]),
                ),
              }),
            );
          else
            response.end(
              JSON.stringify({
                success: false,
                error: "សូមកំណត់ OAuth សម្រាប់ Google Drive របស់សាលា។",
              }),
            );
          return;
        }
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(
          '<!doctype html><html lang="km"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><title>Monthly exam synthetic QA</title><body style="margin:0;background:#f4f7fe"><div id="root"></div><script src="/fixture.js"></script></body></html>',
        );
      } catch {
        response.writeHead(500).end("Local fixture error");
      }
    })
    .listen(4189, "127.0.0.1", () =>
      console.log(
        "Monthly exam synthetic QA: http://127.0.0.1:4189/admin/master-scores",
      ),
    );
}
void main();

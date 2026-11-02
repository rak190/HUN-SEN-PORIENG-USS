/** Actual SEC component and export handler; synthetic data, simulated authenticated loader only. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { clientFixture } from "../helpers/client-fixture";
import { buildSecReport, SecInputSchema } from "../../lib/sec/report";
import { secContext, secStudent } from "../helpers/sec-fixture";

async function main() {
  const context = secContext(
    Array.from({ length: 52 }, (_, i) => secStudent(100 + i)),
  );
  Object.assign(globalThis, {
    secBrowserPrepare: async (raw: unknown) => {
      const input = SecInputSchema.parse(raw);
      if (input.classId !== context.classroom.id)
        throw new Error("Unauthorized synthetic class");
      const report = buildSecReport(context, input);
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            ...input,
            fingerprint: undefined,
            acknowledgeDraft: undefined,
          }),
        )
        .digest("hex");
      return { input, report, fingerprint };
    },
  });
  const handler = await clientFixture<typeof import("../../lib/sec/http")>(
    "lib/sec/http.ts",
    {
      "./server": `export const prepareSecReport=globalThis.secBrowserPrepare;export class SecError extends Error{constructor(message,status=400){super(message);this.status=status}}`,
    },
  );
  const entry = `import React from 'react';import {createRoot} from 'react-dom/client';import SecClient from './app/(dashboard)/homeroom/sec/SecClient';createRoot(document.getElementById('root')).render(<main className="p-4 sm:p-8"><SecClient classes={${JSON.stringify([context.classroom])}} year={${JSON.stringify(context.year)}} teacher={${JSON.stringify({ name: context.teacher.full_name, qualification: context.teacher.qualification_level, specialty: context.teacher.subject_specialty, subjects: context.teacher.subject })}}/></main>);`;
  const bundle = await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "tsx" },
    bundle: true,
    write: false,
    platform: "browser",
    format: "iife",
    define: { "process.env.NODE_ENV": '"development"' },
  });
  const staticRoot = path.resolve(".next/static"),
    cssRoot = path.join(staticRoot, "css");
  if (!fs.existsSync(cssRoot))
    throw new Error("Production build required for SEC styles");
  const css = fs
    .readdirSync(cssRoot)
    .filter((f) => f.endsWith(".css"))
    .map((f) => fs.readFileSync(path.join(cssRoot, f), "utf8"))
    .join("\n");
  http
    .createServer(async (req, res) => {
      try {
        const url = new URL(req.url || "/", "http://127.0.0.1:4190");
        if (url.pathname === "/fixture.js") {
          res.setHeader("Content-Type", "text/javascript");
          res.end(bundle.outputFiles[0].contents);
          return;
        }
        if (url.pathname === "/fixture.css") {
          res.setHeader("Content-Type", "text/css");
          res.end(css);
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
            res.writeHead(404).end();
            return;
          }
          res.setHeader(
            "Content-Type",
            target.endsWith(".woff2")
              ? "font/woff2"
              : "application/octet-stream",
          );
          fs.createReadStream(target).pipe(res);
          return;
        }
        if (url.pathname.startsWith("/api/homeroom/sec/")) {
          const chunks: Buffer[] = [];
          for await (const chunk of req) chunks.push(chunk);
          const response = await handler.secResponse(
            new Request(url, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: Buffer.concat(chunks).toString(),
            }),
            url.pathname.endsWith("/export"),
          );
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(Buffer.from(await response.arrayBuffer()));
          return;
        }
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(
          '<!doctype html><html lang="km"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><title>SEC synthetic QA</title><body style="margin:0;background:#f4f7fe"><div id="root"></div><script src="/fixture.js"></script></body></html>',
        );
      } catch {
        res.writeHead(500).end("Synthetic fixture failure");
      }
    })
    .listen(4190, "127.0.0.1", () =>
      console.log("SEC synthetic QA: http://127.0.0.1:4190/homeroom/sec"),
    );
}
void main();

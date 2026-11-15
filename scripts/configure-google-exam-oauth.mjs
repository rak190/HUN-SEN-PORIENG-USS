/* Administrator-only, local loopback OAuth enrollment. Never run on a public server. */
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import { google } from "googleapis";

async function main() {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID,
    secret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  if (!clientId || !secret || !process.env.GOOGLE_EXPORT_SCHOOL_ID)
    throw Error(
      "Set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and GOOGLE_EXPORT_SCHOOL_ID in a private environment file first.",
    );
  const redirect = "http://127.0.0.1:53682/oauth2callback";
  const client = new google.auth.OAuth2(clientId, secret, redirect);
  const verifier = await client.generateCodeVerifierAsync();
  const state = crypto.randomBytes(32).toString("hex");
  const target = ".env.google-export.local";
  if (fs.existsSync(target))
    throw Error(
      "Private output file already exists. Move it securely before requesting new credentials.",
    );
  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, redirect);
    if (url.pathname !== "/oauth2callback") {
      response.writeHead(404);
      response.end();
      return;
    }
    if (url.searchParams.get("state") !== state) {
      response.writeHead(400);
      response.end("Invalid OAuth state.");
      return;
    }
    try {
      const code = url.searchParams.get("code");
      if (!code || url.searchParams.has("error"))
        throw Error("Authorization was not completed.");
      const { tokens } = await client.getToken({
        code,
        codeVerifier: verifier.codeVerifier,
        redirect_uri: redirect,
      });
      if (!tokens.refresh_token)
        throw Error(
          "No offline refresh token was granted. Revoke this app grant and repeat consent.",
        );
      // No token is printed or sent to the browser. .env*.local is excluded by the repository.
      const config = {
        GOOGLE_OAUTH_CLIENT_ID: clientId,
        GOOGLE_OAUTH_CLIENT_SECRET: secret,
        GOOGLE_OAUTH_REFRESH_TOKEN: tokens.refresh_token,
        GOOGLE_EXPORT_SCHOOL_ID: process.env.GOOGLE_EXPORT_SCHOOL_ID,
      };
      fs.writeFileSync(
        target,
        Object.entries(config)
          .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
          .join("\n") + "\n",
        { flag: "wx", mode: 0o600 },
      );
      response.writeHead(200, {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(
        "Authorization saved locally. Close this tab and follow the deployment documentation.",
      );
      console.log(
        "Authorization complete. Private credentials saved to .env.google-export.local. Do not commit or paste this file.",
      );
    } catch {
      response.writeHead(400);
      response.end(
        "Authorization failed. No credentials were printed. Check the OAuth application and repeat the setup.",
      );
      process.exitCode = 1;
    } finally {
      clearTimeout(timeout);
      server.close();
    }
  });
  const timeout = setTimeout(() => {
    console.error("OAuth setup timed out.");
    server.close();
    process.exitCode = 1;
  }, 300000);
  server.on("error", () => {
    clearTimeout(timeout);
    console.error("Cannot open the local callback listener.");
    process.exitCode = 1;
  });
  server.listen(53682, "127.0.0.1", () => {
    console.log(
      "Open this authorization URL in your school Google account. Consent is required:",
    );
    console.log(
      client.generateAuthUrl({
        scope: ["https://www.googleapis.com/auth/drive.file"],
        access_type: "offline",
        prompt: "consent",
        state,
        code_challenge: verifier.codeChallenge,
        code_challenge_method: "S256",
      }),
    );
  });
}
main().catch(() => {
  console.error(
    "OAuth setup could not start. Check required environment values and the private output file.",
  );
  process.exitCode = 1;
});

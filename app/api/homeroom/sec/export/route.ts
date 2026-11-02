import { secResponse } from "@/lib/sec/http";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return secResponse(request, true);
}

import { NextResponse } from "next/server";
import { getGeminiKey } from "@/lib/gemini-key";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "laporberes",
    geminiConfigured: Boolean(getGeminiKey()),
  });
}

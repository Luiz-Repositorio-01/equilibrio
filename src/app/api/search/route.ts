import { NextRequest, NextResponse } from "next/server";
import { searchArticles } from "@/lib/articles";

const MAX_QUERY = 100;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 40;
const hits = new Map<string, { count: number; reset: number }>();

/** Limite por IP em memória (por instância): freia rajadas de bot sem depender de serviço externo. */
function limited(ip: string) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const entry = hits.get(ip);
  if (!entry || entry.reset < now) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export async function GET(req: NextRequest) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "anon";
  if (limited(ip)) {
    return NextResponse.json({ results: [] }, { status: 429 });
  }
  const q = (req.nextUrl.searchParams.get("q") || "").slice(0, MAX_QUERY);
  const results = (await searchArticles(q)).slice(0, 12).map((a) => ({
    slug: a.slug,
    title: a.title,
    category: a.category,
    excerpt: a.excerpt,
  }));
  return NextResponse.json({ results });
}

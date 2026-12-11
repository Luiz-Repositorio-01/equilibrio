import { NextRequest, NextResponse } from "next/server";
import { getKnownSlugs, getMetrics, trackMetricEvent } from "@/lib/cms";
import { isAuthenticated } from "@/lib/auth";

const BOT_UA = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|monitor|curl|wget|python|node-fetch|axios|java|go-http|facebookexternalhit|whatsapp|telegram/i;

const MAX_BATCH = 20;

async function recordOne(req: NextRequest, raw: unknown) {
  const body = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const name = String(body.name || "event").slice(0, 60);

  // Só tráfego humano real conta: ignora robôs e as visitas do próprio admin.
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT_UA.test(ua)) return "bot";
  if (req.cookies.get("ei_admin_session")?.value) return "admin";

  // O artigo vem do endereço da página (/artigos/<slug>), nunca de dados soltos do navegador.
  let slug: string | undefined;
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : "";
  const m = path.match(/^\/artigos\/([a-z0-9-]{1,120})\/?$/);
  if (m) {
    if ((await getKnownSlugs()).has(m[1])) slug = m[1];
  }
  await trackMetricEvent(name, { path, slug });
  return "ok";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    // Aceita um evento ({name, path, slug}) ou um lote ({events: [...]}), enviado pelo cliente agrupado.
    const items: unknown[] = Array.isArray(body?.events)
      ? body.events.slice(0, MAX_BATCH)
      : [body];

    const results: string[] = [];
    for (const item of items) results.push(await recordOne(req, item));
    return NextResponse.json({ ok: true, results });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}

export async function GET() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }
  return NextResponse.json(await getMetrics());
}

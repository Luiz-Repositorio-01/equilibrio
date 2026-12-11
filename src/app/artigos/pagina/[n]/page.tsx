import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { buildPageMetadata } from "@/lib/seo";
import {
  ArticlesListing,
  getListingPageCount,
  LISTING_DESCRIPTION,
} from "@/components/ui/ArticlesListing";

/**
 * Páginas 2+ da listagem. Endereço público: /artigos?page=N (rewrite em next.config.ts),
 * então o canonical continua /artigos?page=N, como antes.
 */
export const revalidate = 300;

export async function generateStaticParams() {
  const total = await getListingPageCount();
  return Array.from({ length: Math.max(0, total - 1) }, (_, i) => ({ n: String(i + 2) }));
}

function parsePage(n: string): number | null {
  return /^\d{1,4}$/.test(n) ? Number(n) : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ n: string }>;
}): Promise<Metadata> {
  const page = parsePage((await params).n);
  if (!page || page < 2) return { robots: { index: false, follow: false } };
  return buildPageMetadata({
    title: `Artigos — página ${page}`,
    description: LISTING_DESCRIPTION,
    path: `/artigos?page=${page}`,
  });
}

export default async function ArtigosPaginaPage({ params }: { params: Promise<{ n: string }> }) {
  const page = parsePage((await params).n);
  // ?page=1 (ou 0) é a mesma página de /artigos: consolida, como antes.
  if (page !== null && page <= 1) permanentRedirect("/artigos");
  // Página inexistente não gera mais render: antes mostrava a última página.
  if (!page || page > (await getListingPageCount())) notFound();
  return <ArticlesListing page={page} />;
}

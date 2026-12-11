import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { ArticlesListing, LISTING_DESCRIPTION } from "@/components/ui/ArticlesListing";

// Página 1 da listagem, estática (ISR). /artigos?page=N é reescrito no next.config.ts
// para /artigos/pagina/N: ler searchParams aqui tornava a página dinâmica (uma função
// por acesso, apesar do revalidate).
export const metadata: Metadata = buildPageMetadata({
  title: "Artigos",
  description: LISTING_DESCRIPTION,
  path: "/artigos",
});

export const revalidate = 300;

export default function ArtigosPage() {
  return <ArticlesListing page={1} />;
}

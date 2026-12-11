import Link from "next/link";
import { getArticleSummaries, getAllCategories } from "@/lib/articles";
import { ArticleCard } from "@/components/ui/ArticleCard";
import { CategoryPills } from "@/components/ui/CategoryPills";

export const ARTICLES_PER_PAGE = 9;

export const LISTING_DESCRIPTION =
  "Todos os artigos do portal SAÚDE INTEGRAL sobre corpo, mente, espiritualidade e bem-estar.";

/** Total de páginas da listagem /artigos (mínimo 1). */
export async function getListingPageCount(): Promise<number> {
  return Math.max(1, Math.ceil((await getArticleSummaries()).length / ARTICLES_PER_PAGE));
}

/** Uma página da listagem. O endereço público continua /artigos e /artigos?page=N. */
export async function ArticlesListing({ page }: { page: number }) {
  const all = await getArticleSummaries();
  const categories = await getAllCategories();
  const totalPages = Math.max(1, Math.ceil(all.length / ARTICLES_PER_PAGE));
  const current = Math.min(Math.max(1, page), totalPages);
  const items = all.slice((current - 1) * ARTICLES_PER_PAGE, current * ARTICLES_PER_PAGE);

  return (
    <section className="section">
      <div className="container">
        <div className="section__head">
          <div>
            <div className="section__eyebrow">Biblioteca</div>
            <h1 className="section__title">Todos os artigos</h1>
            <p className="section__desc">
              {all.length} conteúdos publicados sobre saúde integral.
            </p>
          </div>
        </div>
        <CategoryPills categories={categories} />
        <div className="grid-articles" style={{ marginTop: "1.5rem" }}>
          {items.map((a) => (
            <ArticleCard key={a.slug} article={a} />
          ))}
        </div>
        <div style={{ display: "flex", gap: "0.6rem", marginTop: "2rem", flexWrap: "wrap" }}>
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={p === 1 ? "/artigos" : `/artigos?page=${p}`}
              className={`btn ${p === current ? "btn--primary" : "btn--outline"}`}
              aria-current={p === current ? "page" : undefined}
            >
              {p}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { analyticsConfig } from "@/lib/site";

declare global {
  interface Window {
    dataLayer: Record<string, unknown>[];
    gtag?: (...args: unknown[]) => void;
  }
}

// Eventos de métrica são agrupados: um POST para vários eventos, em vez de um por visita/clique.
type MetricItem = { name: string; path: string; slug?: string };
let metricQueue: MetricItem[] = [];
let metricTimer: ReturnType<typeof setTimeout> | null = null;

function flushMetrics(useBeacon = false) {
  if (metricTimer) {
    clearTimeout(metricTimer);
    metricTimer = null;
  }
  if (metricQueue.length === 0) return;
  const body = JSON.stringify({ events: metricQueue });
  metricQueue = [];
  if (useBeacon && typeof navigator !== "undefined" && navigator.sendBeacon) {
    navigator.sendBeacon("/api/metrics", new Blob([body], { type: "application/json" }));
    return;
  }
  fetch("/api/metrics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

function queueMetric(item: MetricItem) {
  metricQueue.push(item);
  if (metricQueue.length >= 10) {
    flushMetrics();
    return;
  }
  if (!metricTimer) metricTimer = setTimeout(() => flushMetrics(), 5000);
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => flushMetrics(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flushMetrics(true);
  });
}

export function trackEvent(
  name: string,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer || [];
  const payload = {
    event: name,
    ...params,
    page_path: window.location.pathname,
    page_location: window.location.href,
    timestamp: Date.now(),
  };
  window.dataLayer.push(payload);
  if (typeof window.gtag === "function") {
    window.gtag("event", name, params);
  }

  // Visualização: conta cada página só uma vez por sessão (recarregar não infla o número).
  if (name === "page_view") {
    try {
      const key = "pv:" + window.location.pathname;
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      /* sem sessionStorage: conta mesmo assim */
    }
  }

  // Mirror key events to CMS metrics (best-effort)
  if (
    ["page_view", "newsletter_signup", "article_open", "share", "cta_click"].includes(
      name
    )
  ) {
    queueMetric({
      name,
      path: window.location.pathname,
      slug: typeof params.slug === "string" ? params.slug : undefined,
    });
  }
}

/**
 * Dispara page_view a cada navegação. Fica isolado (com Suspense próprio no provider)
 * porque useSearchParams exige um Suspense acima dele: se o Suspense envolvesse a
 * página inteira, o status HTTP 200 sairia antes de notFound()/redirect(), e página
 * inexistente responderia 200 em vez de 404 ("soft 404").
 */
function PageViewTracker({ onPageView }: { onPageView: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    onPageView();
    trackEvent("page_view", {
      page_title: document.title,
      page_search: searchParams?.toString() || "",
    });
    // onPageView só zera refs do provider: não precisa disparar de novo se mudar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams]);
  return null;
}

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const readingStart = useRef<number>(Date.now());
  const maxScroll = useRef(0);
  const fired = useRef<Set<number>>(new Set());

  useEffect(() => {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      "gtm.start": Date.now(),
      event: "gtm.js",
    });

    if (analyticsConfig.gtmId) {
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtm.js?id=${analyticsConfig.gtmId}`;
      document.head.appendChild(s);
    }

    if (analyticsConfig.ga4Id) {
      const s = document.createElement("script");
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${analyticsConfig.ga4Id}`;
      document.head.appendChild(s);
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer.push(args as unknown as Record<string, unknown>);
      };
      window.gtag("js", new Date());
      window.gtag("config", analyticsConfig.ga4Id, { send_page_view: false });
    }

  }, []);

  const resetReading = () => {
    readingStart.current = Date.now();
    maxScroll.current = 0;
    fired.current = new Set();
  };

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const scrollTop = window.scrollY;
      const height = doc.scrollHeight - window.innerHeight;
      if (height <= 0) return;
      const pct = Math.round((scrollTop / height) * 100);
      maxScroll.current = Math.max(maxScroll.current, pct);
      for (const mark of [25, 50, 75, 100]) {
        if (pct >= mark && !fired.current.has(mark)) {
          fired.current.add(mark);
          trackEvent("scroll", { percent: mark });
          trackEvent(`scroll_${mark}` as "scroll", { percent: mark });
          if (mark === 100) trackEvent("article_finish");
        }
      }
    };

    const onClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest<HTMLElement>("[data-track]");
      if (!target) {
        const anchor = (e.target as HTMLElement)?.closest("a");
        if (anchor?.href && anchor.host !== window.location.host) {
          trackEvent("external_click", { url: anchor.href });
        }
        return;
      }
      trackEvent(target.dataset.track || "cta_click", {
        label: target.dataset.trackLabel || target.innerText.slice(0, 80),
        slug: target.dataset.trackSlug,
      });
    };

    const readingTimer = window.setInterval(() => {
      const seconds = Math.round((Date.now() - readingStart.current) / 1000);
      if (seconds > 0 && seconds % 30 === 0) {
        trackEvent("reading_time", { seconds, max_scroll: maxScroll.current });
      }
    }, 1000);

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClick);
      window.clearInterval(readingTimer);
    };
  }, [pathname]);

  return (
    <>
      <Suspense fallback={null}>
        <PageViewTracker onPageView={resetReading} />
      </Suspense>
      {children}
    </>
  );
}

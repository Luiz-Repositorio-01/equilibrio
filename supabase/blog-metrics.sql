-- Contadores de eventos (atômicos, sem read-modify-write do documento inteiro).
-- Uma linha por nome de evento: cta_click, newsletter_signup, share, article_open, etc.
-- Aplicar manualmente no Supabase de produção DEPOIS de revisar. O código tem fallback
-- enquanto esta migration não existir.
create table if not exists public.blog_metric_counters (
  name text primary key,
  total bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.blog_metric_counters enable row level security;
revoke all on public.blog_metric_counters from anon, authenticated;

create or replace function public.blog_increment_metric(p_name text) returns void
language sql security invoker set search_path = public as $$
  insert into public.blog_metric_counters (name, total, updated_at)
  values (left(p_name, 60), 1, now())
  on conflict (name) do update
    set total = public.blog_metric_counters.total + 1,
        updated_at = now();
$$;

create or replace function public.blog_metric_totals() returns table (name text, total bigint)
language sql security invoker set search_path = public as $$
  select name, total from public.blog_metric_counters;
$$;

revoke all on function public.blog_increment_metric(text) from public, anon, authenticated;
revoke all on function public.blog_metric_totals() from public, anon, authenticated;
grant execute on function public.blog_increment_metric(text) to service_role;
grant execute on function public.blog_metric_totals() to service_role;

-- saved_articles: articles a signed-in user explicitly saved. Owner-only access.

create table public.saved_articles (
  id uuid not null default gen_random_uuid() primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source ~* '^https?://'),
  title text not null default '',
  author text not null default '',
  site text not null default '',
  markdown text not null,
  saved_at timestamptz not null default now(),
  -- One row per user and URL: saving again overwrites the earlier snapshot.
  unique (user_id, source)
);

-- The list reads one user's rows newest first.
create index saved_articles_user_saved_at_idx
  on public.saved_articles (user_id, saved_at desc);

alter table public.saved_articles enable row level security;

-- Table access for the Data API. Row access is decided by the policies below.
-- id and saved_at are never written by the client; user_id is set once on insert.
revoke all on public.saved_articles from anon, authenticated;
grant select on public.saved_articles to authenticated;
grant insert (user_id, source, title, author, site, markdown) on public.saved_articles to authenticated;
grant update (title, author, site, markdown) on public.saved_articles to authenticated;
grant delete on public.saved_articles to authenticated;

create policy "saved_articles: owner can read"
  on public.saved_articles for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "saved_articles: owner can insert"
  on public.saved_articles for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "saved_articles: owner can update"
  on public.saved_articles for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "saved_articles: owner can delete"
  on public.saved_articles for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Saving the same URL again moves the row to the top of the list.
create function public.set_saved_article_saved_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.saved_at := now();
  return new;
end;
$$;

create trigger saved_articles_set_saved_at
  before update on public.saved_articles
  for each row execute function public.set_saved_article_saved_at();

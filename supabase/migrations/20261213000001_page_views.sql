-- Reader counts for the admin dashboard.
--
-- Visitors cannot read, change or delete anything here: the table has no policy for anon, and the
-- only way in is record_view(), which can do nothing but add 1 to today's count for a published
-- journey (or one of the site's own pages). No IP address, cookie or other personal data is kept:
-- "new reader" is decided in the visitor's own browser (first visit of the day to that page).
-- Safe to run more than once.

create table if not exists public.page_views (
  day date not null,
  -- a published trip's slug, 'home' / 'journeys' / 'about', or '*' for the whole site
  page text not null,
  views integer not null default 0 check (views >= 0),
  readers integer not null default 0 check (readers >= 0),
  primary key (day, page)
);
alter table public.page_views enable row level security;
drop policy if exists page_views_editor_read on public.page_views;
create policy page_views_editor_read on public.page_views for select to authenticated using (public.is_editor());
revoke all on public.page_views from anon, authenticated;
grant select on public.page_views to authenticated;

create or replace function public.record_view(p_page text, p_new_reader boolean default false, p_new_visitor boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Bangkok')::date;
begin
  if p_page is null or length(p_page) > 120 then return; end if;
  if p_page not in ('home', 'journeys', 'about')
     and not exists (select 1 from public.trips where slug = p_page and status = 'published') then
    return;
  end if;
  insert into public.page_views as v (day, page, views, readers)
  values (d, p_page, 1, case when p_new_reader then 1 else 0 end)
  on conflict (day, page) do update set views = v.views + 1, readers = v.readers + excluded.readers;
  insert into public.page_views as v (day, page, views, readers)
  values (d, '*', 1, case when p_new_visitor then 1 else 0 end)
  on conflict (day, page) do update set views = v.views + 1, readers = v.readers + excluded.readers;
end $$;
revoke all on function public.record_view(text, boolean, boolean) from public;
grant execute on function public.record_view(text, boolean, boolean) to anon, authenticated;

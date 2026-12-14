-- THỰC ĐƠN MUA HỘ: chạy 1 lần trong Supabase > SQL Editor > Run (chạy lại vẫn an toàn).
create table if not exists public.errand_menu (
  id bigint generated always as identity primary key,
  place text not null default '',
  name text not null,
  price bigint not null default 0,
  note text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint errand_menu_ok check (char_length(name) between 1 and 100 and char_length(place) <= 120
    and char_length(note) <= 150 and price between 0 and 2000000)
);
alter table public.errand_menu enable row level security;
drop policy if exists "moi nguoi xem thuc don" on public.errand_menu;
drop policy if exists "admin them thuc don" on public.errand_menu;
drop policy if exists "admin sua thuc don" on public.errand_menu;
drop policy if exists "admin xoa thuc don" on public.errand_menu;
create policy "moi nguoi xem thuc don" on public.errand_menu for select to anon, authenticated using (active or public.is_admin());
create policy "admin them thuc don" on public.errand_menu for insert to authenticated with check (public.is_admin());
create policy "admin sua thuc don" on public.errand_menu for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin xoa thuc don" on public.errand_menu for delete to authenticated using (public.is_admin());
grant select on public.errand_menu to anon;
grant select, insert, update, delete on public.errand_menu to authenticated;
notify pgrst, 'reload schema';

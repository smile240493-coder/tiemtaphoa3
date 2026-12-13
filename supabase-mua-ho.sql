-- MUA HỘ: chạy 1 lần trong Supabase > SQL Editor > Run. Chạy lại nhiều lần vẫn an toàn.
-- Cần đã chạy supabase-setup.sql trước đó (dùng hàm public.is_admin()).

create table if not exists public.errands (
  id bigint generated always as identity primary key,
  code text not null unique,
  name text not null,
  phone text not null,
  recv_name text not null default '',
  recv_phone text not null,
  buy_place text not null,
  deliver_addr text not null,
  items jsonb not null default '[]'::jsonb,
  est_goods bigint not null default 0,
  distance_km numeric(6,1) not null default 0,
  est_total bigint not null default 0,
  when_pref text not null default '',
  payment text not null default 'Tiền mặt khi nhận',
  note text not null default '',
  status text not null default 'Mới',
  quote_goods bigint not null default 0,
  quote_service bigint not null default 0,
  quote_ship bigint not null default 0,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint errands_len_ok check (
    char_length(name) between 1 and 80 and char_length(phone) = 10 and char_length(recv_phone) = 10
    and char_length(recv_name) <= 80 and char_length(buy_place) between 2 and 200
    and char_length(deliver_addr) between 5 and 250 and char_length(note) <= 500
    and char_length(when_pref) <= 60 and char_length(payment) <= 40
    and char_length(admin_note) <= 300 and jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 12
    and octet_length(items::text) <= 6000),
  constraint errands_num_ok check (est_goods between 0 and 2000000 and distance_km between 0 and 60
    and est_total >= 0 and quote_goods >= 0 and quote_service >= 0 and quote_ship >= 0),
  constraint errands_phone_ok check (phone ~ '^0[0-9]+$' and recv_phone ~ '^0[0-9]+$')
);

create or replace function public.errands_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists errands_touch on public.errands;
create trigger errands_touch before update on public.errands for each row execute function public.errands_touch();

alter table public.errands enable row level security;
drop policy if exists "khach tao mua ho" on public.errands;
drop policy if exists "admin doc mua ho" on public.errands;
drop policy if exists "admin sua mua ho" on public.errands;
drop policy if exists "admin xoa mua ho" on public.errands;
create policy "khach tao mua ho" on public.errands for insert to anon, authenticated
  with check (status = 'Mới' and quote_goods = 0 and quote_service = 0 and quote_ship = 0 and admin_note = '');
create policy "admin doc mua ho" on public.errands for select to authenticated using (public.is_admin());
create policy "admin sua mua ho" on public.errands for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin xoa mua ho" on public.errands for delete to authenticated using (public.is_admin());

-- Khách tra cứu bằng MÃ + SỐ ĐIỆN THOẠI người đặt
drop function if exists public.errand_lookup(text, text);
create or replace function public.errand_lookup(p_code text, p_phone text)
returns table (code text, status text, buy_place text, deliver_addr text, recv_name text, recv_phone text, items jsonb,
               est_total bigint, quote_goods bigint, quote_service bigint, quote_ship bigint, admin_note text, created_at timestamptz)
language sql security definer set search_path = public as $$
  select e.code, e.status, e.buy_place, e.deliver_addr, e.recv_name, e.recv_phone, e.items,
         e.est_total, e.quote_goods, e.quote_service, e.quote_ship, e.admin_note, e.created_at
  from public.errands e
  where upper(e.code) = upper(btrim(p_code)) and e.phone = btrim(p_phone)
  limit 1
$$;

-- Khách đồng ý báo giá (p_accept = true) hoặc hủy (false)
create or replace function public.errand_reply(p_code text, p_phone text, p_accept boolean)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_accept then
    update public.errands set status = 'Khách đồng ý'
     where upper(code) = upper(btrim(p_code)) and phone = btrim(p_phone) and status = 'Đã báo giá';
  else
    update public.errands set status = 'Đã hủy'
     where upper(code) = upper(btrim(p_code)) and phone = btrim(p_phone) and status in ('Mới','Đã báo giá','Khách đồng ý');
  end if;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.errand_lookup(text, text) from public;
revoke all on function public.errand_reply(text, text, boolean) from public;
grant execute on function public.errand_lookup(text, text) to anon, authenticated;
grant execute on function public.errand_reply(text, text, boolean) to anon, authenticated;

grant insert on public.errands to anon;
grant select, insert, update, delete on public.errands to authenticated;
notify pgrst, 'reload schema';

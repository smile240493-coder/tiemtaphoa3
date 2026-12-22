-- TRA CỨU VẬN ĐƠN: chạy 1 lần trong Supabase > SQL Editor > Run (chạy lại vẫn an toàn).
alter table public.orders add column if not exists carrier text not null default '';
alter table public.orders add column if not exists tracking_no text not null default '';
alter table public.orders add column if not exists shipped_at timestamptz;
alter table public.orders drop constraint if exists orders_tracking_ok;
alter table public.orders add constraint orders_tracking_ok check (char_length(carrier) <= 40 and char_length(tracking_no) <= 40);

-- Khách tra đơn bằng MÃ ĐƠN + SỐ ĐIỆN THOẠI (so khớp theo chữ số, bỏ khoảng trắng và dấu)
drop function if exists public.order_track(text, text);
create or replace function public.order_track(p_code text, p_phone text)
returns table (code text, status text, items jsonb, total bigint, carrier text, tracking_no text, shipped_at timestamptz, created_at timestamptz)
language sql security definer set search_path = public as $$
  select o.code, o.status, to_jsonb(o.items), o.total::bigint, o.carrier, o.tracking_no, o.shipped_at, o.created_at
  from public.orders o
  where upper(o.code) = upper(btrim(p_code))
    and regexp_replace(o.phone, '[^0-9]', '', 'g') = regexp_replace(p_phone, '[^0-9]', '', 'g')
    and char_length(regexp_replace(p_phone, '[^0-9]', '', 'g')) >= 9
  limit 1
$$;
revoke all on function public.order_track(text, text) from public;
grant execute on function public.order_track(text, text) to anon, authenticated;
notify pgrst, 'reload schema';

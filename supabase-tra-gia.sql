-- TRẢ GIÁ (mặc cả). Chạy 1 lần trong Supabase > SQL Editor > Run. Chạy lại vẫn an toàn.
-- Cần đã có hàm public.is_admin() (từ supabase-setup.sql).

create table if not exists public.offers (
  id bigint generated always as identity primary key,
  code text not null unique,
  product_id bigint not null,
  product_name text not null,
  variant text not null default '',
  qty int not null,
  list_price bigint not null,
  offer_price bigint not null,
  name text not null,
  phone text not null,
  note text not null default '',
  status text not null default 'Chờ',
  reply text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  used_at timestamptz,
  constraint offers_ok check (qty between 1 and 999 and list_price > 0 and offer_price > 0
    and offer_price < list_price and offer_price * 2 >= list_price
    and char_length(product_name) between 1 and 200 and char_length(variant) <= 120
    and char_length(name) between 2 and 80 and phone ~ '^0[0-9]{9}$'
    and char_length(note) <= 300 and char_length(reply) <= 300
    and status in ('Chờ','Đồng ý','Từ chối','Đã mua'))
);
create index if not exists offers_phone_idx on public.offers (phone);

alter table public.offers enable row level security;
drop policy if exists offers_admin on public.offers;
create policy offers_admin on public.offers for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ghi thời điểm quyết định khi admin đổi trạng thái
create or replace function public.offers_stamp() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status and new.status in ('Đồng ý','Từ chối') then new.decided_at := now(); end if;
  return new;
end $$;
drop trigger if exists offers_stamp on public.offers;
create trigger offers_stamp before update on public.offers for each row execute function public.offers_stamp();

-- trạng thái hiệu lực: Chờ quá 24 giờ hoặc Đồng ý quá 3 ngày => Hết hạn
create or replace function public.offer_eff(o public.offers) returns text language sql stable as $$
  select case
    when o.status = 'Chờ' and o.created_at + interval '24 hours' < now() then 'Hết hạn'
    when o.status = 'Đồng ý' and coalesce(o.decided_at, o.created_at) + interval '3 days' < now() then 'Hết hạn'
    else o.status end
$$;

create or replace function public.offer_json(o public.offers) returns jsonb language sql stable as $$
  select jsonb_build_object('code', o.code, 'product_id', o.product_id, 'product_name', o.product_name, 'variant', o.variant,
    'name', o.name, 'qty', o.qty, 'list_price', o.list_price, 'offer_price', o.offer_price, 'status', public.offer_eff(o), 'reply', o.reply,
    'created_at', o.created_at, 'decided_at', o.decided_at,
    'expires_at', case when o.status = 'Chờ' then o.created_at + interval '24 hours'
                       when o.status = 'Đồng ý' then coalesce(o.decided_at, o.created_at) + interval '3 days' end)
$$;

create or replace function public.offer_create(p_pid bigint, p_pname text, p_variant text, p_qty int, p_list bigint, p_price bigint,
  p_name text, p_phone text, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text; v_try int := 0; v_phone text := regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g');
begin
  if p_pid is null or p_qty is null or p_qty < 1 or p_qty > 999 or p_list is null or p_price is null
     or p_price >= p_list or p_price * 2 < p_list or v_phone !~ '^0[0-9]{9}$'
     or char_length(coalesce(trim(p_name),'')) < 2 or char_length(coalesce(trim(p_pname),'')) < 1 then
    raise exception 'INVALID';
  end if;
  if (select count(*) from offers where phone = v_phone and status = 'Chờ' and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'LIMIT';
  end if;
  if exists (select 1 from offers where phone = v_phone and product_id = p_pid and variant = left(coalesce(p_variant,''),120)
             and status = 'Chờ' and created_at > now() - interval '24 hours') then
    raise exception 'DUP';
  end if;
  loop
    v_code := 'TG' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    begin
      insert into offers (code, product_id, product_name, variant, qty, list_price, offer_price, name, phone, note)
      values (v_code, p_pid, left(trim(p_pname),200), left(coalesce(p_variant,''),120), p_qty, p_list, p_price,
              left(trim(p_name),80), v_phone, left(coalesce(p_note,''),300));
      return v_code;
    exception when unique_violation then
      v_try := v_try + 1; if v_try > 5 then raise exception 'RETRY'; end if;
    end;
  end loop;
end $$;

-- khách xem danh sách mặc cả của mình (mã + số điện thoại)
create or replace function public.offer_list(p_codes text[], p_phone text) returns jsonb
language sql security definer stable set search_path = public as $$
  select coalesce(jsonb_agg(public.offer_json(o) order by o.created_at desc), '[]'::jsonb)
  from offers o
  where o.phone = regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')
    and o.code = any (select upper(trim(x)) from unnest(coalesce(p_codes, '{}')) x limit 30)
$$;

-- đánh dấu đã mua (gọi sau khi khách đặt đơn với giá đã chốt)
create or replace function public.offer_use(p_code text, p_phone text) returns boolean
language plpgsql security definer set search_path = public as $$
declare o offers;
begin
  select * into o from offers where code = upper(trim(p_code)) and phone = regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g') for update;
  if not found or public.offer_eff(o) <> 'Đồng ý' then return false; end if;
  update offers set status = 'Đã mua', used_at = now() where id = o.id;
  return true;
end $$;

revoke all on function public.offer_create(bigint,text,text,int,bigint,bigint,text,text,text) from public;
revoke all on function public.offer_list(text[],text) from public;
revoke all on function public.offer_use(text,text) from public;
grant execute on function public.offer_create(bigint,text,text,int,bigint,bigint,text,text,text) to anon, authenticated;
grant execute on function public.offer_list(text[],text) to anon, authenticated;
grant execute on function public.offer_use(text,text) to anon, authenticated;
notify pgrst, 'reload schema';

-- cấp quyền cho tài khoản admin đăng nhập (RLS vẫn chỉ cho admin)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.offers to authenticated;
notify pgrst, 'reload schema';

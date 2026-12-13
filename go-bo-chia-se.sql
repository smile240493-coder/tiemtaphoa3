-- GỠ TÍNH NĂNG CHIA SẺ (chỉ chạy nếu trước đó bạn đã chạy supabase-chia-se.sql). An toàn khi chạy lại.
drop policy if exists "khach tao yeu cau hoan tien" on public.cashback;
create policy "khach tao yeu cau hoan tien" on public.cashback for insert to anon, authenticated
  with check (status = 'Mới' and aff_link = '' and order_id = '' and bank_name = '' and bank_no = '' and bank_owner = ''
              and commission = 0 and percent = 0 and paid_at is null and admin_note = '');
drop function if exists public.sharer_register(text, text, text);
drop function if exists public.sharer_lookup(text, text);
drop function if exists public.sharer_set_bank(text, text, text, text, text);
alter table public.cashback drop constraint if exists cashback_ref_code_ok;
alter table public.cashback drop constraint if exists cashback_ref_percent_ok;
drop index if exists public.cashback_ref_code_idx;
alter table public.cashback drop column if exists ref_code, drop column if exists ref_percent, drop column if exists ref_paid_at;
drop function if exists public.ref_ok(text, text);
drop table if exists public.sharers;
notify pgrst, 'reload schema';

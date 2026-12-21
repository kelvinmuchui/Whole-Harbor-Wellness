-- Expand whw_records collections and RLS policies to cover cms_pages, media_assets, and notifications.
-- Also align whw_is_admin() and whw_prepare_live_order() eligible_sales with application business logic.

create table if not exists public.whw_app_settings (
  setting_key text primary key,
  setting_value text not null,
  updated_at timestamptz not null default now()
);

insert into public.whw_app_settings (setting_key, setting_value)
values ('demo_mode_enabled', 'false')
on conflict (setting_key) do nothing;

alter table public.whw_app_settings enable row level security;
revoke all on table public.whw_app_settings from public, anon, authenticated;
grant select, insert, update, delete on table public.whw_app_settings to service_role;

create or replace function public.whw_demo_mode_enabled()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select setting_value = 'true'
      from public.whw_app_settings
      where setting_key = 'demo_mode_enabled'
    ),
    false
  );
$$;

revoke all on function public.whw_demo_mode_enabled() from public;
grant execute on function public.whw_demo_mode_enabled() to anon, authenticated;

alter table public.whw_records
  drop constraint if exists whw_records_collection_check;

alter table public.whw_records
  add constraint whw_records_collection_check check (
    collection in (
      'users',
      'partners',
      'products',
      'orders',
      'partner_earnings',
      'wellness_programs',
      'educational_articles',
      'faqs',
      'testimonials',
      'cms_pages',
      'media_assets',
      'notifications',
      'inquiries',
      'analytics_events',
      'audit_logs'
    )
  );

create or replace function public.whw_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (
      auth.jwt() ->> 'email_verified' = 'true'
      and lower(coalesce(auth.jwt() ->> 'email', '')) in (
        'admin@wholeharborwellness.com',
        'muchuimalcolm423@gmail.com',
        'muchuikelvin423@gmail.com'
      )
    )
    or exists (
      select 1
      from public.whw_records as user_record
      where user_record.collection = 'users'
        and user_record.record_id = public.whw_firebase_uid()
        and not user_record.is_demo
        and user_record.data ->> 'role' in ('ADMIN', 'SALES_ADMIN')
    );
$$;

drop policy if exists whw_records_read on public.whw_records;
create policy whw_records_read
on public.whw_records for select to anon, authenticated
using (
  (is_demo and public.whw_demo_mode_enabled())
  or collection in (
    'products',
    'wellness_programs',
    'educational_articles',
    'faqs',
    'testimonials',
    'cms_pages',
    'media_assets'
  )
  or (collection = 'partners' and data ->> 'status' = 'APPROVED')
  or public.whw_is_admin()
  or (collection = 'users' and data ->> 'uid' = public.whw_firebase_uid())
  or (
    collection = 'partners'
    and data ->> 'ownerUid' = public.whw_firebase_uid()
  )
  or (
    collection = 'orders'
    and (
      data ->> 'customerUid' = public.whw_firebase_uid()
      or data ->> 'partnerOwnerUid' = public.whw_firebase_uid()
    )
  )
  or (
    collection = 'partner_earnings'
    and data ->> 'partnerOwnerUid' = public.whw_firebase_uid()
  )
  or (
    collection = 'notifications'
    and (
      data ->> 'recipientUid' = public.whw_firebase_uid()
      or lower(coalesce(data ->> 'recipientEmail', '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  or (
    collection = 'inquiries'
    and data ->> 'userId' = public.whw_firebase_uid()
  )
);

drop policy if exists whw_records_insert on public.whw_records;
create policy whw_records_insert
on public.whw_records for insert to anon, authenticated
with check (
  (
    is_demo
    and public.whw_demo_mode_enabled()
    and collection in (
      'users',
      'partners',
      'products',
      'orders',
      'partner_earnings',
      'wellness_programs',
      'educational_articles',
      'faqs',
      'testimonials',
      'cms_pages',
      'media_assets',
      'notifications',
      'inquiries',
      'analytics_events',
      'audit_logs'
    )
  )
  or (not is_demo and public.whw_is_admin())
  or (
    not is_demo
    and collection = 'users'
    and record_id = public.whw_firebase_uid()
    and data ->> 'uid' = public.whw_firebase_uid()
    and data ->> 'role' in ('CUSTOMER', 'PARTNER_OWNER', 'PARTNER_STAFF')
  )
  or (
    not is_demo
    and collection = 'partners'
    and data ->> 'ownerUid' = public.whw_firebase_uid()
    and data ->> 'status' = 'NEW'
  )
  or (
    not is_demo
    and collection = 'orders'
    and data ->> 'customerUid' = public.whw_firebase_uid()
    and data ->> 'status' = 'PENDING'
    and data ->> 'paymentStatus' = 'PENDING'
  )
  or (
    not is_demo
    and collection = 'notifications'
    and (
      public.whw_is_admin()
      or data ->> 'recipientUid' = public.whw_firebase_uid()
      or lower(coalesce(data ->> 'recipientEmail', '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
    )
  )
  or (
    not is_demo
    and collection = 'inquiries'
    and data ->> 'status' = 'NEW'
    and (
      data ->> 'userId' is null
      or data ->> 'userId' = public.whw_firebase_uid()
    )
  )
  or (
    not is_demo
    and collection = 'analytics_events'
    and data ->> 'eventType' in (
      'page_view',
      'product_view',
      'partner_visit',
      'add_to_cart',
      'order_request_submitted',
      'checkout_completed',
      'search'
    )
  )
  or (
    not is_demo
    and collection = 'audit_logs'
    and data ->> 'userId' = public.whw_firebase_uid()
  )
);

drop policy if exists whw_records_update on public.whw_records;
create policy whw_records_update
on public.whw_records for update to anon, authenticated
using (
  (is_demo and public.whw_demo_mode_enabled())
  or (not is_demo and public.whw_is_admin())
)
with check (
  (is_demo and public.whw_demo_mode_enabled())
  or (not is_demo and public.whw_is_admin())
);

drop policy if exists whw_notification_recipient_read_update on public.whw_records;
create policy whw_notification_recipient_read_update
on public.whw_records for update to authenticated
using (
  not is_demo
  and collection = 'notifications'
  and (
    data ->> 'recipientUid' = public.whw_firebase_uid()
    or lower(coalesce(data ->> 'recipientEmail', '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
)
with check (
  not is_demo
  and collection = 'notifications'
  and (
    data ->> 'recipientUid' = public.whw_firebase_uid()
    or lower(coalesce(data ->> 'recipientEmail', '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  )
);

drop policy if exists whw_records_delete on public.whw_records;
create policy whw_records_delete
on public.whw_records for delete to anon, authenticated
using (
  (is_demo and public.whw_demo_mode_enabled())
  or (not is_demo and public.whw_is_admin())
);

create or replace function public.whw_prepare_live_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  partner_data jsonb;
  partner_rate numeric;
  eligible_sales numeric;
begin
  if new.collection <> 'orders' or new.is_demo then
    return new;
  end if;

  new.data := jsonb_set(new.data, '{status}', to_jsonb('PENDING'::text), true);
  new.data := jsonb_set(new.data, '{paymentStatus}', to_jsonb('PENDING'::text), true);

  if new.data ->> 'orderType' = 'WHOLESALE' then
    new.data := new.data || jsonb_build_object(
      'partnerCommission', 0,
      'commissionStatus', 'NONE'
    );
    new.data := new.data - 'partnerOwnerUid' - 'partnerCommissionRate';
    return new;
  end if;

  if nullif(new.data ->> 'partnerId', '') is null then
    new.data := new.data - 'partnerOwnerUid' - 'partnerCommission'
      - 'partnerCommissionRate' - 'commissionStatus';
    return new;
  end if;

  select partner_record.data
  into partner_data
  from public.whw_records as partner_record
  where partner_record.collection = 'partners'
    and not partner_record.is_demo
    and (
      partner_record.record_id = new.data ->> 'partnerId'
      or partner_record.data ->> 'partnerId' = new.data ->> 'partnerId'
    )
    and partner_record.data ->> 'status' = 'APPROVED'
  limit 1;

  if partner_data is null then
    raise exception 'Referral partner is not an approved live partner';
  end if;

  partner_rate := coalesce((partner_data ->> 'commissionRate')::numeric, 0);
  eligible_sales := greatest(
    coalesce((new.data ->> 'subtotal')::numeric, 0)
      - coalesce((new.data ->> 'volumeDiscount')::numeric, 0)
      - coalesce((new.data ->> 'partnerDiscount')::numeric, 0),
    0
  );
  new.data := new.data || jsonb_build_object(
    'partnerOwnerUid', partner_data ->> 'ownerUid',
    'partnerCommission', round(eligible_sales * partner_rate, 2),
    'partnerCommissionRate', partner_rate,
    'commissionStatus', 'PENDING'
  );

  return new;
end;
$$;

create or replace function public.whw_create_live_partner_earning()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  earning_id text;
  earning_data jsonb;
begin
  if new.collection <> 'orders'
    or new.is_demo
    or nullif(new.data ->> 'partnerId', '') is null
    or coalesce((new.data ->> 'partnerCommission')::numeric, 0) <= 0
  then
    return new;
  end if;

  earning_id := 'earn-' || new.record_id;
  earning_data := jsonb_build_object(
    'id', earning_id,
    'partnerId', new.data ->> 'partnerId',
    'partnerSlug', coalesce(new.data ->> 'partnerSlug', ''),
    'partnerOwnerUid', new.data ->> 'partnerOwnerUid',
    'orderId', new.record_id,
    'orderNumber', new.data ->> 'orderNumber',
    'customerName', new.data ->> 'customerName',
    'grossSales', coalesce((new.data ->> 'subtotal')::numeric, 0),
    'eligibleSales', greatest(
      coalesce((new.data ->> 'subtotal')::numeric, 0)
        - coalesce((new.data ->> 'volumeDiscount')::numeric, 0)
        - coalesce((new.data ->> 'partnerDiscount')::numeric, 0),
      0
    ),
    'commissionRate', coalesce((new.data ->> 'partnerCommissionRate')::numeric, 0),
    'earningAmount', (new.data ->> 'partnerCommission')::numeric,
    'status', 'PENDING',
    'createdAt', new.data ->> 'createdAt'
  );

  insert into public.whw_records (collection, record_id, data, is_demo)
  values ('partner_earnings', earning_id, earning_data, false)
  on conflict (collection, record_id) do nothing;

  return new;
end;
$$;

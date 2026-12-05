create table if not exists public.mechanics (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (phone ~ '^\+972[2-9][0-9]{7,8}$'),
  city text not null check (char_length(city) between 2 and 80),
  address text not null default '' check (char_length(address) <= 200),
  mobile_service boolean not null default false,
  description text not null check (char_length(description) between 1 and 1200),
  categories text[] not null check (
    cardinality(categories) between 1 and 7 and
    categories <@ array['engine', 'electrics', 'brakes', 'ac', 'body', 'tires', 'diagnostics']::text[]
  ),
  hours text not null default '' check (char_length(hours) <= 120),
  purchase_check boolean not null default false,
  travel_areas text not null default '' check (char_length(travel_areas) <= 200),
  travel_price numeric(10, 2),
  travel_price_negotiable boolean not null default false,
  travel_includes text[] not null default '{}',
  consent boolean not null check (consent = true),
  check (mobile_service or char_length(address) >= 3),
  check (
    (not purchase_check and travel_areas = '' and travel_price is null and
      not travel_price_negotiable and cardinality(travel_includes) = 0)
    or
    (purchase_check and char_length(travel_areas) >= 2 and
      (travel_price_negotiable or travel_price between 0 and 100000) and
      cardinality(travel_includes) between 1 and 6 and
      travel_includes <@ array['body', 'engine', 'transmission', 'computer_diagnostics', 'test_drive', 'documents']::text[])
  )
);

alter table public.mechanics enable row level security;
revoke all on public.mechanics from anon, authenticated;
grant select on public.mechanics to anon, authenticated;
drop policy if exists mechanics_read_approved on public.mechanics;
create policy mechanics_read_approved on public.mechanics
  for select to anon, authenticated
  using (status = 'approved');

create table if not exists public.mechanic_submission_limits (
  ip_hash text primary key check (ip_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.mechanic_submission_limits enable row level security;
revoke all on public.mechanic_submission_limits from anon, authenticated;
revoke all on public.mechanic_submission_limits from service_role;

create or replace function public.submit_mechanic_listing(p_payload jsonb, p_ip_hash text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_count integer;
  v_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  if p_ip_hash is null or p_ip_hash !~ '^[a-f0-9]{64}$' then
    return jsonb_build_object('ok', false, 'status', 400);
  end if;

  insert into public.mechanic_submission_limits (ip_hash, window_started_at, request_count)
  values (p_ip_hash, v_now, 1)
  on conflict (ip_hash) do update
  set window_started_at = case
        when public.mechanic_submission_limits.window_started_at <= v_now - interval '1 hour' then v_now
        else public.mechanic_submission_limits.window_started_at
      end,
      request_count = case
        when public.mechanic_submission_limits.window_started_at <= v_now - interval '1 hour' then 1
        else public.mechanic_submission_limits.request_count + 1
      end
  returning request_count into v_count;

  if v_count > 3 then
    return jsonb_build_object('ok', false, 'status', 429);
  end if;

  insert into public.mechanics (
    status, name, phone, city, address, mobile_service, description, categories, hours,
    purchase_check, travel_areas, travel_price, travel_price_negotiable, travel_includes, consent
  ) values (
    'pending',
    p_payload->>'name',
    p_payload->>'phone',
    p_payload->>'city',
    coalesce(p_payload->>'address', ''),
    coalesce((p_payload->>'mobile_service')::boolean, false),
    p_payload->>'description',
    array(select jsonb_array_elements_text(p_payload->'categories')),
    coalesce(p_payload->>'hours', ''),
    coalesce((p_payload->>'purchase_check')::boolean, false),
    coalesce(p_payload->>'travel_areas', ''),
    nullif(p_payload->>'travel_price', '')::numeric,
    coalesce((p_payload->>'travel_price_negotiable')::boolean, false),
    case when jsonb_typeof(p_payload->'travel_includes') = 'array'
      then array(select jsonb_array_elements_text(p_payload->'travel_includes'))
      else '{}'::text[]
    end,
    coalesce((p_payload->>'consent')::boolean, false)
  )
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.submit_mechanic_listing(jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_mechanic_listing(jsonb, text) to service_role;

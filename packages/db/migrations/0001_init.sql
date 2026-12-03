create type area_kind as enum ('hmfa','metro','nonmetro_county','ne_town');
create type release_kind as enum ('initial','revised','backfill');
create type page_kind as enum ('state_hub','area','il_area','zip','ranking');
create type gate_status as enum ('pending','pass','fail');

create table geo_state (
  fips2 char(2) primary key,
  usps char(2) unique not null,
  name text not null
);

create table geo_entity (
  entity_fips char(10) primary key,
  fips5 char(5) not null,
  fips2 char(2) not null references geo_state,
  name text not null,
  is_town boolean not null default false
);

create table hud_area (
  area_id bigserial primary key,
  dataset text not null check (dataset in ('fmr','il')),
  kind area_kind not null,
  fips2 char(2) not null references geo_state,
  slug text not null,
  name text not null,
  first_fy smallint not null,
  last_fy smallint,
  unique (dataset, fips2, slug)
);

create table hud_area_code (
  area_id bigint not null references hud_area,
  fy smallint not null,
  code text not null,
  primary key (area_id, fy)
);

create table area_member (
  area_id bigint not null references hud_area,
  fy smallint not null,
  entity_fips char(10) not null references geo_entity,
  primary key (area_id, fy, entity_fips)
);
create index on area_member (entity_fips, fy);

create table area_lineage (
  area_id bigint not null references hud_area,
  predecessor_id bigint not null references hud_area,
  effective_fy smallint not null,
  relation text not null check (relation in ('rename','split','merge','redefine')),
  primary key (area_id, predecessor_id, effective_fy)
);

create table release (
  release_id bigserial primary key,
  dataset text not null,
  fy smallint not null,
  kind release_kind not null,
  effective_date date,
  source_url text not null,
  sha256 text not null,
  ingested_at timestamptz not null default now(),
  is_current boolean not null default false
);
create unique index on release (dataset, fy) where is_current;

create table fmr_value (
  area_id bigint not null references hud_area,
  fy smallint not null,
  release_id bigint not null references release,
  fmr_0 int not null, fmr_1 int not null, fmr_2 int not null,
  fmr_3 int not null, fmr_4 int not null,
  percentile smallint not null check (percentile in (40,50)),
  primary key (area_id, fy, release_id)
);

create table safmr_value (
  zip char(5) not null,
  fy smallint not null,
  release_id bigint not null references release,
  parent_area_id bigint references hud_area,
  is_metro boolean not null,
  fmr_0 int, fmr_1 int, fmr_2 int, fmr_3 int, fmr_4 int,
  primary key (zip, fy, release_id)
);

create table zip_entity_xwalk (
  zip char(5) not null,
  entity_fips char(10) not null,
  quarter date not null,
  res_ratio real not null,
  primary key (zip, entity_fips, quarter)
);

-- Section 8 only for the pilot. MTSP/LIHTC would be a later migration
-- (add `program`, widen the tier check, change the PK) only if the Day 1 API test confirms it.
create table income_limit (
  area_id bigint not null references hud_area,
  fy smallint not null,
  release_id bigint not null references release,
  median_family_income int,
  tier smallint not null check (tier in (30,50,80)),
  hh_size smallint not null check (hh_size between 1 and 8),
  amount int not null,
  primary key (area_id, fy, release_id, tier, hh_size)
);

create table area_metric (
  area_id bigint not null references hud_area,
  fy smallint not null,
  bedrooms smallint not null check (bedrooms between 0 and 4),
  fmr int not null,
  yoy_pct real,
  cagr5_pct real,
  rank_state smallint,
  rank_nat smallint,
  pct_vs_state real,
  comparable_prev boolean not null,
  primary key (area_id, fy, bedrooms)
);

create table page (
  page_id bigserial primary key,
  kind page_kind not null,
  path text not null unique,
  area_id bigint references hud_area,
  zip char(5),
  fips2 char(2) references geo_state,
  wave smallint not null default 0,
  gate gate_status not null default 'pending',
  gate_detail jsonb,
  noindex boolean not null default true,
  data_version text not null,
  published_at timestamptz
);

create table slug_history (
  old_path text primary key,
  page_id bigint not null references page,
  retired_at timestamptz not null default now()
);

create table enrichment (
  page_id bigint not null references page,
  block text not null,
  data_version text not null,
  template_version smallint not null,
  input_hash text not null,
  body jsonb not null,
  model text,
  validated boolean not null,
  fallback boolean not null,
  primary key (page_id, block, data_version, template_version)
);

create table lead (
  email text primary key,
  source_path text,
  topics text[],
  created_at timestamptz not null default now()
);

create table ingest_run (
  run_id bigserial primary key,
  job text not null,
  release_id bigint references release,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null,
  stats jsonb
);

create view fmr_current as
select v.*
from fmr_value v
join release r on r.release_id = v.release_id and r.is_current;

-- MyMagicMail billing, subscription state, monthly AI credits, and webhook idempotency.
create table if not exists billing_subscriptions (
  user_id uuid primary key references users(id) on delete cascade,
  tier text not null default 'free' check (tier in ('free','starter','growth','pro')),
  status text not null default 'active' check (status in ('active','past_due','canceled','paused','inactive')),
  paddle_customer_id text,
  paddle_subscription_id text unique,
  paddle_price_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  canceled_at timestamptz,
  last_event_occurred_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table billing_subscriptions add column if not exists last_event_occurred_at timestamptz;
create index if not exists billing_subscriptions_customer_idx on billing_subscriptions(paddle_customer_id);

create table if not exists billing_usage_monthly (
  user_id uuid not null references users(id) on delete cascade,
  period_start date not null,
  used_credits integer not null default 0 check (used_credits >= 0),
  credit_limit integer not null check (credit_limit >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, period_start)
);
create index if not exists billing_usage_period_idx on billing_usage_monthly(period_start);

create table if not exists paddle_webhook_events (
  event_id text primary key,
  event_type text not null,
  occurred_at timestamptz,
  processed_at timestamptz not null default now()
);

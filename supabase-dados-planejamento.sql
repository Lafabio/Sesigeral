-- ============================================================
-- SESIGERAL — dados por usuário (planos de aula na nuvem)
-- Como usar: Supabase Dashboard → SQL Editor → New query →
-- cole este arquivo inteiro → Run. Depois vá em
-- Authentication → Providers → Email e DESMARQUE "Confirm email"
-- (para que o login funcione direto, sem confirmação de caixa de entrada).
-- ============================================================

-- Tabela de dados de planejamento por usuário (com idempotência segura)
create table if not exists public.dados_planejamento (
  user_id uuid primary key references auth.users (id) on delete cascade,
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now()
);

alter table public.dados_planejamento enable row level security;

-- Cada usuário só enxerga/escreve a própria linha (RLS).
drop policy if exists "dono_dos_proprios_dados" on public.dados_planejamento;

create policy "dono_dos_proprios_dados"
  on public.dados_planejamento
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

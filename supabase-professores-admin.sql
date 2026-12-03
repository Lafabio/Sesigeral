-- ============================================================================
-- Tabela de Controle Administrativo de Professores (SESIGERAL)
-- Execute este script no SQL Editor do seu projeto Supabase:
-- https://supabase.com/dashboard -> SQL Editor -> New query -> Run
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.professores_admin (
  email TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  unidade_educacional TEXT DEFAULT '',
  disciplinas JSONB DEFAULT '[]'::jsonb,
  ativo BOOLEAN DEFAULT true,
  excluido BOOLEAN DEFAULT false,
  total_acessos INTEGER DEFAULT 0,
  total_planos INTEGER DEFAULT 0,
  ultimo_acesso TIMESTAMPTZ,
  criado_em TIMESTAMPTZ DEFAULT now(),
  atualizado_em TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.professores_admin ENABLE ROW LEVEL SECURITY;

-- Remove políticas antigas caso existam para reexecução segura
DROP POLICY IF EXISTS "Admin acesso total" ON public.professores_admin;
DROP POLICY IF EXISTS "Professor le proprio registro" ON public.professores_admin;
DROP POLICY IF EXISTS "Professor cria proprio registro" ON public.professores_admin;
DROP POLICY IF EXISTS "Professor atualiza proprio registro" ON public.professores_admin;

-- Administrador tem controle completo (listar, incluir, editar, bloquear, excluir)
CREATE POLICY "Admin acesso total"
  ON public.professores_admin
  FOR ALL
  TO authenticated
  USING (lower(auth.jwt() ->> 'email') = 'lafaietep@gmail.com')
  WITH CHECK (lower(auth.jwt() ->> 'email') = 'lafaietep@gmail.com');

-- Cada professor autenticado pode ler e atualizar seus próprios dados de uso
CREATE POLICY "Professor le proprio registro"
  ON public.professores_admin
  FOR SELECT
  TO authenticated
  USING (lower(auth.jwt() ->> 'email') = lower(email));

CREATE POLICY "Professor cria proprio registro"
  ON public.professores_admin
  FOR INSERT
  TO authenticated
  WITH CHECK (lower(auth.jwt() ->> 'email') = lower(email));

CREATE POLICY "Professor atualiza proprio registro"
  ON public.professores_admin
  FOR UPDATE
  TO authenticated
  USING (lower(auth.jwt() ->> 'email') = lower(email))
  WITH CHECK (lower(auth.jwt() ->> 'email') = lower(email));

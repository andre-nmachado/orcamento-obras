-- T03: tabelas do sistema de orçamento (plan.md, seção 3.1)

create table public.obras (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null default auth.uid() references auth.users(id),
  nome        text not null check (btrim(nome) <> ''),
  endereco    text not null check (btrim(endereco) <> ''),
  criado_em   timestamptz not null default now()
);

create table public.orcamentos (
  id          bigint generated always as identity primary key,
  obra_id     bigint not null references public.obras(id) on delete restrict,
  nome        text not null check (btrim(nome) <> ''),
  criado_em   timestamptz not null default now()
);

create table public.etapas (
  id            bigint generated always as identity primary key,
  orcamento_id  bigint not null references public.orcamentos(id) on delete restrict,
  nome          text not null check (btrim(nome) <> ''),
  criado_em     timestamptz not null default now()
);

create table public.itens (
  id               bigint generated always as identity primary key,
  etapa_id         bigint not null references public.etapas(id) on delete restrict,
  fonte            text
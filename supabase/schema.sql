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

  -- T04: views de cálculo (plan.md, seção 3.2)

-- Itens: número (1.1, 1.2...) e total arredondado
create view public.itens_calculados with (security_invoker = true) as
with etapas_numeradas as (
  select id, orcamento_id,
         row_number() over (partition by orcamento_id order by criado_em, id) as numero_etapa
  from public.etapas
)
select
  i.id,
  i.etapa_id,
  en.orcamento_id,
  en.numero_etapa,
  row_number() over (partition by i.etapa_id order by i.criado_em, i.id) as numero_item,
  en.numero_etapa || '.' || row_number() over (partition by i.etapa_id order by i.criado_em, i.id) as numero,
  i.fonte, i.data_base, i.codigo, i.descricao, i.unidade,
  i.quantidade, i.preco_unitario, i.memoria_calculo,
  round(i.quantidade * i.preco_unitario, 2) as total,
  i.criado_em
from public.itens i
join etapas_numeradas en on en.id = i.etapa_id;

-- Etapas: número (1, 2...) e subtotal
create view public.etapas_calculadas with (security_invoker = true) as
select
  e.id,
  e.orcamento_id,
  e.nome,
  row_number() over (partition by e.orcamento_id order by e.criado_em, e.id) as numero,
  coalesce(sum(ic.total), 0) as subtotal,
  e.criado_em
from public.etapas e
left join public.itens_calculados ic on ic.etapa_id = e.id
group by e.id;

-- Orçamentos: total
create view public.orcamentos_calculados with (security_invoker = true) as
select
  o.id,
  o.obra_id,
  o.nome,
  coalesce(sum(ec.subtotal), 0) as total,
  o.criado_em
from public.orcamentos o
left join public.etapas_calculadas ec on ec.orcamento_id = o.id
group by o.id;
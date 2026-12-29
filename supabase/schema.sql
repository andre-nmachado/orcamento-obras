-- schema.sql — banco do Sistema de Orçamento de Obras ("as built")
-- Conferido com o banco real do Supabase em 18/12/2026.
-- Para reconstruir o banco do zero, rode este arquivo inteiro, de cima para baixo, no SQL Editor.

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
  fonte            text not null check (btrim(fonte) <> ''),
  data_base        text not null check (data_base ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  codigo           text,
  descricao        text not null check (btrim(descricao) <> ''),
  unidade          text not null check (btrim(unidade) <> ''),
  quantidade       numeric not null check (quantidade > 0),
  preco_unitario   numeric not null check (preco_unitario > 0),
  memoria_calculo  text,
  criado_em        timestamptz not null default now()
);

-- Liga a proteção por usuário (RLS) nas 4 tabelas. As regras de acesso estão na T05.
alter table public.obras      enable row level security;
alter table public.orcamentos enable row level security;
alter table public.etapas     enable row level security;
alter table public.itens      enable row level security;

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

-- T05: permissões (plan.md, seção 3.3) — cada usuário só acessa o que é seu (RN-10)

-- OBRAS: ver, criar e editar as próprias. Sem permissão de excluir (RN-14).
create policy "obras_ver" on public.obras for select to authenticated
  using (usuario_id = (select auth.uid()));
create policy "obras_criar" on public.obras for insert to authenticated
  with check (usuario_id = (select auth.uid()));
create policy "obras_editar" on public.obras for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

-- ORÇAMENTOS: seguem a obra. Sem permissão de excluir (RN-14).
create policy "orcamentos_ver" on public.orcamentos for select to authenticated
  using (exists (select 1 from public.obras o
                 where o.id = orcamentos.obra_id and o.usuario_id = (select auth.uid())));
create policy "orcamentos_criar" on public.orcamentos for insert to authenticated
  with check (exists (select 1 from public.obras o
                      where o.id = orcamentos.obra_id and o.usuario_id = (select auth.uid())));
create policy "orcamentos_editar" on public.orcamentos for update to authenticated
  using (exists (select 1 from public.obras o
                 where o.id = orcamentos.obra_id and o.usuario_id = (select auth.uid())));

-- ETAPAS: seguem o orçamento. Pode excluir (se vazia, o banco já barra pela RN-08).
create policy "etapas_tudo" on public.etapas for all to authenticated
  using (exists (select 1 from public.orcamentos orc join public.obras o on o.id = orc.obra_id
                 where orc.id = etapas.orcamento_id and o.usuario_id = (select auth.uid())))
  with check (exists (select 1 from public.orcamentos orc join public.obras o on o.id = orc.obra_id
                      where orc.id = etapas.orcamento_id and o.usuario_id = (select auth.uid())));

-- ITENS: seguem a etapa. Pode tudo.
create policy "itens_tudo" on public.itens for all to authenticated
  using (exists (select 1 from public.etapas e
                 join public.orcamentos orc on orc.id = e.orcamento_id
                 join public.obras o on o.id = orc.obra_id
                 where e.id = itens.etapa_id and o.usuario_id = (select auth.uid())))
  with check (exists (select 1 from public.etapas e
                      join public.orcamentos orc on orc.id = e.orcamento_id
                      join public.obras o on o.id = orc.obra_id
                      where e.id = itens.etapa_id and o.usuario_id = (select auth.uid())));

-- T05 (correção): permissões gerais (GRANT) para usuários logados
grant select, insert, update         on public.obras, public.orcamentos to authenticated;
grant select, insert, update, delete on public.etapas, public.itens    to authenticated;
grant select on public.itens_calculados, public.etapas_calculadas, public.orcamentos_calculados to authenticated;

-- RN-18: preço unitário com no máximo 2 casas decimais
alter table public.itens
  add constraint itens_preco_duas_casas check (preco_unitario = round(preco_unitario, 2));

-- T22: BDI por orçamento (RN-20)

-- 1) Campo BDI no orçamento, em %, com no máximo 2 casas. Orçamentos existentes ficam com 0%.
alter table public.orcamentos
  add column bdi numeric not null default 0
  constraint orcamentos_bdi_valido check (bdi >= 0 and bdi = round(bdi, 2));

-- 2) Itens: preço unitário com BDI e total com BDI (Jeito A)
--    preço c/ BDI = ARRED(preço × (1 + BDI/100); 2)
--    total        = ARRED(quantidade × preço c/ BDI; 2)
create or replace view public.itens_calculados with (security_invoker = true) as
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
  round(i.quantidade * round(i.preco_unitario * (1 + o.bdi / 100), 2), 2) as total,
  i.criado_em,
  round(i.preco_unitario * (1 + o.bdi / 100), 2) as preco_com_bdi
from public.itens i
join etapas_numeradas en on en.id = i.etapa_id
join public.orcamentos o on o.id = en.orcamento_id;

-- 3) Orçamentos: passa a mostrar também o BDI
create or replace view public.orcamentos_calculados with (security_invoker = true) as
select
  o.id,
  o.obra_id,
  o.nome,
  coalesce(sum(ec.subtotal), 0) as total,
  o.criado_em,
  o.bdi
from public.orcamentos o
left join public.etapas_calculadas ec on ec.orcamento_id = o.id
group by o.id;

-- T26: duplicar orçamento (RN-22)
-- Cria um novo orçamento na mesma obra, com o mesmo BDI e cópia de todas as etapas e itens,
-- na mesma ordem. Roda com as permissões de quem chama (security invoker), então a RLS vale:
-- ninguém consegue duplicar orçamento de outro usuário.
create or replace function public.duplicar_orcamento(p_orcamento_id bigint, p_nome text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_orig       public.orcamentos%rowtype;
  v_novo       bigint;
  v_etapa      record;
  v_item       record;
  v_nova_etapa bigint;
begin
  if p_nome is null or btrim(p_nome) = '' then
    raise exception 'Informe o nome do orçamento';
  end if;

  select * into v_orig from public.orcamentos where id = p_orcamento_id;
  if not found then
    raise exception 'Orçamento não encontrado';
  end if;

  insert into public.orcamentos (obra_id, nome, bdi)
  values (v_orig.obra_id, btrim(p_nome), v_orig.bdi)
  returning id into v_novo;

  for v_etapa in
    select * from public.etapas where orcamento_id = p_orcamento_id order by criado_em, id
  loop
    insert into public.etapas (orcamento_id, nome)
    values (v_novo, v_etapa.nome)
    returning id into v_nova_etapa;

    for v_item in
      select * from public.itens where etapa_id = v_etapa.id order by criado_em, id
    loop
      insert into public.itens (etapa_id, fonte, data_base, codigo, descricao, unidade,
                                quantidade, preco_unitario, memoria_calculo)
      values (v_nova_etapa, v_item.fonte, v_item.data_base, v_item.codigo, v_item.descricao,
              v_item.unidade, v_item.quantidade, v_item.preco_unitario, v_item.memoria_calculo);
    end loop;
  end loop;

  return v_novo;
end;
$$;

revoke execute on function public.duplicar_orcamento(bigint, text) from public, anon;
grant  execute on function public.duplicar_orcamento(bigint, text) to authenticated;


-- T28: base SINAPI de Goiás (RN-24 e RN-25)

-- 1) Busca sem acento ("execucao" acha "EXECUÇÃO")
create extension if not exists unaccent with schema extensions;

-- 2) Tabela com as composições do mês mais recente (só leitura para os usuários)
create table if not exists public.sinapi_composicoes (
  codigo               text primary key,
  descricao            text not null,
  unidade              text not null,
  grupo                text,
  preco_nao_desonerado numeric(14,2),
  preco_desonerado     numeric(14,2),
  data_base            text not null check (data_base ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  uf                   text not null default 'GO'
);
alter table public.sinapi_composicoes enable row level security;
drop policy if exists sinapi_ver on public.sinapi_composicoes;
create policy sinapi_ver on public.sinapi_composicoes for select to authenticated using (true);
revoke all on public.sinapi_composicoes from anon, authenticated;
grant select on public.sinapi_composicoes to authenticated;
grant select on public.sinapi_composicoes to service_role;

-- 3) Regime de encargos do orçamento; orçamentos existentes ficam como não desonerado
alter table public.orcamentos
  add column if not exists regime text not null default 'nao_desonerado'
  constraint orcamentos_regime_valido check (regime in ('nao_desonerado', 'desonerado'));

create or replace view public.orcamentos_calculados with (security_invoker = true) as
select
  o.id,
  o.obra_id,
  o.nome,
  coalesce(sum(ec.subtotal), 0) as total,
  o.criado_em,
  o.bdi,
  o.regime
from public.orcamentos o
left join public.etapas_calculadas ec on ec.orcamento_id = o.id
group by o.id;

-- 4) Duplicar passa a copiar também o regime
create or replace function public.duplicar_orcamento(p_orcamento_id bigint, p_nome text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_orig       public.orcamentos%rowtype;
  v_novo       bigint;
  v_etapa      record;
  v_item       record;
  v_nova_etapa bigint;
begin
  if p_nome is null or btrim(p_nome) = '' then
    raise exception 'Informe o nome do orçamento';
  end if;

  select * into v_orig from public.orcamentos where id = p_orcamento_id;
  if not found then
    raise exception 'Orçamento não encontrado';
  end if;

  insert into public.orcamentos (obra_id, nome, bdi, regime)
  values (v_orig.obra_id, btrim(p_nome), v_orig.bdi, v_orig.regime)
  returning id into v_novo;

  for v_etapa in
    select * from public.etapas where orcamento_id = p_orcamento_id order by criado_em, id
  loop
    insert into public.etapas (orcamento_id, nome)
    values (v_novo, v_etapa.nome)
    returning id into v_nova_etapa;

    for v_item in
      select * from public.itens where etapa_id = v_etapa.id order by criado_em, id
    loop
      insert into public.itens (etapa_id, fonte, data_base, codigo, descricao, unidade,
                                quantidade, preco_unitario, memoria_calculo)
      values (v_nova_etapa, v_item.fonte, v_item.data_base, v_item.codigo, v_item.descricao,
              v_item.unidade, v_item.quantidade, v_item.preco_unitario, v_item.memoria_calculo);
    end loop;
  end loop;

  return v_novo;
end;
$$;

-- 5) Busca por código (início) ou por palavras da descrição (todas, em qualquer ordem, sem acento)
create or replace function public.buscar_sinapi(p_termo text)
returns setof public.sinapi_composicoes
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select s.*
  from public.sinapi_composicoes s
  where case
    when btrim(p_termo) ~ '^[0-9]+$' then s.codigo like btrim(p_termo) || '%'
    else not exists (
      select 1
      from regexp_split_to_table(lower(unaccent(btrim(p_termo))), '\s+') as palavra
      where palavra <> ''
        and lower(unaccent(s.descricao)) not like '%' || palavra || '%'
    )
  end
  order by length(s.codigo), s.codigo
  limit 30;
$$;
revoke execute on function public.buscar_sinapi(text) from public, anon;
grant  execute on function public.buscar_sinapi(text) to authenticated;

-- 6) Importação do mês (troca a base inteira de uma vez). Só o administrador (service_role) pode chamar.
create or replace function public.sinapi_importar(p_dados jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer;
  v_meses integer;
begin
  v_qtd := jsonb_array_length(p_dados);
  if v_qtd < 5000 then
    raise exception 'Importação recusada: só % composições (esperado mais de 5.000)', v_qtd;
  end if;

  select count(distinct x->>'data_base') into v_meses from jsonb_array_elements(p_dados) x;
  if v_meses <> 1 then
    raise exception 'Importação recusada: o arquivo mistura % datas-base', v_meses;
  end if;

  delete from public.sinapi_composicoes where true;
  insert into public.sinapi_composicoes
    (codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
  select codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text, grupo text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.sinapi_importar(jsonb) from public, anon, authenticated;
grant  execute on function public.sinapi_importar(jsonb) to service_role;

-- ===== Fase C (T31–T33), spec v1.1 =====
-- ============================================================
-- Fase C (spec v1.1): Curva ABC, comparativo de regimes e atualização de preços SINAPI
-- Rodar uma vez no SQL Editor do Supabase. Nada aqui grava totais: tudo é calculado (RN-07).
-- ============================================================

-- T31 — Curva ABC (RN-28)
-- Agrupa o mesmo serviço (fonte + código) de etapas diferentes; itens sem código ficam sozinhos.
-- Classe pela soma dos grupos ANTERIORES: < 80% → A; < 95% → B; senão → C.
create or replace function public.curva_abc(p_orcamento_id bigint)
returns table (
  posicao integer, fonte text, codigo text, descricao text, unidade text,
  quantidade numeric, total numeric, percentual numeric, acumulado numeric, classe text
)
language sql
stable
security invoker
set search_path = public
as $$
  with grupos as (
    select
      min(ic.fonte)      as fonte,
      min(ic.codigo)     as codigo,
      min(ic.descricao)  as descricao,
      min(ic.unidade)    as unidade,
      sum(ic.quantidade) as quantidade,
      sum(ic.total)      as total
    from public.itens_calculados ic
    where ic.orcamento_id = p_orcamento_id
    group by case when nullif(btrim(ic.codigo), '') is null
                  then 'item:' || ic.id
                  else 'cod:' || upper(btrim(ic.fonte)) || '|' || btrim(ic.codigo) end
  ),
  ordenados as (
    select g.*,
           row_number() over (order by g.total desc, g.descricao) as pos,
           sum(g.total) over () as total_geral
    from grupos g
  ),
  acumulados as (
    select o.*,
           sum(o.total) over (order by o.pos) as soma_ate_aqui
    from ordenados o
  )
  select
    a.pos::integer,
    a.fonte, a.codigo, a.descricao, a.unidade, a.quantidade, a.total,
    round(a.total * 100 / nullif(a.total_geral, 0), 2),
    round(a.soma_ate_aqui * 100 / nullif(a.total_geral, 0), 2),
    case
      when (a.soma_ate_aqui - a.total) * 100 / nullif(a.total_geral, 0) < 80 then 'A'
      when (a.soma_ate_aqui - a.total) * 100 / nullif(a.total_geral, 0) < 95 then 'B'
      else 'C'
    end
  from acumulados a
  order by a.pos;
$$;
revoke execute on function public.curva_abc(bigint) from public, anon;
grant  execute on function public.curva_abc(bigint) to authenticated;

-- T32 — Comparativo de regimes (RN-29)
-- Itens SINAPI encontrados na base usam o preço atual de cada regime; os demais mantêm o próprio preço.
-- Mesmas contas da planilha: ARRED(preço × (1 + BDI/100); 2) e ARRED(quantidade × preço c/ BDI; 2).
create or replace function public.comparar_regimes(
  p_orcamento_id bigint, p_bdi_nao_desonerado numeric, p_bdi_desonerado numeric)
returns table (
  total_nao_desonerado numeric, total_desonerado numeric, diferenca numeric,
  data_base text, itens_comparados integer, itens_nao_comparados text[]
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_bdi_nao_desonerado is null or p_bdi_desonerado is null then
    raise exception 'Informe o BDI dos dois regimes';
  end if;
  if p_bdi_nao_desonerado < 0 or p_bdi_desonerado < 0 then
    raise exception 'O BDI não pode ser negativo';
  end if;
  if p_bdi_nao_desonerado <> round(p_bdi_nao_desonerado, 2) or p_bdi_desonerado <> round(p_bdi_desonerado, 2) then
    raise exception 'O BDI deve ter no máximo 2 casas decimais';
  end if;
  if not exists (select 1 from public.orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado';
  end if;

  -- diferenca = desonerado − não desonerado (negativo: o desonerado sai mais barato)
  return query
  with precos as (
    select
      ic.numero_etapa, ic.numero_item, ic.numero, ic.quantidade,
      (s.codigo is not null and s.preco_nao_desonerado is not null and s.preco_desonerado is not null) as achou,
      coalesce(s.preco_nao_desonerado, ic.preco_unitario) as preco_nd,
      coalesce(s.preco_desonerado,     ic.preco_unitario) as preco_d
    from public.itens_calculados ic
    left join public.sinapi_composicoes s
      on upper(btrim(ic.fonte)) = 'SINAPI'
     and s.codigo = btrim(ic.codigo)
     and s.preco_nao_desonerado is not null
     and s.preco_desonerado is not null
    where ic.orcamento_id = p_orcamento_id
  )
  ,
  totais as (
    select
      coalesce(sum(round(p.quantidade * round(p.preco_nd * (1 + p_bdi_nao_desonerado / 100), 2), 2)), 0) as t_nd,
      coalesce(sum(round(p.quantidade * round(p.preco_d  * (1 + p_bdi_desonerado     / 100), 2), 2)), 0) as t_d,
      (count(*) filter (where p.achou))::integer as comparados,
      coalesce(array_agg(p.numero order by p.numero_etapa, p.numero_item) filter (where not p.achou), '{}') as fora
    from precos p
  )
  select t.t_nd, t.t_d, t.t_d - t.t_nd,
         (select min(sc.data_base) from public.sinapi_composicoes sc),
         t.comparados, t.fora
  from totais t;
end;
$$;
revoke execute on function public.comparar_regimes(bigint, numeric, numeric) from public, anon;
grant  execute on function public.comparar_regimes(bigint, numeric, numeric) to authenticated;

-- T33 — Atualizar preços para a base SINAPI atual (RN-30)
-- 1) Prévia: o que vai mudar, sem gravar nada.
create or replace function public.previa_atualizacao_sinapi(p_orcamento_id bigint)
returns table (
  item_id bigint, numero text, codigo text, descricao text,
  preco_atual numeric, data_base_atual text,
  preco_novo numeric, data_base_nova text, situacao text
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    ic.id, ic.numero, ic.codigo, ic.descricao,
    ic.preco_unitario, ic.data_base,
    case o.regime when 'desonerado' then s.preco_desonerado else s.preco_nao_desonerado end,
    s.data_base,
    case
      when s.codigo is null then 'Código não encontrado na base'
      when (case o.regime when 'desonerado' then s.preco_desonerado else s.preco_nao_desonerado end) is null
        then 'Sem preço na base'
      when (case o.regime when 'desonerado' then s.preco_desonerado else s.preco_nao_desonerado end) = ic.preco_unitario
           and s.data_base = ic.data_base then 'Já atualizado'
      else 'Será atualizado'
    end
  from public.itens_calculados ic
  join public.orcamentos o on o.id = ic.orcamento_id
  left join public.sinapi_composicoes s on s.codigo = btrim(ic.codigo)
  where ic.orcamento_id = p_orcamento_id
    and upper(btrim(ic.fonte)) = 'SINAPI'
  order by ic.numero_etapa, ic.numero_item;
$$;
revoke execute on function public.previa_atualizacao_sinapi(bigint) from public, anon;
grant  execute on function public.previa_atualizacao_sinapi(bigint) to authenticated;

-- 2) Aplicar: grava preço e data-base nos itens "Será atualizado". Devolve quantos itens mudaram.
create or replace function public.atualizar_precos_sinapi(p_orcamento_id bigint)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_qtd integer;
begin
  if not exists (select 1 from public.orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado';
  end if;

  update public.itens i
     set preco_unitario = p.preco_novo,
         data_base      = p.data_base_nova
    from public.previa_atualizacao_sinapi(p_orcamento_id) p
   where p.item_id = i.id
     and p.situacao = 'Será atualizado';
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;
revoke execute on function public.atualizar_precos_sinapi(bigint) from public, anon;
grant  execute on function public.atualizar_precos_sinapi(bigint) to authenticated;



-- ===== T34 a T36, spec v1.2 =====
-- ============================================================
-- T34 a T36 (spec v1.2): excluir obra/orçamento vazios e dados do responsável técnico
-- Rodar uma vez no SQL Editor do Supabase.
-- ============================================================

-- T34 — Excluir obra e orçamento VAZIOS (RN-31)
-- A permissão de DELETE é só para o dono (RLS). Quem impede apagar obra/orçamento com conteúdo
-- é a trava que já existe nas chaves estrangeiras (ON DELETE RESTRICT): orçamento com etapa
-- e obra com orçamento são recusados pelo próprio banco.
create policy "obras_excluir" on public.obras for delete to authenticated
  using (usuario_id = (select auth.uid()));
create policy "orcamentos_excluir" on public.orcamentos for delete to authenticated
  using (exists (select 1 from public.obras o
                 where o.id = orcamentos.obra_id and o.usuario_id = (select auth.uid())));
grant delete on public.obras, public.orcamentos to authenticated;

-- T35 — Dados do responsável técnico no orçamento (RN-32). Opcionais.
alter table public.orcamentos
  add column if not exists responsavel_tecnico   text,
  add column if not exists registro_profissional text,
  add column if not exists orgao                 text;

-- Duplicar passa a copiar também os dados do responsável
create or replace function public.duplicar_orcamento(p_orcamento_id bigint, p_nome text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_orig       public.orcamentos%rowtype;
  v_novo       bigint;
  v_etapa      record;
  v_item       record;
  v_nova_etapa bigint;
begin
  if p_nome is null or btrim(p_nome) = '' then
    raise exception 'Informe o nome do orçamento';
  end if;

  select * into v_orig from public.orcamentos where id = p_orcamento_id;
  if not found then
    raise exception 'Orçamento não encontrado';
  end if;

  insert into public.orcamentos (obra_id, nome, bdi, regime,
                                 responsavel_tecnico, registro_profissional, orgao)
  values (v_orig.obra_id, btrim(p_nome), v_orig.bdi, v_orig.regime,
          v_orig.responsavel_tecnico, v_orig.registro_profissional, v_orig.orgao)
  returning id into v_novo;

  for v_etapa in
    select * from public.etapas where orcamento_id = p_orcamento_id order by criado_em, id
  loop
    insert into public.etapas (orcamento_id, nome)
    values (v_novo, v_etapa.nome)
    returning id into v_nova_etapa;

    for v_item in
      select * from public.itens where etapa_id = v_etapa.id order by criado_em, id
    loop
      insert into public.itens (etapa_id, fonte, data_base, codigo, descricao, unidade,
                                quantidade, preco_unitario, memoria_calculo)
      values (v_nova_etapa, v_item.fonte, v_item.data_base, v_item.codigo, v_item.descricao,
              v_item.unidade, v_item.quantidade, v_item.preco_unitario, v_item.memoria_calculo);
    end loop;
  end loop;

  return v_novo;
end;
$$;


-- ===== T38, spec v1.4 =====
-- ============================================================
-- T38 (spec v1.4, RN-24): tabela única de referência (SINAPI + GOINFRA)
-- Rodar UMA vez no SQL Editor do Supabase. É tudo ou nada: se algo falhar, o banco volta a como estava.
-- O sistema publicado continua funcionando sem mudança: "sinapi_composicoes" passa a ser uma view
-- (consulta salva) que mostra só o SINAPI da tabela nova.
-- ============================================================
begin;

-- 1) Tabela nova: a chave é fonte + código, então códigos iguais de fontes diferentes não se misturam.
create table public.composicoes_referencia (
  fonte                text not null check (fonte in ('SINAPI', 'GOINFRA')),
  codigo               text not null check (btrim(codigo) <> ''),
  descricao            text not null,
  unidade              text not null,
  grupo                text,
  preco_nao_desonerado numeric(14,2),
  preco_desonerado     numeric(14,2),
  data_base            text not null check (data_base ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  primary key (fonte, codigo)
);

-- 2) Usuário logado só consulta; ninguém altera pela tela (CA-12.6).
alter table public.composicoes_referencia enable row level security;
create policy referencia_ver on public.composicoes_referencia for select to authenticated using (true);
revoke all on public.composicoes_referencia from anon, authenticated;
grant select on public.composicoes_referencia to authenticated, service_role;

-- 3) Copia o SINAPI que já está no banco.
insert into public.composicoes_referencia
  (fonte, codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
select 'SINAPI', codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base
from public.sinapi_composicoes;

-- 4) Confere a cópia, linha por linha. Se houver qualquer diferença, cancela tudo.
do $$
begin
  if exists (
    (select codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base
       from public.sinapi_composicoes
     except
     select codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base
       from public.composicoes_referencia where fonte = 'SINAPI')
  ) or (select count(*) from public.sinapi_composicoes)
       <> (select count(*) from public.composicoes_referencia where fonte = 'SINAPI') then
    raise exception 'T38 cancelada: a cópia do SINAPI ficou diferente do original';
  end if;
end;
$$;

-- 5) A tabela antiga vira cópia de segurança, sem acesso pela tela. Será apagada na T40.
drop function public.buscar_sinapi(text);
alter table public.sinapi_composicoes rename to sinapi_composicoes_antiga;
revoke all on public.sinapi_composicoes_antiga from anon, authenticated, service_role;

-- 6) No lugar dela, uma view com o mesmo nome e as mesmas colunas, só de leitura.
create view public.sinapi_composicoes with (security_invoker = true) as
select codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base,
       'GO'::text as uf
from public.composicoes_referencia
where fonte = 'SINAPI';
revoke all on public.sinapi_composicoes from anon, authenticated, service_role;
grant select on public.sinapi_composicoes to authenticated, service_role;

-- 7) Recria a busca atual, igual à da T29 (só passa a ler da view).
create function public.buscar_sinapi(p_termo text)
returns setof public.sinapi_composicoes
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select s.*
  from public.sinapi_composicoes s
  where case
    when btrim(p_termo) ~ '^[0-9]+$' then s.codigo like btrim(p_termo) || '%'
    else not exists (
      select 1
      from regexp_split_to_table(lower(unaccent(btrim(p_termo))), '\s+') as palavra
      where palavra <> ''
        and lower(unaccent(s.descricao)) not like '%' || palavra || '%'
    )
  end
  order by length(s.codigo), s.codigo
  limit 30;
$$;
revoke execute on function public.buscar_sinapi(text) from public, anon;
grant  execute on function public.buscar_sinapi(text) to authenticated;

-- 8) A importação mensal do SINAPI (T30) passa a gravar na tabela nova e troca só o SINAPI.
create or replace function public.sinapi_importar(p_dados jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer;
  v_meses integer;
begin
  v_qtd := jsonb_array_length(p_dados);
  if v_qtd < 5000 then
    raise exception 'Importação recusada: só % composições (esperado mais de 5.000)', v_qtd;
  end if;

  select count(distinct x->>'data_base') into v_meses from jsonb_array_elements(p_dados) x;
  if v_meses <> 1 then
    raise exception 'Importação recusada: o arquivo mistura % datas-base', v_meses;
  end if;

  delete from public.composicoes_referencia where fonte = 'SINAPI';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
  select 'SINAPI', codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text, grupo text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.sinapi_importar(jsonb) from public, anon, authenticated;
grant  execute on function public.sinapi_importar(jsonb) to service_role;

commit;

-- 9) Conferência (CA-17.1): deve mostrar SINAPI | 11/2026 | 10757 | 1008.16 | 991.48
select fonte, data_base, count(*) as composicoes,
       max(preco_nao_desonerado) filter (where codigo = '94990') as preco_94990_nao_desonerado,
       max(preco_desonerado)     filter (where codigo = '94990') as preco_94990_desonerado
from public.composicoes_referencia
group by fonte, data_base;


-- ===== T39, spec v1.4 =====
-- ============================================================
-- T39 (spec v1.4, RN-35): função que recebe a importação da GOINFRA
-- Rodar no SQL Editor do Supabase. Só cria a função; não altera nenhum dado.
-- Troca a GOINFRA inteira de uma vez e não toca no SINAPI. Só o administrador (service_role) pode chamar.
-- ============================================================
create or replace function public.goinfra_importar(p_dados jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer;
  v_nova  text;
  v_atual text;
begin
  v_qtd := jsonb_array_length(p_dados);
  if v_qtd is null or v_qtd < 1500 then
    raise exception 'Importação recusada: só % serviços (esperado pelo menos 1.500)', coalesce(v_qtd, 0);
  end if;

  if (select count(distinct x->>'data_base') from jsonb_array_elements(p_dados) x) <> 1 then
    raise exception 'Importação recusada: os dados precisam ter uma única data-base';
  end if;

  if exists (select 1 from jsonb_array_elements(p_dados) x
             where coalesce(btrim(x->>'descricao'), '') = ''
                or coalesce(btrim(x->>'unidade'), '') = ''
                or coalesce((x->>'preco_nao_desonerado')::numeric, 0) <= 0
                or coalesce((x->>'preco_desonerado')::numeric, 0) <= 0) then
    raise exception 'Importação recusada: há serviço sem descrição, unidade ou preço';
  end if;

  -- Mês novo não pode ser anterior ao da base atual (compara AAAAMM)
  v_nova := p_dados->0->>'data_base';
  select max(data_base) into v_atual from public.composicoes_referencia where fonte = 'GOINFRA';
  if v_atual is not null and right(v_nova, 4) || left(v_nova, 2) < right(v_atual, 4) || left(v_atual, 2) then
    raise exception 'Importação recusada: o arquivo (%) é mais antigo que a base atual (%)', v_nova, v_atual;
  end if;

  delete from public.composicoes_referencia where fonte = 'GOINFRA';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base)
  select 'GOINFRA', codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.goinfra_importar(jsonb) from public, anon, authenticated;
grant  execute on function public.goinfra_importar(jsonb) to service_role;


-- ===== T40, spec v1.4 =====
-- ============================================================
-- T40 (spec v1.4; RN-26, RN-29 e RN-30): busca, comparativo e atualização com SINAPI e GOINFRA
-- Rodar no SQL Editor do Supabase ANTES de publicar o site novo.
-- Só cria/atualiza funções; não altera nenhum dado. O site atual continua funcionando.
-- ============================================================
begin;

-- 1) Busca nas duas fontes (RN-26): até 30 resultados de CADA fonte, SINAPI primeiro.
create or replace function public.buscar_referencia(p_termo text)
returns setof public.composicoes_referencia
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with achados as (
    select r.fonte, r.codigo,
           row_number() over (partition by r.fonte order by length(r.codigo), r.codigo) as posicao
    from public.composicoes_referencia r
    where case
      when btrim(p_termo) ~ '^[0-9]+$' then r.codigo like btrim(p_termo) || '%'
      else not exists (
        select 1
        from regexp_split_to_table(lower(unaccent(btrim(p_termo))), '\s+') as palavra
        where palavra <> ''
          and lower(unaccent(r.descricao)) not like '%' || palavra || '%'
      )
    end
  )
  select r.*
  from achados a
  join public.composicoes_referencia r on r.fonte = a.fonte and r.codigo = a.codigo
  where a.posicao <= 30
  order by case r.fonte when 'SINAPI' then 1 else 2 end, a.posicao;
$$;
revoke execute on function public.buscar_referencia(text) from public, anon;
grant  execute on function public.buscar_referencia(text) to authenticated;

-- 2) Comparativo de regimes (RN-29): cada item usa o preço atual da própria fonte.
--    data_base passa a trazer as fontes comparadas, ex.: "SINAPI 11/2026 · GOINFRA 08/2026".
create or replace function public.comparar_regimes(
  p_orcamento_id bigint, p_bdi_nao_desonerado numeric, p_bdi_desonerado numeric)
returns table (
  total_nao_desonerado numeric, total_desonerado numeric, diferenca numeric,
  data_base text, itens_comparados integer, itens_nao_comparados text[]
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_bdi_nao_desonerado is null or p_bdi_desonerado is null then
    raise exception 'Informe o BDI dos dois regimes';
  end if;
  if p_bdi_nao_desonerado < 0 or p_bdi_desonerado < 0 then
    raise exception 'O BDI não pode ser negativo';
  end if;
  if p_bdi_nao_desonerado <> round(p_bdi_nao_desonerado, 2) or p_bdi_desonerado <> round(p_bdi_desonerado, 2) then
    raise exception 'O BDI deve ter no máximo 2 casas decimais';
  end if;
  if not exists (select 1 from public.orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado';
  end if;

  -- diferenca = desonerado − não desonerado (negativo: o desonerado sai mais barato)
  return query
  with precos as (
    select
      ic.numero_etapa, ic.numero_item, ic.numero, ic.quantidade,
      r.fonte as fonte_base, r.data_base as data_da_base,
      (r.codigo is not null) as achou,
      coalesce(r.preco_nao_desonerado, ic.preco_unitario) as preco_nd,
      coalesce(r.preco_desonerado,     ic.preco_unitario) as preco_d
    from public.itens_calculados ic
    left join public.composicoes_referencia r
      on r.fonte = upper(btrim(ic.fonte))
     and r.codigo = btrim(ic.codigo)
     and r.preco_nao_desonerado is not null
     and r.preco_desonerado is not null
    where ic.orcamento_id = p_orcamento_id
  ),
  totais as (
    select
      coalesce(sum(round(p.quantidade * round(p.preco_nd * (1 + p_bdi_nao_desonerado / 100), 2), 2)), 0) as t_nd,
      coalesce(sum(round(p.quantidade * round(p.preco_d  * (1 + p_bdi_desonerado     / 100), 2), 2)), 0) as t_d,
      (count(*) filter (where p.achou))::integer as comparados,
      coalesce(array_agg(p.numero order by p.numero_etapa, p.numero_item) filter (where not p.achou), '{}') as fora
    from precos p
  ),
  bases as (
    select string_agg(b.fonte_base || ' ' || b.data_da_base, ' · '
                      order by case b.fonte_base when 'SINAPI' then 1 else 2 end) as texto
    from (select distinct p.fonte_base, p.data_da_base from precos p where p.achou) b
  )
  select t.t_nd, t.t_d, t.t_d - t.t_nd, bases.texto, t.comparados, t.fora
  from totais t cross join bases;
end;
$$;
revoke execute on function public.comparar_regimes(bigint, numeric, numeric) from public, anon;
grant  execute on function public.comparar_regimes(bigint, numeric, numeric) to authenticated;

-- 3) Prévia da atualização (RN-30): itens SINAPI e GOINFRA, cada um pela própria fonte. Não grava nada.
create or replace function public.previa_atualizacao(p_orcamento_id bigint)
returns table (
  item_id bigint, numero text, fonte text, codigo text, descricao text,
  preco_atual numeric, data_base_atual text,
  preco_novo numeric, data_base_nova text, situacao text
)
language sql
stable
security invoker
set search_path = public
as $$
  with base as (
    select
      ic.id, ic.numero, upper(btrim(ic.fonte)) as fonte, ic.codigo, ic.descricao,
      ic.preco_unitario, ic.data_base, ic.numero_etapa, ic.numero_item,
      r.codigo as codigo_base, r.data_base as data_base_nova,
      case o.regime when 'desonerado' then r.preco_desonerado else r.preco_nao_desonerado end as preco_novo
    from public.itens_calculados ic
    join public.orcamentos o on o.id = ic.orcamento_id
    left join public.composicoes_referencia r
      on r.fonte = upper(btrim(ic.fonte)) and r.codigo = btrim(ic.codigo)
    where ic.orcamento_id = p_orcamento_id
      and upper(btrim(ic.fonte)) in ('SINAPI', 'GOINFRA')
  )
  select
    b.id, b.numero, b.fonte, b.codigo, b.descricao, b.preco_unitario, b.data_base,
    b.preco_novo, b.data_base_nova,
    case
      when b.codigo_base is null then 'Código não encontrado na base'
      when b.preco_novo is null then 'Sem preço na base'
      when b.preco_novo = b.preco_unitario and b.data_base_nova = b.data_base then 'Já atualizado'
      else 'Será atualizado'
    end
  from base b
  order by b.numero_etapa, b.numero_item;
$$;
revoke execute on function public.previa_atualizacao(bigint) from public, anon;
grant  execute on function public.previa_atualizacao(bigint) to authenticated;

-- 4) Aplicar: grava preço e data-base só nos itens "Será atualizado". Devolve quantos mudaram.
create or replace function public.atualizar_precos(p_orcamento_id bigint)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_qtd integer;
begin
  if not exists (select 1 from public.orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado';
  end if;

  update public.itens i
     set preco_unitario = p.preco_novo,
         data_base      = p.data_base_nova
    from public.previa_atualizacao(p_orcamento_id) p
   where p.item_id = i.id
     and p.situacao = 'Será atualizado';
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;
revoke execute on function public.atualizar_precos(bigint) from public, anon;
grant  execute on function public.atualizar_precos(bigint) to authenticated;

commit;

-- Conferência (CA-17.1 e CA-17.2): GOINFRA | 08/2026 | 1955 e SINAPI | 11/2026 | 10757
select fonte, data_base, count(*) as composicoes
from public.composicoes_referencia group by fonte, data_base order by fonte;


-- ===== T40 (limpeza), spec v1.4 =====
-- ============================================================
-- T40, parte final: apaga o que ficou sem uso depois da tabela única.
-- Rodar só DEPOIS de publicar o site novo e de os testes da T40 passarem.
-- Apaga a cópia de segurança do SINAPI feita na T38. A tabela em uso (composicoes_referencia) não é tocada.
-- ============================================================
begin;
drop function if exists public.atualizar_precos_sinapi(bigint);
drop function if exists public.previa_atualizacao_sinapi(bigint);
drop function if exists public.buscar_sinapi(text);
drop view     if exists public.sinapi_composicoes;
drop table    if exists public.sinapi_composicoes_antiga;
commit;


-- ===== T41, spec v1.5 =====
-- ============================================================
-- T41 (spec v1.5, RN-43): composição publicada com custo 0,00 passa a ser "sem preço"
-- Rodar no SQL Editor do Supabase. É tudo ou nada: se algo falhar, o banco volta a como estava.
-- Não altera orçamentos: só a base de referência.
-- ============================================================
begin;

-- 1) Corrige a base atual: 0,00 vira "sem preço" (vazio).
update public.composicoes_referencia
   set preco_nao_desonerado = nullif(preco_nao_desonerado, 0),
       preco_desonerado     = nullif(preco_desonerado, 0)
 where preco_nao_desonerado = 0 or preco_desonerado = 0;

-- 2) O banco passa a recusar preço zero ou negativo na base.
alter table public.composicoes_referencia
  add constraint referencia_precos_positivos
  check (preco_nao_desonerado > 0 and preco_desonerado > 0);

-- 3) A importação mensal do SINAPI também converte 0,00 em "sem preço".
create or replace function public.sinapi_importar(p_dados jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer;
  v_meses integer;
begin
  v_qtd := jsonb_array_length(p_dados);
  if v_qtd < 5000 then
    raise exception 'Importação recusada: só % composições (esperado mais de 5.000)', v_qtd;
  end if;

  select count(distinct x->>'data_base') into v_meses from jsonb_array_elements(p_dados) x;
  if v_meses <> 1 then
    raise exception 'Importação recusada: o arquivo mistura % datas-base', v_meses;
  end if;

  delete from public.composicoes_referencia where fonte = 'SINAPI';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
  select 'SINAPI', codigo, descricao, unidade, grupo,
         nullif(preco_nao_desonerado, 0), nullif(preco_desonerado, 0), data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text, grupo text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.sinapi_importar(jsonb) from public, anon, authenticated;
grant  execute on function public.sinapi_importar(jsonb) to service_role;

commit;

-- Conferência (CA-18.9): GOINFRA | 1955 | 0 e SINAPI | 10757 | 2208
select fonte, count(*) as composicoes,
       count(*) filter (where preco_nao_desonerado is null or preco_desonerado is null) as sem_preco
from public.composicoes_referencia group by fonte order by fonte;


-- ===== T42, spec v1.5 =====
-- ============================================================
-- T42 (spec v1.5, RN-36): base de insumos do SINAPI e da GOINFRA
-- Rodar UMA vez no SQL Editor do Supabase. É tudo ou nada: se algo falhar, o banco volta a como estava.
-- Cria a tabela vazia; quem a preenche é a importação pelo GitHub.
-- ============================================================
begin;

-- 1) Tabela de insumos. SINAPI-SP = insumo do SINAPI sem preço em Goiás, com o preço de São Paulo.
create table public.insumos_referencia (
  fonte                text not null check (fonte in ('SINAPI', 'SINAPI-SP', 'GOINFRA')),
  codigo               text not null check (btrim(codigo) <> ''),
  descricao            text not null check (btrim(descricao) <> ''),
  unidade              text not null check (btrim(unidade) <> ''),
  classificacao        text not null,
  preco_nao_desonerado numeric(14,2) not null check (preco_nao_desonerado > 0),
  preco_desonerado     numeric(14,2) not null check (preco_desonerado > 0),
  data_base            text not null check (data_base ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  primary key (fonte, codigo)
);

-- 2) Usuário logado só consulta; ninguém altera pela tela.
alter table public.insumos_referencia enable row level security;
create policy insumos_ver on public.insumos_referencia for select to authenticated using (true);
revoke all on public.insumos_referencia from anon, authenticated;
grant select on public.insumos_referencia to authenticated, service_role;

-- 3) Importações: agora recebem composições E insumos, e trocam os dois juntos.
--    Se qualquer parte falhar, nada muda.
drop function public.sinapi_importar(jsonb);
create function public.sinapi_importar(p_dados jsonb, p_insumos jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd integer := coalesce(jsonb_array_length(p_dados), 0);
  v_ins integer := coalesce(jsonb_array_length(p_insumos), 0);
begin
  if v_qtd < 5000 then
    raise exception 'Importação recusada: só % composições (esperado mais de 5.000)', v_qtd;
  end if;
  if v_ins < 3000 then
    raise exception 'Importação recusada: só % insumos (esperado mais de 3.000)', v_ins;
  end if;
  if (select count(distinct x->>'data_base') from jsonb_array_elements(p_dados || p_insumos) x) <> 1 then
    raise exception 'Importação recusada: os dados precisam ter uma única data-base';
  end if;

  delete from public.composicoes_referencia where fonte = 'SINAPI';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
  select 'SINAPI', codigo, descricao, unidade, grupo,
         nullif(preco_nao_desonerado, 0), nullif(preco_desonerado, 0), data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text, grupo text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.insumos_referencia where fonte in ('SINAPI', 'SINAPI-SP');
  insert into public.insumos_referencia
    (fonte, codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base)
  select case when preco_sp then 'SINAPI-SP' else 'SINAPI' end,
         codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_insumos) as t(
    preco_sp boolean, codigo text, descricao text, unidade text, classificacao text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.sinapi_importar(jsonb, jsonb) from public, anon, authenticated;
grant  execute on function public.sinapi_importar(jsonb, jsonb) to service_role;

drop function public.goinfra_importar(jsonb);
create function public.goinfra_importar(p_dados jsonb, p_insumos jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer := coalesce(jsonb_array_length(p_dados), 0);
  v_ins   integer := coalesce(jsonb_array_length(p_insumos), 0);
  v_nova  text;
  v_atual text;
begin
  if v_qtd < 1500 then
    raise exception 'Importação recusada: só % serviços (esperado pelo menos 1.500)', v_qtd;
  end if;
  if v_ins < 1000 then
    raise exception 'Importação recusada: só % insumos (esperado pelo menos 1.000)', v_ins;
  end if;
  if (select count(distinct x->>'data_base') from jsonb_array_elements(p_dados || p_insumos) x) <> 1 then
    raise exception 'Importação recusada: os dados precisam ter uma única data-base';
  end if;
  if exists (select 1 from jsonb_array_elements(p_dados) x
             where coalesce(btrim(x->>'descricao'), '') = ''
                or coalesce(btrim(x->>'unidade'), '') = ''
                or coalesce((x->>'preco_nao_desonerado')::numeric, 0) <= 0
                or coalesce((x->>'preco_desonerado')::numeric, 0) <= 0) then
    raise exception 'Importação recusada: há serviço sem descrição, unidade ou preço';
  end if;

  -- Mês novo não pode ser anterior ao da base atual (compara AAAAMM)
  v_nova := p_dados->0->>'data_base';
  select max(data_base) into v_atual from public.composicoes_referencia where fonte = 'GOINFRA';
  if v_atual is not null and right(v_nova, 4) || left(v_nova, 2) < right(v_atual, 4) || left(v_atual, 2) then
    raise exception 'Importação recusada: o arquivo (%) é mais antigo que a base atual (%)', v_nova, v_atual;
  end if;

  delete from public.composicoes_referencia where fonte = 'GOINFRA';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base)
  select 'GOINFRA', codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.insumos_referencia where fonte = 'GOINFRA';
  insert into public.insumos_referencia
    (fonte, codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base)
  select 'GOINFRA', codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_insumos) as t(
    codigo text, descricao text, unidade text, classificacao text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  return v_qtd;
end;
$$;
revoke execute on function public.goinfra_importar(jsonb, jsonb) from public, anon, authenticated;
grant  execute on function public.goinfra_importar(jsonb, jsonb) to service_role;

commit;



-- ===== T43, spec v1.5 =====
-- ============================================================
-- T43 (spec v1.5; RN-37, RN-38 e RN-39): composições próprias (CPU) no banco
-- Rodar UMA vez no SQL Editor do Supabase. É tudo ou nada: se algo falhar, o banco volta a como estava.
-- Só cria coisas novas; não altera orçamentos nem as bases de preço.
-- ============================================================
begin;

-- 1) A composição: código, descrição e unidade. Cada usuário tem as suas (RN-37).
create table public.composicoes_proprias (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null default auth.uid() references auth.users(id),
  codigo      text not null check (btrim(codigo) <> ''),
  descricao   text not null check (btrim(descricao) <> ''),
  unidade     text not null check (btrim(unidade) <> ''),
  criado_em   timestamptz not null default now()
);
-- Código único por usuário, sem diferenciar maiúsculas ("cpui003" = "CPUI003")
create unique index composicoes_proprias_codigo_unico
  on public.composicoes_proprias (usuario_id, upper(btrim(codigo)));

-- 2) Os itens da composição (RN-38). Excluir a composição exclui os itens dela.
--    origem: de onde veio o item. INSUMO e COMPOSICAO vêm das bases; DIGITADO é ORSE, SICRO, cotação...
--    Preço vazio = item copiado que ainda não tem preço (RN-42).
create table public.composicoes_proprias_itens (
  id                   bigint generated always as identity primary key,
  composicao_id        bigint not null references public.composicoes_proprias(id) on delete cascade,
  grupo                text not null check (grupo in ('EQUIPAMENTO', 'MAO DE OBRA', 'MATERIAL', 'SERVICO')),
  origem               text not null check (origem in ('INSUMO', 'COMPOSICAO', 'DIGITADO')),
  fonte                text not null check (btrim(fonte) <> ''),
  codigo               text,
  descricao            text not null check (btrim(descricao) <> ''),
  unidade              text not null check (btrim(unidade) <> ''),
  coeficiente          numeric not null check (coeficiente > 0),
  preco_nao_desonerado numeric check (preco_nao_desonerado > 0 and preco_nao_desonerado = round(preco_nao_desonerado, 2)),
  preco_desonerado     numeric check (preco_desonerado > 0 and preco_desonerado = round(preco_desonerado, 2)),
  data_base            text not null check (data_base ~ '^(0[1-9]|1[0-2])/[0-9]{4}$'),
  criado_em            timestamptz not null default now(),
  constraint item_da_base_tem_codigo check (origem = 'DIGITADO' or nullif(btrim(codigo), '') is not null)
);
create index composicoes_proprias_itens_composicao on public.composicoes_proprias_itens (composicao_id);

-- 3) Segurança: cada usuário só vê e altera as próprias composições (RN-10).
alter table public.composicoes_proprias       enable row level security;
alter table public.composicoes_proprias_itens enable row level security;
create policy "cpu_tudo" on public.composicoes_proprias for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));
create policy "cpu_itens_tudo" on public.composicoes_proprias_itens for all to authenticated
  using (exists (select 1 from public.composicoes_proprias c
                 where c.id = composicoes_proprias_itens.composicao_id and c.usuario_id = (select auth.uid())))
  with check (exists (select 1 from public.composicoes_proprias c
                      where c.id = composicoes_proprias_itens.composicao_id and c.usuario_id = (select auth.uid())));
revoke all on public.composicoes_proprias, public.composicoes_proprias_itens from anon, authenticated;
grant select, insert, update, delete on public.composicoes_proprias, public.composicoes_proprias_itens to authenticated;

-- 4) Cálculos (RN-39). Nada é gravado: tudo sai destas views.
-- Total do item = TRUNCAR(coeficiente × preço; 2), em cada regime
create view public.composicoes_proprias_itens_calculados with (security_invoker = true) as
select i.*,
       trunc(i.coeficiente * i.preco_nao_desonerado, 2) as total_nao_desonerado,
       trunc(i.coeficiente * i.preco_desonerado, 2)     as total_desonerado
from public.composicoes_proprias_itens i;

-- Subtotal de cada grupo
create view public.composicoes_proprias_grupos with (security_invoker = true) as
select composicao_id, grupo,
       sum(total_nao_desonerado) as subtotal_nao_desonerado,
       sum(total_desonerado)     as subtotal_desonerado
from public.composicoes_proprias_itens_calculados
group by composicao_id, grupo;

-- Custo da composição: soma de TODOS os itens. Fica vazio se não há itens ou se algum está sem preço.
-- data_base = a mais recente entre os itens (RN-40)
create view public.composicoes_proprias_calculadas with (security_invoker = true) as
select c.id, c.codigo, c.descricao, c.unidade, c.criado_em,
       count(i.id)::integer as qtd_itens,
       (count(i.id) filter (where i.total_nao_desonerado is null or i.total_desonerado is null))::integer as itens_sem_preco,
       case when bool_and(i.total_nao_desonerado is not null) then sum(i.total_nao_desonerado) end as custo_nao_desonerado,
       case when bool_and(i.total_desonerado is not null)     then sum(i.total_desonerado)     end as custo_desonerado,
       (array_agg(i.data_base order by right(i.data_base, 4) desc, left(i.data_base, 2) desc)
          filter (where i.id is not null))[1] as data_base
from public.composicoes_proprias c
left join public.composicoes_proprias_itens_calculados i on i.composicao_id = c.id
group by c.id;

revoke all on public.composicoes_proprias_itens_calculados, public.composicoes_proprias_grupos,
              public.composicoes_proprias_calculadas from anon, authenticated;
grant select on public.composicoes_proprias_itens_calculados, public.composicoes_proprias_grupos,
                public.composicoes_proprias_calculadas to authenticated;

commit;



-- ===== T44, spec v1.5 =====
-- ============================================================
-- T44 (spec v1.5; RN-37, RN-38 e RN-41): funções da tela "Minhas composições"
-- Rodar no SQL Editor do Supabase ANTES de publicar o site novo. Só cria funções; não altera nenhum dado.
-- ============================================================
begin;

-- 1) Busca de insumos e composições para montar a CPU (RN-38). Até 30 resultados de cada bloco.
--    Mão de obra: primeiro as composições "com encargos complementares". Equipamento: primeiro CHP e CHI.
--    Material: primeiro os insumos. Serviço: primeiro as composições.
create or replace function public.buscar_para_cpu(p_termo text, p_grupo text)
returns table (
  origem text, fonte text, codigo text, descricao text, unidade text,
  preco_nao_desonerado numeric, preco_desonerado numeric, data_base text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with tudo as (
    select 'COMPOSICAO' as origem, c.fonte, c.codigo, c.descricao, c.unidade,
           c.preco_nao_desonerado, c.preco_desonerado, c.data_base,
           case
             when p_grupo = 'MAO DE OBRA' and c.descricao ilike '%com encargos complementares%' then 0
             when p_grupo = 'EQUIPAMENTO' and upper(c.unidade) in ('CHP', 'CHI') then 0
             else 1
           end as prioridade
    from public.composicoes_referencia c
    union all
    select 'INSUMO', i.fonte, i.codigo, i.descricao, i.unidade,
           i.preco_nao_desonerado, i.preco_desonerado, i.data_base,
           case
             when p_grupo = 'MAO DE OBRA' and i.classificacao = 'MAO DE OBRA' then 0
             when p_grupo = 'EQUIPAMENTO' and i.classificacao like 'EQUIPAMENTO%' then 0
             when p_grupo = 'MATERIAL'    and i.classificacao = 'MATERIAL' then 0
             else 1
           end
    from public.insumos_referencia i
  ),
  achados as (
    select t.*,
           row_number() over (partition by t.origem, t.fonte
                              order by t.prioridade, length(t.codigo), t.codigo) as posicao
    from tudo t
    where case
      when btrim(p_termo) = '' then false
      when btrim(p_termo) ~ '^[0-9]+$' then t.codigo like btrim(p_termo) || '%'
      else upper(t.codigo) = upper(btrim(p_termo))
        or not exists (
          select 1
          from regexp_split_to_table(lower(unaccent(btrim(p_termo))), '\s+') as palavra
          where palavra <> ''
            and lower(unaccent(t.descricao)) not like '%' || palavra || '%'
        )
    end
  )
  select a.origem, a.fonte, a.codigo, a.descricao, a.unidade,
         a.preco_nao_desonerado, a.preco_desonerado, a.data_base
  from achados a
  where a.posicao <= 30
  order by case when (a.origem = 'INSUMO') = (p_grupo = 'MATERIAL') then 0 else 1 end,
           case a.fonte when 'SINAPI' then 1 when 'SINAPI-SP' then 2 else 3 end,
           a.posicao;
$$;
revoke execute on function public.buscar_para_cpu(text, text) from public, anon;
grant  execute on function public.buscar_para_cpu(text, text) to authenticated;

-- 2) Duplicar uma composição, com todos os itens, informando o código da cópia.
create or replace function public.duplicar_composicao(p_composicao_id bigint, p_codigo text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_novo bigint;
begin
  if p_codigo is null or btrim(p_codigo) = '' then
    raise exception 'Informe o código da composição';
  end if;

  insert into public.composicoes_proprias (codigo, descricao, unidade)
  select btrim(p_codigo), descricao, unidade from public.composicoes_proprias where id = p_composicao_id
  returning id into v_novo;
  if v_novo is null then
    raise exception 'Composição não encontrada';
  end if;

  insert into public.composicoes_proprias_itens
    (composicao_id, grupo, origem, fonte, codigo, descricao, unidade, coeficiente,
     preco_nao_desonerado, preco_desonerado, data_base)
  select v_novo, grupo, origem, fonte, codigo, descricao, unidade, coeficiente,
         preco_nao_desonerado, preco_desonerado, data_base
  from public.composicoes_proprias_itens
  where composicao_id = p_composicao_id
  order by criado_em, id;

  return v_novo;
end;
$$;
revoke execute on function public.duplicar_composicao(bigint, text) from public, anon;
grant  execute on function public.duplicar_composicao(bigint, text) to authenticated;

-- 3) Prévia da atualização dos preços da CPU (RN-41). Só itens escolhidos nas bases; não grava nada.
--    Um insumo pode passar de SINAPI-SP para SINAPI (ou o contrário), por isso a fonte também vem na prévia.
create or replace function public.previa_atualizacao_cpu(p_composicao_id bigint)
returns table (
  item_id bigint, codigo text, descricao text,
  fonte_atual text, preco_nd_atual numeric, preco_d_atual numeric, data_base_atual text,
  fonte_nova text, preco_nd_novo numeric, preco_d_novo numeric, data_base_nova text, situacao text
)
language sql
stable
security invoker
set search_path = public
as $$
  with base as (
    select 'COMPOSICAO' as origem, c.fonte as familia, c.fonte, c.codigo,
           c.preco_nao_desonerado, c.preco_desonerado, c.data_base
    from public.composicoes_referencia c
    union all
    select 'INSUMO', case i.fonte when 'SINAPI-SP' then 'SINAPI' else i.fonte end, i.fonte, i.codigo,
           i.preco_nao_desonerado, i.preco_desonerado, i.data_base
    from public.insumos_referencia i
  )
  select it.id, it.codigo, it.descricao,
         it.fonte, it.preco_nao_desonerado, it.preco_desonerado, it.data_base,
         b.fonte, b.preco_nao_desonerado, b.preco_desonerado, b.data_base,
         case
           when b.codigo is null then 'Código não encontrado na base'
           when b.preco_nao_desonerado is null or b.preco_desonerado is null then 'Sem preço na base'
           when b.preco_nao_desonerado is not distinct from it.preco_nao_desonerado
            and b.preco_desonerado is not distinct from it.preco_desonerado
            and b.data_base = it.data_base and b.fonte = it.fonte then 'Já atualizado'
           else 'Será atualizado'
         end
  from public.composicoes_proprias_itens it
  left join base b
    on b.origem = it.origem and b.codigo = btrim(it.codigo)
   and b.familia = case it.fonte when 'SINAPI-SP' then 'SINAPI' else it.fonte end
  where it.composicao_id = p_composicao_id and it.origem <> 'DIGITADO'
  order by case it.grupo when 'EQUIPAMENTO' then 1 when 'MAO DE OBRA' then 2 when 'MATERIAL' then 3 else 4 end,
           it.criado_em, it.id;
$$;
revoke execute on function public.previa_atualizacao_cpu(bigint) from public, anon;
grant  execute on function public.previa_atualizacao_cpu(bigint) to authenticated;

-- 4) Aplicar a atualização. Devolve quantos itens mudaram.
create or replace function public.atualizar_precos_cpu(p_composicao_id bigint)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_qtd integer;
begin
  if not exists (select 1 from public.composicoes_proprias where id = p_composicao_id) then
    raise exception 'Composição não encontrada';
  end if;

  update public.composicoes_proprias_itens i
     set fonte                = p.fonte_nova,
         preco_nao_desonerado = p.preco_nd_novo,
         preco_desonerado     = p.preco_d_novo,
         data_base            = p.data_base_nova
    from public.previa_atualizacao_cpu(p_composicao_id) p
   where p.item_id = i.id
     and p.situacao = 'Será atualizado';
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$$;
revoke execute on function public.atualizar_precos_cpu(bigint) from public, anon;
grant  execute on function public.atualizar_precos_cpu(bigint) to authenticated;

commit;



-- ===== T45, spec v1.5 =====
-- ============================================================
-- T45 (spec v1.5; RN-40 e RN-41): composições próprias dentro do orçamento
-- Rodar no SQL Editor do Supabase ANTES de publicar o site novo.
-- Só cria/atualiza funções; não altera nenhum dado. O site atual continua funcionando.
-- ============================================================
begin;

-- 1) Busca da janela de serviço (RN-26 e RN-40): SINAPI, GOINFRA e as CPUs do próprio usuário (PRÓPRIA).
--    Até 30 de cada. A CPU também é achada pelo começo do código. Insumos não aparecem aqui.
create or replace function public.buscar_servico(p_termo text)
returns table (
  fonte text, codigo text, descricao text, unidade text,
  preco_nao_desonerado numeric, preco_desonerado numeric, data_base text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with tudo as (
    select 1 as ordem, c.fonte, c.codigo, c.descricao, c.unidade,
           c.preco_nao_desonerado, c.preco_desonerado, c.data_base
    from public.composicoes_referencia c where c.fonte = 'SINAPI'
    union all
    select 2, c.fonte, c.codigo, c.descricao, c.unidade,
           c.preco_nao_desonerado, c.preco_desonerado, c.data_base
    from public.composicoes_referencia c where c.fonte = 'GOINFRA'
    union all
    select 3, 'PRÓPRIA', p.codigo, p.descricao, p.unidade,
           p.custo_nao_desonerado, p.custo_desonerado, p.data_base
    from public.composicoes_proprias_calculadas p
  ),
  achados as (
    select t.*, row_number() over (partition by t.ordem order by length(t.codigo), t.codigo) as posicao
    from tudo t
    where btrim(p_termo) <> ''
      and (
        ((t.ordem = 3 or btrim(p_termo) ~ '^[0-9]+$')
          and left(upper(t.codigo), length(btrim(p_termo))) = upper(btrim(p_termo)))
        or (btrim(p_termo) !~ '^[0-9]+$' and not exists (
          select 1
          from regexp_split_to_table(lower(unaccent(btrim(p_termo))), '\s+') as palavra
          where palavra <> ''
            and lower(unaccent(t.descricao)) not like '%' || palavra || '%'
        ))
      )
  )
  select a.fonte, a.codigo, a.descricao, a.unidade, a.preco_nao_desonerado, a.preco_desonerado, a.data_base
  from achados a
  where a.posicao <= 30
  order by a.ordem, a.posicao;
$$;
revoke execute on function public.buscar_servico(text) from public, anon;
grant  execute on function public.buscar_servico(text) to authenticated;

-- 2) Comparativo de regimes (RN-29 e RN-41): itens PRÓPRIA usam o custo atual da CPU em cada regime.
--    data_base traz as fontes comparadas, ex.: "SINAPI 11/2026 · GOINFRA 08/2026 · PRÓPRIA".
create or replace function public.comparar_regimes(
  p_orcamento_id bigint, p_bdi_nao_desonerado numeric, p_bdi_desonerado numeric)
returns table (
  total_nao_desonerado numeric, total_desonerado numeric, diferenca numeric,
  data_base text, itens_comparados integer, itens_nao_comparados text[]
)
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_bdi_nao_desonerado is null or p_bdi_desonerado is null then
    raise exception 'Informe o BDI dos dois regimes';
  end if;
  if p_bdi_nao_desonerado < 0 or p_bdi_desonerado < 0 then
    raise exception 'O BDI não pode ser negativo';
  end if;
  if p_bdi_nao_desonerado <> round(p_bdi_nao_desonerado, 2) or p_bdi_desonerado <> round(p_bdi_desonerado, 2) then
    raise exception 'O BDI deve ter no máximo 2 casas decimais';
  end if;
  if not exists (select 1 from public.orcamentos where id = p_orcamento_id) then
    raise exception 'Orçamento não encontrado';
  end if;

  -- diferenca = desonerado − não desonerado (negativo: o desonerado sai mais barato)
  return query
  with precos as (
    select
      ic.numero_etapa, ic.numero_item, ic.numero, ic.quantidade,
      r.fonte as fonte_base, case when r.fonte <> 'PRÓPRIA' then r.data_base end as data_da_base,
      (r.codigo is not null) as achou,
      coalesce(r.preco_nao_desonerado, ic.preco_unitario) as preco_nd,
      coalesce(r.preco_desonerado,     ic.preco_unitario) as preco_d
    from public.itens_calculados ic
    left join (
      select c.fonte, c.codigo, c.preco_nao_desonerado, c.preco_desonerado, c.data_base
      from public.composicoes_referencia c
      union all
      select 'PRÓPRIA', upper(btrim(p.codigo)), p.custo_nao_desonerado, p.custo_desonerado, p.data_base
      from public.composicoes_proprias_calculadas p
    ) r
      on r.fonte = case upper(btrim(ic.fonte)) when 'PROPRIA' then 'PRÓPRIA' else upper(btrim(ic.fonte)) end
     and r.codigo = case when r.fonte = 'PRÓPRIA' then upper(btrim(ic.codigo)) else btrim(ic.codigo) end
     and r.preco_nao_desonerado is not null
     and r.preco_desonerado is not null
    where ic.orcamento_id = p_orcamento_id
  ),
  totais as (
    select
      coalesce(sum(round(p.quantidade * round(p.preco_nd * (1 + p_bdi_nao_desonerado / 100), 2), 2)), 0) as t_nd,
      coalesce(sum(round(p.quantidade * round(p.preco_d  * (1 + p_bdi_desonerado     / 100), 2), 2)), 0) as t_d,
      (count(*) filter (where p.achou))::integer as comparados,
      coalesce(array_agg(p.numero order by p.numero_etapa, p.numero_item) filter (where not p.achou), '{}') as fora
    from precos p
  ),
  bases as (
    select string_agg(concat_ws(' ', b.fonte_base, b.data_da_base), ' · '
                      order by case b.fonte_base when 'SINAPI' then 1 when 'GOINFRA' then 2 else 3 end) as texto
    from (select distinct p.fonte_base, p.data_da_base from precos p where p.achou) b
  )
  select t.t_nd, t.t_d, t.t_d - t.t_nd, bases.texto, t.comparados, t.fora
  from totais t cross join bases;
end;
$$;
revoke execute on function public.comparar_regimes(bigint, numeric, numeric) from public, anon;
grant  execute on function public.comparar_regimes(bigint, numeric, numeric) to authenticated;

-- 3) Prévia da atualização (RN-30 e RN-41): itens SINAPI, GOINFRA e PRÓPRIA, cada um pela própria fonte.
--    Não grava nada. A função atualizar_precos usa esta prévia, então passa a valer para as três.
create or replace function public.previa_atualizacao(p_orcamento_id bigint)
returns table (
  item_id bigint, numero text, fonte text, codigo text, descricao text,
  preco_atual numeric, data_base_atual text,
  preco_novo numeric, data_base_nova text, situacao text
)
language sql
stable
security invoker
set search_path = public
as $$
  with base as (
    select
      ic.id, ic.numero, upper(btrim(ic.fonte)) as fonte, ic.codigo, ic.descricao,
      ic.preco_unitario, ic.data_base, ic.numero_etapa, ic.numero_item,
      r.codigo as codigo_base, r.data_base as data_base_nova,
      case o.regime when 'desonerado' then r.preco_desonerado else r.preco_nao_desonerado end as preco_novo
    from public.itens_calculados ic
    join public.orcamentos o on o.id = ic.orcamento_id
    left join (
      select c.fonte, c.codigo, c.preco_nao_desonerado, c.preco_desonerado, c.data_base
      from public.composicoes_referencia c
      union all
      select 'PRÓPRIA', upper(btrim(p.codigo)), p.custo_nao_desonerado, p.custo_desonerado, p.data_base
      from public.composicoes_proprias_calculadas p
    ) r
      on r.fonte = case upper(btrim(ic.fonte)) when 'PROPRIA' then 'PRÓPRIA' else upper(btrim(ic.fonte)) end
     and r.codigo = case when r.fonte = 'PRÓPRIA' then upper(btrim(ic.codigo)) else btrim(ic.codigo) end
    where ic.orcamento_id = p_orcamento_id
      and upper(btrim(ic.fonte)) in ('SINAPI', 'GOINFRA', 'PRÓPRIA', 'PROPRIA')
  )
  select
    b.id, b.numero, b.fonte, b.codigo, b.descricao, b.preco_unitario, b.data_base,
    b.preco_novo, b.data_base_nova,
    case
      when b.codigo_base is null then 'Código não encontrado na base'
      when b.preco_novo is null then 'Sem preço na base'
      when b.preco_novo = b.preco_unitario and b.data_base_nova = b.data_base then 'Já atualizado'
      else 'Será atualizado'
    end
  from base b
  order by b.numero_etapa, b.numero_item;
$$;
revoke execute on function public.previa_atualizacao(bigint) from public, anon;
grant  execute on function public.previa_atualizacao(bigint) to authenticated;

commit;



-- ===== T46, spec v1.5 =====
-- ============================================================
-- T46 (spec v1.5, RN-42): copiar uma composição do SINAPI ou da GOINFRA para adaptar
-- Rodar UMA vez no SQL Editor do Supabase. É tudo ou nada: se algo falhar, o banco volta a como estava.
-- Cria a tabela dos coeficientes vazia; quem a preenche é a importação pelo GitHub.
-- ============================================================
begin;

-- 1) Do que é feita cada composição das bases: itens e coeficientes.
--    descricao e unidade só vêm preenchidas quando o item não existe na base (item publicado sem preço).
create table public.composicoes_referencia_itens (
  fonte             text not null check (fonte in ('SINAPI', 'GOINFRA')),
  codigo_composicao text not null,
  ordem             integer not null,
  origem            text not null check (origem in ('INSUMO', 'COMPOSICAO')),
  codigo_item       text not null check (btrim(codigo_item) <> ''),
  coeficiente       numeric not null check (coeficiente > 0),
  descricao         text,
  unidade           text,
  primary key (fonte, codigo_composicao, ordem)
);
alter table public.composicoes_referencia_itens enable row level security;
create policy referencia_itens_ver on public.composicoes_referencia_itens for select to authenticated using (true);
revoke all on public.composicoes_referencia_itens from anon, authenticated;
grant select on public.composicoes_referencia_itens to authenticated, service_role;

-- 2) As importações passam a trazer também os itens, na mesma troca (tudo ou nada).
--    p_itens é uma lista de [composição, "C" ou "I", código do item, coeficiente, descrição, unidade].
drop function public.sinapi_importar(jsonb, jsonb);
create function public.sinapi_importar(p_dados jsonb, p_insumos jsonb, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd integer := coalesce(jsonb_array_length(p_dados), 0);
  v_ins integer := coalesce(jsonb_array_length(p_insumos), 0);
begin
  if v_qtd < 5000 then
    raise exception 'Importação recusada: só % composições (esperado mais de 5.000)', v_qtd;
  end if;
  if v_ins < 3000 then
    raise exception 'Importação recusada: só % insumos (esperado mais de 3.000)', v_ins;
  end if;
  if coalesce(jsonb_array_length(p_itens), 0) < 40000 then
    raise exception 'Importação recusada: só % itens de composição (esperado mais de 40.000)', coalesce(jsonb_array_length(p_itens), 0);
  end if;
  if (select count(distinct x->>'data_base') from jsonb_array_elements(p_dados || p_insumos) x) <> 1 then
    raise exception 'Importação recusada: os dados precisam ter uma única data-base';
  end if;

  delete from public.composicoes_referencia where fonte = 'SINAPI';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, grupo, preco_nao_desonerado, preco_desonerado, data_base)
  select 'SINAPI', codigo, descricao, unidade, grupo,
         nullif(preco_nao_desonerado, 0), nullif(preco_desonerado, 0), data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text, grupo text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.insumos_referencia where fonte in ('SINAPI', 'SINAPI-SP');
  insert into public.insumos_referencia
    (fonte, codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base)
  select case when preco_sp then 'SINAPI-SP' else 'SINAPI' end,
         codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_insumos) as t(
    preco_sp boolean, codigo text, descricao text, unidade text, classificacao text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.composicoes_referencia_itens where fonte = 'SINAPI';
  insert into public.composicoes_referencia_itens
    (fonte, codigo_composicao, ordem, origem, codigo_item, coeficiente, descricao, unidade)
  select 'SINAPI', x->>0, ordem, case x->>1 when 'C' then 'COMPOSICAO' else 'INSUMO' end,
         x->>2, (x->>3)::numeric, x->>4, x->>5
  from jsonb_array_elements(p_itens) with ordinality as t(x, ordem);

  return v_qtd;
end;
$$;
revoke execute on function public.sinapi_importar(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant  execute on function public.sinapi_importar(jsonb, jsonb, jsonb) to service_role;

drop function public.goinfra_importar(jsonb, jsonb);
create function public.goinfra_importar(p_dados jsonb, p_insumos jsonb, p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_qtd   integer := coalesce(jsonb_array_length(p_dados), 0);
  v_ins   integer := coalesce(jsonb_array_length(p_insumos), 0);
  v_nova  text;
  v_atual text;
begin
  if v_qtd < 1500 then
    raise exception 'Importação recusada: só % serviços (esperado pelo menos 1.500)', v_qtd;
  end if;
  if v_ins < 1000 then
    raise exception 'Importação recusada: só % insumos (esperado pelo menos 1.000)', v_ins;
  end if;
  if coalesce(jsonb_array_length(p_itens), 0) < 7000 then
    raise exception 'Importação recusada: só % itens de composição (esperado mais de 7.000)', coalesce(jsonb_array_length(p_itens), 0);
  end if;
  if (select count(distinct x->>'data_base') from jsonb_array_elements(p_dados || p_insumos) x) <> 1 then
    raise exception 'Importação recusada: os dados precisam ter uma única data-base';
  end if;
  if exists (select 1 from jsonb_array_elements(p_dados) x
             where coalesce(btrim(x->>'descricao'), '') = ''
                or coalesce(btrim(x->>'unidade'), '') = ''
                or coalesce((x->>'preco_nao_desonerado')::numeric, 0) <= 0
                or coalesce((x->>'preco_desonerado')::numeric, 0) <= 0) then
    raise exception 'Importação recusada: há serviço sem descrição, unidade ou preço';
  end if;

  -- Mês novo não pode ser anterior ao da base atual (compara AAAAMM)
  v_nova := p_dados->0->>'data_base';
  select max(data_base) into v_atual from public.composicoes_referencia where fonte = 'GOINFRA';
  if v_atual is not null and right(v_nova, 4) || left(v_nova, 2) < right(v_atual, 4) || left(v_atual, 2) then
    raise exception 'Importação recusada: o arquivo (%) é mais antigo que a base atual (%)', v_nova, v_atual;
  end if;

  delete from public.composicoes_referencia where fonte = 'GOINFRA';
  insert into public.composicoes_referencia
    (fonte, codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base)
  select 'GOINFRA', codigo, descricao, unidade, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_dados) as t(
    codigo text, descricao text, unidade text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.insumos_referencia where fonte = 'GOINFRA';
  insert into public.insumos_referencia
    (fonte, codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base)
  select 'GOINFRA', codigo, descricao, unidade, classificacao, preco_nao_desonerado, preco_desonerado, data_base
  from jsonb_to_recordset(p_insumos) as t(
    codigo text, descricao text, unidade text, classificacao text,
    preco_nao_desonerado numeric, preco_desonerado numeric, data_base text);

  delete from public.composicoes_referencia_itens where fonte = 'GOINFRA';
  insert into public.composicoes_referencia_itens
    (fonte, codigo_composicao, ordem, origem, codigo_item, coeficiente, descricao, unidade)
  select 'GOINFRA', x->>0, ordem, case x->>1 when 'C' then 'COMPOSICAO' else 'INSUMO' end,
         x->>2, (x->>3)::numeric, x->>4, x->>5
  from jsonb_array_elements(p_itens) with ordinality as t(x, ordem);

  return v_qtd;
end;
$$;
revoke execute on function public.goinfra_importar(jsonb, jsonb, jsonb) from public, anon, authenticated;
grant  execute on function public.goinfra_importar(jsonb, jsonb, jsonb) to service_role;

-- 3) Copiar: cria uma CPU do usuário com todos os itens da composição escolhida, com os preços atuais.
create function public.copiar_composicao(p_fonte text, p_codigo_base text, p_codigo text, p_descricao text)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_base public.composicoes_referencia%rowtype;
  v_novo bigint;
begin
  if p_codigo is null or btrim(p_codigo) = '' then
    raise exception 'Informe o código da composição';
  end if;
  if p_descricao is null or btrim(p_descricao) = '' then
    raise exception 'Informe a descrição da composição';
  end if;
  select * into v_base from public.composicoes_referencia where fonte = p_fonte and codigo = p_codigo_base;
  if not found then
    raise exception 'Composição não encontrada na base';
  end if;

  insert into public.composicoes_proprias (codigo, descricao, unidade)
  values (btrim(p_codigo), btrim(p_descricao), v_base.unidade)
  returning id into v_novo;

  insert into public.composicoes_proprias_itens
    (composicao_id, grupo, origem, fonte, codigo, descricao, unidade, coeficiente,
     preco_nao_desonerado, preco_desonerado, data_base)
  select v_novo,
         case
           when c.descricao ilike '%com encargos complementares%' then 'MAO DE OBRA'
           when upper(c.unidade) in ('CHP', 'CHI')                then 'EQUIPAMENTO'
           when it.origem = 'COMPOSICAO'                          then 'SERVICO'
           when i.classificacao in ('MAO DE OBRA', 'ENCARGOS COMPLEMENTARES') then 'MAO DE OBRA'
           when i.classificacao like 'EQUIPAMENTO%'               then 'EQUIPAMENTO'
           when i.classificacao = 'SERVIÇOS'                      then 'SERVICO'
           else 'MATERIAL'
         end,
         it.origem, coalesce(i.fonte, it.fonte), it.codigo_item,
         coalesce(c.descricao, i.descricao, it.descricao, 'Item ' || it.codigo_item),
         coalesce(c.unidade, i.unidade, it.unidade, '-'),
         it.coeficiente,
         coalesce(c.preco_nao_desonerado, i.preco_nao_desonerado),
         coalesce(c.preco_desonerado, i.preco_desonerado),
         v_base.data_base
  from public.composicoes_referencia_itens it
  left join public.composicoes_referencia c
    on it.origem = 'COMPOSICAO' and c.fonte = it.fonte and c.codigo = it.codigo_item
  left join public.insumos_referencia i
    on it.origem = 'INSUMO' and i.codigo = it.codigo_item
   and (i.fonte = it.fonte or (it.fonte = 'SINAPI' and i.fonte = 'SINAPI-SP'))
  where it.fonte = p_fonte and it.codigo_composicao = p_codigo_base
  order by it.ordem;
  if not found then
    raise exception 'Esta composição não tem itens na base';
  end if;

  return v_novo;
end;
$$;
revoke execute on function public.copiar_composicao(text, text, text, text) from public, anon;
grant  execute on function public.copiar_composicao(text, text, text, text) to authenticated;

-- 4) Limpeza: a busca antiga do orçamento foi trocada pela buscar_servico na T45.
drop function if exists public.buscar_referencia(text);

commit;

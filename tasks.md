# Tarefas — Sistema de Orçamento de Obras (MVP)

> **Baseado em:** `spec.md` v0.4 e `plan.md`
>
> **Como usar:** execute **uma tarefa por vez**, na ordem. Uma tarefa só está concluída quando **todos** os itens de "Pronto quando" foram conferidos. Depois de cada tarefa concluída: marque `[x]`, faça commit e push.

---

## Fase 1 — Supabase (o lote)

- [x] **T01 — Criar conta e projeto no Supabase**
  - Criar conta em supabase.com e um projeto chamado `orcamento-obras`.
  - **Pronto quando:** o painel do projeto abre e mostra o banco vazio.

- [x] **T02 — Configurar o login**
  - Desligar o cadastro público (RN-12).
  - Criar dois usuários de teste pelo painel: **André** e **Maria**.
  - **Pronto quando:** os dois usuários aparecem na lista de usuários do painel.

---

## Fase 2 — Banco de dados (a fundação)

- [x] **T03 — Criar as tabelas**
  - Criar `obras`, `orcamentos`, `etapas` e `itens` conforme o `plan.md`, seção 3.1, com todas as regras (obrigatórios, `CHECK`, `ON DELETE RESTRICT`).
  - Salvar o SQL em `supabase/schema.sql`.
  - **Pronto quando**, testando direto no SQL Editor do Supabase:
    - inserir obra sem endereço é recusado (RN-01);
    - inserir orçamento sem obra é recusado (RN-02, CA-3.3);
    - inserir item com quantidade 0 é recusado (RN-09);
    - inserir item com data-base "out/2026" é recusado (RN-16);
    - excluir etapa que tem item é recusado (RN-08).

- [x] **T04 — Criar as views de cálculo**
  - Criar `itens_calculados`, `etapas_calculadas` e `orcamentos_calculados` conforme o `plan.md`, seção 3.2.
  - **Pronto quando**, consultando as views:
    - item de 0,5 × 2,01 mostra total **1,01** (CA-5.4);
    - três itens de 1 × 0,333 somam subtotal **0,99** (CA-5.5);
    - depois de excluir o item 1.1, o antigo 1.2 aparece como 1.1 (RN-06).

- [x] **T05 — Ativar a segurança (RLS)**
  - Ativar RLS em todas as tabelas e criar as permissões do `plan.md`, seção 3.3.
  - **Pronto quando:**
    - logado como Maria, uma obra do André não aparece (RN-10);
    - excluir uma obra ou um orçamento é recusado (RN-14).

---

## Fase 3 — Projeto React (ligar água e luz)

- [x] **T06 — Criar o projeto React**
  - Criar o projeto com Vite dentro da pasta do repositório.
  - Criar `.env.local` com a URL e a chave pública do Supabase, e garantir que ele está no `.gitignore`.
  - **Pronto quando:** a página inicial do Vite abre no navegador e `git status` **não** mostra o `.env.local`.

- [x] **T07 — Conectar ao Supabase**
  - Criar `src/supabase.js` com a conexão.
  - **Pronto quando:** a tela de teste se conecta ao Supabase e, sem login, o banco recusa mostrar as obras ("permission denied").

---

## Fase 4 — Login (a portaria)

- [x] **T08 — Tela de login e botão sair**
  - **Pronto quando:** CA-1.1 e CA-1.2 passam.

---

## Fase 5 — Obras e orçamentos (estrutura)

- [x] **T09 — Tela "Minhas obras": listar e cadastrar**
  - **Pronto quando:** CA-2.1, CA-2.2 e CA-1.3 passam.

- [x] **T10 — Editar obra**
  - **Pronto quando:** alterar o nome de uma obra reflete na lista (RN-13).

- [x] **T11 — Tela "Obra": listar e criar orçamentos**
  - **Pronto quando:** CA-3.1, CA-3.2, CA-6.1 e CA-6.3 passam.

- [x] **T12 — Editar orçamento**
  - **Pronto quando:** alterar o nome de um orçamento reflete na lista (RN-13).

---

## Fase 6 — Tela do orçamento (acabamento)

- [x] **T13 — Exibir o orçamento como planilha** (só leitura)
  - Layout do `spec.md`, seção 5.1, lendo das views.
  - **Pronto quando:** CA-6.2 e CA-6.4 passam, com valores no formato R$ 1.250,00 (RN-11, RN-15).

- [x] **T14 — Criar, editar e excluir etapas**
  - **Pronto quando:** CA-3B.1 e CA-3B.2 passam.

- [x] **T15 — Adicionar item**
  - **Pronto quando:** CA-4.1, CA-4.2, CA-4.5, CA-5.1 e CA-5.3 passam.

- [x] **T16 — Editar e excluir item**
  - **Pronto quando:** CA-4.3 e CA-4.4 passam.

- [x] **T17 — Conferir os cálculos pela tela**
  - **Pronto quando:** CA-5.2, CA-5.4 e CA-5.5 passam **na tela** (e não só no banco).

---

## Fase 7 — Publicação (entrega da obra)

- [x] **T18 — Publicar na Vercel**
  - Conectar o repositório e cadastrar as variáveis do Supabase no painel da Vercel.
  - **Pronto quando:** o sistema abre pelo endereço público e o login funciona.

- [x] **T19 — README em inglês**
  - O que é o sistema, como rodar localmente e link para a versão publicada.
  - **Pronto quando:** outra pessoa consegue entender o projeto só lendo o README.

---

## Fase 8 — Recebimento definitivo

- [x] **T20 — Vistoria final**
  - Na versão **publicada**, testar **todos** os critérios de aceitação do `spec.md`, com os usuários André e Maria.
  - **Pronto quando:** todos os CAs passam. Qualquer falha vira uma nova tarefa, que é corrigida e testada de novo.

---

## Fase 9 — Versão 2 (melhorias)

- [x] **T21 — Botão "+ Adicionar" com janela**
  - Trocar os formulários fixos de etapa e serviço por um botão com menu e janela (RN-19).
  - **Pronto quando:** CA-7.1 a CA-7.8 passam, e CA-3B.1, CA-4.1, CA-4.3 e CA-5.6 continuam passando.

- [x] **T22 — BDI do orçamento**
  - Campo BDI no orçamento (banco), preço unitário c/ BDI e total c/ BDI nas views, e campo "Alterar BDI" na tela (RN-20).
  - **Pronto quando:** CA-8.1 a CA-8.5 passam, e CA-5.4, CA-5.5, CA-5.6 e CA-5.7 continuam passando com BDI de 0%.

- [x] **T23 — Corrigir o schema.sql**
  - Reconstruir a parte cortada da tabela itens, a RLS e a RN-18, conferindo com o banco real.
  - **Pronto quando:** o schema.sql, rodado num banco vazio, gera as mesmas regras do levantamento do Supabase.

- [x] **T24 — Estilo visual do sistema**
  - Um arquivo estilo.css com cores, campos e botões, sem mudar regras nem cálculos.
  - **Pronto quando:** as telas ficam com o visual novo e todos os fluxos continuam funcionando.

- [X] **T25 — Visual da planilha**
  - Classes de estilo no estilo.css para a planilha e as listas, no lugar das cores escritas no código (RN-21).
  - **Pronto quando:** CA-10.1 e CA-10.2 passam, e o "TESTE DE CALCULOS" continua com 141.033,25.

- [X] **T26 — Duplicar orçamento**
  - Função duplicar_orcamento no banco e botão "Duplicar" na lista de orçamentos da obra (RN-22).
  - **Pronto quando:** CA-9.1 a CA-9.5 passam.

- [ ] **Pendência** — alerta do npm na biblioteca uuid (via exceljs). Risco baixo; aguardar versão nova da exceljs. Não usar npm audit fix --force.

- [x] **T28 — Base SINAPI e regime** (RN-24, RN-25) — Pronto quando: CA-12.1, CA-12.5 e CA-12.6 passam.

- [x] **T29 — Busca no SINAPI** (RN-26) — Pronto quando: CA-12.2 a CA-12.4 passam.

- [ ] **T30 — Importação semiautomática** (RN-27) — Pronto quando: CA-12.7 passa com o SINAPI 12/2026.

---

## Fase 10 — Análises (v1.1)

- [X] **T31 — Curva ABC** (RN-28) — Função curva_abc no banco e botão "Curva ABC". Pronto quando: CA-13.1 e CA-13.2 passam.

- [X] **T32 — Comparar regimes** (RN-29) — Função comparar_regimes no banco e botão "Comparar regimes". Pronto quando: CA-13.3 a CA-13.5 passam.

- [X] **T33 — Atualizar preços SINAPI** (RN-30) — Funções previa_atualizacao_sinapi e atualizar_precos_sinapi no banco e botão "Atualizar preços SINAPI". Pronto quando: CA-13.6 a CA-13.10 passam.

---

## Fase 11 — Organização e impressão (v1.2)

- [x] **T34 — Excluir obra e orçamento vazios** (RN-31) — Permissões de exclusão no banco e botões "Excluir" nas listas. Pronto quando: CA-14.1 a CA-14.6 passam.

- [x] **T35 — Dados do responsável técnico** (RN-32) — Três campos no orçamento, "Editar dados" no cabeçalho e duplicar copiando os dados. Pronto quando: CA-15.1 e CA-15.2 passam.

- [x] **T36 — Imprimir / PDF** (RN-33) — Botão "Imprimir / PDF" e estilo de impressão no estilo.css. Pronto quando: CA-15.3 e CA-15.4 passam.

- [x] **T37 — Referências no cabeçalho** (RN-34) — Tirar a coluna Data-base da planilha (tela, impressão e Excel), mostrar "Referências:" no cabeçalho e títulos de coluna em duas linhas. Pronto quando: CA-16.1 a CA-16.5 passam, e CA-11.1 a CA-11.3 continuam passando.

---

## Fase 12 — Base GOINFRA (v1.4)

- [x] **T38 — Tabela única de referência** (RN-24). Criar a tabela com chave fonte + código, copiar o SINAPI e manter as funções atuais funcionando, inclusive a importação da T30. Pronto quando: CA-17.1 passa.

- [x] **T39 — Importar a GOINFRA** (RN-35). Novo script e novo workflow. Pronto quando: CA-17.2 e CA-17.3 passam.

- [x] **T40 — Busca, atualização e comparativo com duas fontes** (RN-26, RN-29, RN-30). Apagar a cópia de segurança `sinapi_composicoes_antiga`, a view `sinapi_composicoes` e as funções antigas. Pronto quando: CA-17.4 a CA-17.9 passam, e CA-12.x e CA-13.x continuam passando.

---

## Fase 13 — Composições próprias (v1.5)

- [ ] **T41 — Corrigir composições com custo zero** (RN-43). Pronto quando: CA-18.9 passa.

- [ ] **T42 — Base de insumos** (RN-36). Pronto quando: a importação traz 5.038 insumos do SINAPI e 1.820 da GOINFRA, e as composições não mudam.

- [ ] **T43 — CPU no banco** (RN-37 a RN-39). Pronto quando: CA-18.1, CA-18.3 e CA-18.8 passam no banco.

- [ ] **T44 — Tela "Minhas composições"** (RN-37, RN-38 e botão de atualizar da RN-41). Pronto quando: CA-18.1 a CA-18.3 e CA-18.2B passam na tela.

- [ ] **T45 — CPU no orçamento** (RN-40, RN-41). Pronto quando: CA-18.4 a CA-18.6 passam.

- [ ] **T46 — Copiar da base** (RN-42). Importa também os coeficientes das composições. Pronto quando: CA-18.7 passa.

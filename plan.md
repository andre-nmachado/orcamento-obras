# Plano técnico — Sistema de Orçamento de Obras (MVP)

> **Versão:** 0.1 · **Baseado em:** `spec.md` v0.5
>
> Este documento define **como** o sistema será construído. O **que** ele faz está no `spec.md`. Em caso de conflito, o `spec.md` prevalece, e este plano deve ser corrigido.

---

## 1. Tecnologias

| Camada | Tecnologia | Por quê |
|---|---|---|
| Interface (frontend) | **React** + **Vite**, em JavaScript | padrão de mercado; Vite cria e roda o projeto com poucos comandos |
| Banco de dados | **Supabase** (PostgreSQL) | banco relacional, com painel web para ver e editar dados |
| Login | **Supabase Auth** (e-mail e senha) | login pronto; cadastro público desligado (RN-12) |
| Segurança dos dados | **RLS** (Row Level Security) do PostgreSQL | cada usuário só enxerga as próprias linhas, garantido pelo banco (RN-10) |
| Publicação | **Vercel** | publica o frontend a partir do GitHub |
| Versionamento | **Git** + **GitHub** | histórico e backup |
| Importação das bases | **GitHub Actions** + Python (`openpyxl`, `xlrd`, `requests`) | lê os arquivos da pasta `dados`; a `xlrd` *(v1.4)* é só para o `.xls` da GOINFRA |

**Não usar neste MVP:** TypeScript, bibliotecas de estado (Redux etc.), frameworks de CSS, backend próprio (Node/Express). O Supabase faz o papel do backend.

---

## 2. Arquitetura

```
Navegador (React)  ──HTTP──►  Supabase API  ──►  PostgreSQL
   telas e formulários          login + RLS        tabelas, regras (CHECK),
   avisos de erro rápidos                          totais e numeração (views)
```

- **O banco é a última barreira.** Toda regra de negócio que puder ser escrita no banco (obrigatório, maior que zero, exclusão proibida, isolamento por usuário) **é escrita no banco**. A validação na tela existe só para avisar o usuário mais rápido (lição do Dia 1).
- **Os totais e a numeração são calculados pelo banco**, em *views* (consultas salvas). Assim o cálculo é o mesmo para todas as telas e nunca é gravado (RN-07).

---

## 3. Banco de dados

### 3.1 Tabelas

Todas as tabelas têm `id` (chave primária, gerada automaticamente) e `criado_em` (data e hora, preenchida automaticamente).

**obras**
| Coluna | Tipo | Regra |
|---|---|---|
| usuario_id | uuid | dono; preenchido automaticamente com o usuário logado |
| nome | text | obrigatório, não vazio (RN-01) |
| endereco | text | obrigatório, não vazio (RN-01) |

**orcamentos**
| Coluna | Tipo | Regra |
|---|---|---|
| obra_id | referência a obras | obrigatório (RN-02) |
| nome | text | obrigatório, não vazio |

**etapas**
| Coluna | Tipo | Regra |
|---|---|---|
| orcamento_id | referência a orcamentos | obrigatório (RN-04) |
| nome | text | obrigatório, não vazio |

**itens**
| Coluna | Tipo | Regra |
|---|---|---|
| etapa_id | referência a etapas | obrigatório; **ON DELETE RESTRICT** (RN-08) |
| fonte | text | obrigatório, texto livre (RN-03) |
| data_base | text | obrigatório, formato MM/AAAA, mês 01–12 (RN-03, RN-16) |
| codigo | text | opcional |
| descricao | text | obrigatório, não vazio |
| unidade | text | obrigatório, não vazio |
| quantidade | numeric | obrigatório, `CHECK (quantidade > 0)` (RN-09) |
| preco_unitario | numeric | obrigatório, `CHECK (preco_unitario > 0)` e `CHECK (preco_unitario = round(preco_unitario, 2))` (RN-09, RN-18) |
| memoria_calculo | text | opcional |

**composicoes_referencia** *(v1.4, RN-24)* — preços de referência; só leitura para os usuários
| Coluna | Tipo | Regra |
|---|---|---|
| fonte | text | chave com o código; `SINAPI` ou `GOINFRA` |
| codigo | text | chave com a fonte; guarda os zeros à esquerda |
| descricao, unidade | text | obrigatórios |
| grupo | text | opcional |
| preco_nao_desonerado, preco_desonerado | numeric(14,2) | opcionais (o SINAPI tem composições sem preço) |
| data_base | text | obrigatório, formato MM/AAAA |

**insumos_referencia** *(v1.5, RN-36)* — insumos para montar as composições próprias; só leitura para os usuários
| Coluna | Tipo | Regra |
|---|---|---|
| fonte | text | chave com o código; `SINAPI`, `SINAPI-SP` ou `GOINFRA` |
| codigo | text | chave com a fonte |
| descricao, unidade, classificacao | text | obrigatórios |
| preco_nao_desonerado, preco_desonerado | numeric(14,2) | obrigatórios, maiores que zero |
| data_base | text | obrigatório, formato MM/AAAA |

**composicoes_referencia_itens** *(v1.5, RN-42)* — do que é feita cada composição das bases; só leitura para os usuários
| Coluna | Tipo | Regra |
|---|---|---|
| fonte, codigo_composicao, ordem | text, text, integer | chave |
| origem | text | `INSUMO` ou `COMPOSICAO` |
| codigo_item | text | obrigatório |
| coeficiente | numeric | maior que zero |
| descricao, unidade | text | só quando o item não está nas bases de preço |

**composicoes_proprias** *(v1.5, RN-37)* — uma linha por CPU, de cada usuário
| Coluna | Tipo | Regra |
|---|---|---|
| usuario_id | uuid | dono; preenchido automaticamente com o usuário logado |
| codigo | text | obrigatório; único por usuário, sem diferenciar maiúsculas |
| descricao, unidade | text | obrigatórios |

**composicoes_proprias_itens** *(v1.5, RN-38)* — itens da CPU
| Coluna | Tipo | Regra |
|---|---|---|
| composicao_id | referência a composicoes_proprias | obrigatório; excluir a CPU exclui os itens |
| grupo | text | `EQUIPAMENTO`, `MAO DE OBRA`, `MATERIAL` ou `SERVICO` |
| origem | text | `INSUMO`, `COMPOSICAO` (das bases) ou `DIGITADO` |
| fonte, descricao, unidade | text | obrigatórios |
| codigo | text | obrigatório se o item vem das bases |
| coeficiente | numeric | maior que zero |
| preco_nao_desonerado, preco_desonerado | numeric | maiores que zero, até 2 casas; vazio = sem preço |
| data_base | text | obrigatório, formato MM/AAAA |

Os totais, subtotais por grupo e o custo da CPU saem das views `composicoes_proprias_itens_calculados`, `composicoes_proprias_grupos` e `composicoes_proprias_calculadas` (RN-39).

**Tipos numéricos:** quantidade e preço usam `numeric` (decimal exato), **nunca** `float`/`real`. Isso evita erros de arredondamento do computador.

**Sem colunas de total ou de número**: são calculados nas views (RN-06, RN-07).

### 3.2 Views (cálculos)

| View | O que calcula |
|---|---|
| `itens_calculados` | para cada item: número (1.1, 1.2…) e `total = round(quantidade * preco_unitario, 2)` |
| `etapas_calculadas` | para cada etapa: número (1, 2…) e subtotal (soma dos totais dos itens) |
| `orcamentos_calculados` | para cada orçamento: total (soma dos subtotais das etapas) |

- **Numeração:** `row_number()` pela ordem de `criado_em`, dentro de cada orçamento (etapas) ou de cada etapa (itens). Como é recalculada a cada consulta, a renumeração após exclusão é automática (RN-06).
- **Arredondamento:** `round(valor, 2)` do PostgreSQL com `numeric` arredonda "meio para cima", com o mesmo resultado do ARRED do Excel, e sem erro de ponto flutuante (RN-07, CA-5.4).
- As views herdam a segurança das tabelas (`security_invoker`), para que a RLS continue valendo.

### 3.3 Segurança (RLS)

- RLS **ativada em todas as tabelas**.
- Um usuário só vê e altera obras com `usuario_id` igual ao seu; orçamentos, etapas e itens seguem a obra a que pertencem (RN-10).
- **Permissões por tabela:**

| Tabela | Ver | Criar | Editar | Excluir |
|---|---|---|---|---|
| obras | ✔ | ✔ | ✔ | ✘ (RN-14) |
| orcamentos | ✔ | ✔ | ✔ | ✘ (RN-14) |
| etapas | ✔ | ✔ | ✔ | ✔ só se vazia (RN-08) |
| itens | ✔ | ✔ | ✔ | ✔ |

- **Cadastro público desligado** no Supabase Auth; contas criadas pelo administrador no painel (RN-12).

---

## 4. Telas

| Tela | Conteúdo | Critérios |
|---|---|---|
| **Login** | e-mail, senha, botão Entrar | CA-1.1, CA-1.2 |
| **Minhas obras** | lista de obras; formulário de nova obra; editar nome e endereço | CA-1.3, CA-2.x |
| **Obra** | lista de orçamentos com total; criar e editar orçamento; mensagem de lista vazia | CA-3.x, CA-6.1, CA-6.3 |
| **Orçamento** | **tabela com cara de planilha orçamentária** (layout da seção 5.1 do spec): etapas em linhas de destaque com subtotal, itens numerados com total, linha final de TOTAL; criar, editar e excluir etapa e item por formulário | CA-3B.x, CA-4.x, CA-5.x, CA-6.2, CA-6.4 |

- Valores exibidos no formato brasileiro, `R$ 1.250,00` (RN-11); quantidade com todas as casas decimais informadas (RN-17).
- Mensagens de erro exatamente como escritas nos critérios de aceitação.

---

## 5. Estrutura de pastas

```
orcamento-obras/
├── spec.md
├── plan.md
├── tasks.md
├── AGENTS.md
├── README.md
├── supabase/
│   └── schema.sql          ← tabelas, views e RLS
└── app/                    ← projeto React (criado com Vite)
    ├── .env.local          ← chaves do Supabase (fora do Git)
    ├── package.json
    └── src/
        ├── main.jsx
        ├── App.jsx
        ├── supabase.js     ← conexão com o Supabase
        ├── formatar.js     ← formatação de moeda e números
        └── telas/
            ├── Login.jsx
            ├── Obras.jsx
            ├── Obra.jsx
            └── Orcamento.jsx
```

---

## 6. Configuração e segredos

- A URL e a chave pública do Supabase ficam em um arquivo `.env.local`, **fora do Git** (listado no `.gitignore`).
- Nenhuma senha ou chave aparece no código.
- Na Vercel, as mesmas variáveis são cadastradas no painel do projeto.

---

## 7. Testes

- Cada critério de aceitação do `spec.md` é testado **manualmente** na tela, com os valores exatos do critério, antes de marcar a tarefa como concluída.
- Os critérios de cálculo (CA-5.4 e CA-5.5) são conferidos também direto no banco, consultando as views.
- O isolamento de dados (CA-1.3) é testado com **dois usuários** reais.

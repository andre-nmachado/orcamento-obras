# Especificação — Sistema de Orçamento de Obras (MVP)

> **Versão:** 1.5 · **Autor:** André Naves Machado · **Status:** em revisão
>
> Este documento define **o que** o sistema deve fazer. Ele é a referência para a implementação e para a validação. Se algo não estiver escrito aqui, não deve ser implementado sem antes atualizar esta especificação.

---

## 1. Visão geral

Montar orçamentos de obras em planilhas é trabalhoso e sujeito a erro: as planilhas são longas, e é comum esquecer de somar células ou alterar uma fórmula sem perceber.

Este sistema permite montar orçamentos de obras **sem fórmulas manuais**: o usuário cadastra etapas e itens, e o sistema calcula automaticamente a numeração, os totais dos itens, os subtotais das etapas e o total do orçamento.

É destinado a engenheiros e arquitetos que elaboram orçamentos de obras. O resultado é um orçamento organizado e livre de erros de cálculo, mais fácil de conferir e de analisar.

---

## 2. Usuários

No MVP existe **um único tipo de usuário**. Perfis diferentes (por exemplo, analista e gestor) ficam para versões futuras.

As contas de usuário são criadas pelo **administrador** (não há cadastro público).

**O usuário pode:**
- cadastrar e editar obras, orçamentos, etapas e itens;
- excluir itens e etapas vazias;
- consultar as suas obras e orçamentos.

**O usuário não pode:**
- ver ou alterar obras de outros usuários;
- excluir uma etapa que tenha itens (é preciso excluir os itens primeiro);
- excluir obras ou orçamentos (no MVP, só o administrador faz isso, diretamente no banco de dados).

---

## 3. Escopo do MVP

1. **Login** — cada usuário acessa apenas os próprios dados.
2. **Obras** — cadastrar, editar e listar.
3. **Orçamentos** — criar dentro de uma obra, editar e listar.
4. **Etapas** — criar dentro de um orçamento, editar; excluir apenas se estiver vazia.
5. **Itens** — adicionar a uma etapa, editar e excluir.
6. **Cálculos** — total do item, subtotal da etapa e total do orçamento, sempre automáticos.
7. **Consulta** — ver obras, orçamentos, etapas e itens salvos.

---

## 4. Fora do escopo (versão 2 ou posterior)

- Importação da ORSE, da GOINFRA rodoviária e de outras tabelas (lançamento manual; o SINAPI e a GOINFRA Obras Civis já são importados, RN-27 e RN-35)
- Relatório das composições próprias em Excel e PDF, para anexar ao orçamento
- Mapa de cotação com três fornecedores e média (na v1.5, a cotação entra com o preço já calculado)
- Usar uma composição própria dentro de outra
- BDI diferenciado (ex.: um BDI para serviços e outro para equipamentos/materiais)
- Cadastro público de usuários (no MVP, o administrador cria as contas)
- Perfis de usuário (ex.: usuário master), permissões e compartilhamento de obras
- Exclusão pelo sistema de obras e orçamentos que tenham conteúdo (só os vazios, RN-31)
- Sub-etapas (ex.: 1.1.1)
- Reordenar etapas e itens, ou mover item entre etapas
- Arquivo PDF gerado pelo próprio sistema (o PDF sai pela impressão do navegador, RN-33)
- Edição direta nas células da planilha, copiar/colar do Excel e arrastar linhas
- Cronograma físico-financeiro e curva S
- Controle de saldo e de gastos da obra
- Exibir todos os erros de um formulário de uma só vez
- Busca/filtro de obras e orçamentos (lupa)

---

## 5. Dados

Campos marcados com **\*** são obrigatórios.

### Obra
| Campo | Observação |
|---|---|
| nome\* | texto |
| endereço\* | texto |
| usuário | dono da obra (preenchido pelo sistema) |
| data de criação | preenchida pelo sistema |

### Orçamento
| Campo | Observação |
|---|---|
| nome\* | ex.: "R00" |
| obra\* | obra à qual pertence |
| BDI\* | em %, com no máximo 2 casas decimais; começa em 0% *(v0.7)* |
| data de criação | preenchida pelo sistema |

### Etapa
| Campo | Observação |
|---|---|
| nome\* | ex.: "Serviços Preliminares" |
| orçamento\* | orçamento ao qual pertence |
| número | **calculado** pela ordem de cadastro (não digitado) |

### Item
| Campo | Observação |
|---|---|
| fonte\* | texto livre (ex.: SINAPI, ORSE, GOINFRA, SICRO, Cotação) |
| data-base\* | mês/ano de referência do preço, **formato MM/AAAA** (ex.: 10/2026) |
| código | texto; **opcional** (itens de cotação podem não ter código) |
| descrição\* | texto |
| unidade\* | ex.: m², m³, un |
| quantidade\* | número maior que zero; pode ter várias casas decimais (ex.: 0,112345) |
| preço unitário\* | número maior que zero, em R$, com **no máximo 2 casas decimais** |
| memória de cálculo | texto livre; opcional |
| etapa\* | etapa à qual pertence |
| número | **calculado** pela ordem de cadastro (não digitado) |

> Totais (do item, da etapa e do orçamento) **não são campos**: são sempre calculados na hora da exibição.

### 5.1 Layout da tela do orçamento

O orçamento é exibido como uma **planilha orçamentária**, com estas colunas, nesta ordem:

Exemplo com **BDI de 25,00%** (exibido no cabeçalho do orçamento) e, no cabeçalho, *(v1.3, RN-34)* **Referências: Cotação 11/2026 · SINAPI 10/2026**:

| Item | Fonte | Código | Descrição | Unid. | Quant. | Preço unit. (R$) | Preço unit. c/ BDI (R$) | Total c/ BDI (R$) |
|---|---|---|---|---|---|---|---|---|
| **1** | | | **SERVIÇOS PRELIMINARES** | | | | | **2.565,00** |
| 1.1 | SINAPI | EX001 (código fictício) | Limpeza de calçada | m² | 500,00 | 2,50 | 3,13 | 1.565,00 |
| 1.2 | Cotação | | Placa de obra | un | 1,00 | 800,00 | 1.000,00 | 1.000,00 |
| | | | | | | | **TOTAL c/ BDI** | **2.565,00** |

- Cada **etapa** é uma linha em **negrito**, com o número, o nome em **MAIÚSCULAS** e o subtotal na coluna Total.
- Os **itens** aparecem logo abaixo da sua etapa.
- A última linha mostra o **TOTAL** do orçamento, em negrito.
- **Quantidade** é exibida com **todas as casas decimais informadas**, com no mínimo 2 (ex.: 500,00; 0,125; 0,112345), para que qualquer pessoa consiga refazer a conta com o que está na tela.
- **Preço unitário**, **preço unitário c/ BDI** e **total c/ BDI** são exibidos com **2 casas decimais**.
- O **total sem BDI** não é exibido *(v0.7)*.
- Tudo no formato brasileiro.
- A **memória de cálculo** e *(v1.3)* a **data-base** do item não são colunas: aparecem ao abrir o item. As datas-base aparecem resumidas no cabeçalho (RN-34).
- *(v1.3)* Os títulos das colunas podem quebrar em duas linhas, para as colunas ficarem estreitas.
- Acima da planilha, à **direita**, fica o botão **"+ Adicionar"** (RN-19).
- Fora do escopo: digitar direto nas células, copiar/colar do Excel e arrastar linhas (versão 2).

---

## 6. Regras de negócio

- **RN-01** — Nome e endereço da obra são obrigatórios.
- **RN-02** — Todo orçamento pertence a uma obra.
- **RN-03** — Cada item tem a sua própria fonte e data-base, porque um mesmo orçamento pode combinar SINAPI, ORSE, GOINFRA e cotações de datas diferentes.
- **RN-04** — O orçamento é organizado em etapas, e cada item pertence a uma única etapa.
- **RN-05** — Há apenas um nível de agrupamento: etapa → itens. Não existem sub-etapas.
- **RN-06** — A numeração de etapas (1, 2, 3…) e de itens (1.1, 1.2…) é automática, segue a ordem de cadastro e é refeita quando uma etapa ou item é excluído, sem deixar buracos.
- **RN-07** — *(atualizada na v0.7, ver RN-20)* Total do item = **ARRED(quantidade × preço unitário c/ BDI; 2)**, isto é, arredondado para 2 casas decimais com o mesmo resultado da função ARRED do Excel (meio para cima, sem erros de ponto flutuante). Subtotal da etapa = soma dos totais dos itens **já arredondados**. Total do orçamento = soma dos subtotais das etapas. Esses valores são **calculados, nunca gravados**. Com BDI de 0%, o resultado é o mesmo da versão anterior.
- **RN-08** — Uma etapa que tenha itens não pode ser excluída.
- **RN-09** — Quantidade e preço unitário devem ser maiores que zero.
- **RN-10** — Cada usuário vê e altera somente os próprios dados. Esta regra e todas as validações acima devem ser garantidas **no backend/banco de dados**, e não apenas na tela.
- **RN-11** — Valores monetários são exibidos no formato brasileiro, com 2 casas decimais (ex.: R$ 1.250,00).
- **RN-12** — As contas de usuário são criadas apenas pelo administrador. Não há cadastro público no MVP.
- **RN-13** — O usuário pode editar obras, orçamentos, etapas e itens.
- **RN-14** — *(atualizada na v1.2, ver RN-31)* Obras e orçamentos **com conteúdo** não podem ser excluídos pelo sistema; essa exclusão é feita apenas pelo administrador, diretamente no banco de dados.
- **RN-15** — A tela do orçamento tem **aparência de planilha orçamentária**, conforme o layout da seção 5.1. Criar e editar etapas e itens é feito por formulário (não se digita direto nas células).
- **RN-16** — A data-base do item deve estar no formato **MM/AAAA**, com mês de 01 a 12 (ex.: 10/2026). Outros formatos ("out/2026", "10/26") são recusados.
- **RN-17** — A quantidade é exibida com todas as casas decimais informadas (mínimo 2), para que a conta quantidade × preço unitário possa ser conferida com os valores da tela.
- **RN-18** — O preço unitário tem no máximo 2 casas decimais, como nas tabelas referenciais (SINAPI, ORSE, GOINFRA). Valores com mais casas (ex.: 2,505) são recusados.
- **RN-19** — *(v0.6)* Na tela do orçamento, os formulários de etapa e de serviço ficam **ocultos**. Um botão **"+ Adicionar"**, acima da planilha, à direita, abre um menu com duas opções: **"Etapa"** e **"Serviço"**. A opção escolhida abre o formulário numa **janela por cima da planilha**. A janela **fecha** ao salvar ou ao clicar em "Cancelar". A opção "Serviço" só fica disponível se o orçamento tiver ao menos uma etapa (RN-04). Editar um serviço abre a mesma janela, já preenchida.
- **RN-20** — *(v0.7)* Cada orçamento tem **um único BDI**, em %, informado e alterado pelo usuário no cabeçalho do orçamento, com no máximo **2 casas decimais** e **maior ou igual a 0**; orçamentos novos ou antigos começam com 0%. **Preço unitário c/ BDI = ARRED(preço unitário × (1 + BDI/100); 2)** e **total do item = ARRED(quantidade × preço unitário c/ BDI; 2)**. Os subtotais e o total do orçamento somam esses totais. Alterar o BDI recalcula tudo na hora. O BDI é validado também no banco (RN-10).
- **RN-21** — *(v0.8)* A planilha do orçamento tem cabeçalho destacado (fundo azul, texto branco), linhas de etapa em destaque, linha de TOTAL destacada e valores numéricos alinhados à direita. No celular, a planilha rola para o lado em vez de espremer as colunas. A aparência não altera nenhum valor nem regra.
- **RN-22** — *(v0.8)* O usuário pode **duplicar** um orçamento da obra informando o nome da cópia (ex.: R01). A cópia fica na mesma obra, com o mesmo BDI e com todas as etapas e itens (todos os campos) na mesma ordem. Depois de criada, a cópia é independente: alterar a cópia não altera o original, e vice-versa. Só é possível duplicar orçamentos do próprio usuário (RN-10).
- **RN-23** — *(v0.9)* O botão **"Exportar Excel"**, na tela do orçamento, baixa um arquivo .xlsx com a planilha no mesmo layout da tela (seção 5.1), com o BDI no cabeçalho. Preço c/ BDI, total do item, subtotais e TOTAL saem como **fórmulas** do Excel com ARRED (ROUND) de 2 casas, para que a planilha refaça as contas se alguém mudar um valor; ao abrir, os resultados são os mesmos da tela. O nome do arquivo é "Obra - Orçamento.xlsx".
- **RN-24** — *(atualizada na v1.4)* O sistema guarda uma **base de referência** com duas fontes: **SINAPI** (Goiás) e **GOINFRA** (Obras Civis). De cada fonte fica só o **mês mais recente**: código, descrição, unidade, grupo (quando houver), preço **não desonerado**, preço **desonerado** e data-base. O mesmo código pode existir nas duas fontes sem se misturar. O código é guardado como texto, com os zeros à esquerda (ex.: 020100). Os usuários só **consultam** a base. Importar uma fonte troca só aquela fonte, de uma vez; a outra e os itens já lançados **não mudam**.
- **RN-25** — *(v1.0)* Cada orçamento tem um **regime**: não desonerado ou desonerado. Orçamentos novos e os já existentes começam como **não desonerado**. O usuário troca o regime no cabeçalho do orçamento. Trocar o regime **não reprecifica** os itens já lançados. Duplicar um orçamento copia também o regime.
- **RN-26** — *(atualizada na v1.4)* Na janela de serviço, o usuário **busca na base** por código (início do código, a partir de 3 dígitos) ou por palavras da descrição (todas, em qualquer ordem, sem diferenciar acento nem maiúsculas). Os resultados vêm **separados por fonte**, primeiro SINAPI e depois GOINFRA, com até **30 de cada**, a data-base e o preço do regime do orçamento. Ao escolher um, o sistema preenche fonte, código, data-base, descrição, unidade e preço unitário; o usuário informa a quantidade e pode alterar qualquer campo antes de salvar.
- **RN-27** — *(v1.1, substitui a versão 1.0)* A importação do SINAPI é **semiautomática**: o site da Caixa não aceita downloads feitos por robôs, então o administrador baixa o arquivo `SINAPI-AAAA-MM-formato-xlsx.zip` e o coloca na pasta `dados` do repositório. Ao receber o arquivo, o sistema extrai Goiás, confere e importa sozinho. A importação é **recusada** (sem alterar a base) se o arquivo tiver menos de 5.000 composições, mais de 30% sem preço em Goiás, contando os zeros *(era 5% até a v1.4, ver RN-43)*, mês diferente do nome do arquivo, mês anterior ao da base atual ou formato desconhecido. Uma falha gera aviso por e-mail ao administrador.
- **RN-28** — *(v1.1)* O botão **"Curva ABC"** mostra os serviços do orçamento do maior para o menor **total c/ BDI**, com o percentual de cada um e o percentual acumulado. Itens com a **mesma fonte e o mesmo código** (mesmo em etapas diferentes) são somados numa linha só; itens sem código ficam sozinhos. A classe vem do acumulado **antes** da linha: menos de 80% → **A**; menos de 95% → **B**; o restante → **C** (assim a classe A sempre cobre pelo menos 80% do valor). Empate de total: ordem alfabética da descrição. Os percentuais aparecem com 2 casas. Nada é gravado.
- **RN-29** — *(v1.1, atualizada na v1.4)* O botão **"Comparar regimes"** calcula o total do orçamento nos dois regimes, com um **BDI para cada regime** informado na hora (os dois começam com o BDI do orçamento; mesmas regras de validação da RN-20). Itens com fonte SINAPI **ou GOINFRA** cujo código está na base usam o preço **atual** da própria fonte em cada regime; os demais itens usam o próprio preço nos dois. As contas são as da RN-20 (ARRED de 2 casas no preço c/ BDI e no total do item). O resultado mostra a data-base de cada fonte, os dois totais, qual regime é mais vantajoso e a diferença, quantos itens foram comparados pela base e os números dos que ficaram com o mesmo preço. Nada é gravado: o BDI, o regime e os itens do orçamento não mudam.
- **RN-30** — *(v1.1, atualizada na v1.4)* O botão **"Atualizar preços"** mostra antes uma **prévia** dos itens com fonte SINAPI **ou GOINFRA**, cada um pela própria fonte: fonte, preço e data-base atuais, preço e data-base novos (pelo regime do orçamento) e a situação — "Será atualizado", "Já atualizado", "Código não encontrado na base" ou "Sem preço na base". Só depois de o usuário confirmar, os itens "Será atualizado" recebem o preço e a data-base da base atual; os demais não mudam. A tela recomenda duplicar o orçamento antes (RN-22). Só é possível atualizar orçamentos do próprio usuário (RN-10). Itens de outras fontes (ORSE, Cotação) não aparecem na prévia e não mudam.
- **RN-31** — *(v1.2)* O usuário pode **excluir** pelo sistema um **orçamento sem nenhuma etapa** e uma **obra sem nenhum orçamento**, depois de confirmar. O próprio banco recusa a exclusão de orçamento com etapa ("Não é possível excluir: o orçamento tem etapas") e de obra com orçamento ("Não é possível excluir: a obra tem orçamentos"). Só é possível excluir o que é do próprio usuário (RN-10).
- **RN-32** — *(v1.2)* Cada orçamento pode ter, opcionalmente, **responsável técnico**, **registro profissional** (CREA/CAU) e **órgão ou empresa**, editados no cabeçalho do orçamento ("Editar dados"). Duplicar um orçamento copia também esses dados (RN-22).
- **RN-33** — *(v1.2)* O botão **"Imprimir / PDF"** abre a impressão do navegador já formatada em **A4 paisagem**, de onde o usuário imprime ou escolhe "Salvar como PDF". A impressão mostra: órgão (se informado), título "PLANILHA ORÇAMENTÁRIA", obra e endereço, orçamento, regime, BDI, responsável técnico e registro, data de emissão, a planilha com os mesmos valores da tela (com o cabeçalho da tabela repetido em cada página) e, no fim, linha de assinatura com nome e registro do responsável. Botões, campos, janelas e memórias de cálculo não aparecem.
- **RN-34** — *(v1.3)* A planilha **não tem coluna de data-base**. Cada item continua guardando a própria data-base (RN-03), que aparece ao abrir o item. O cabeçalho do orçamento mostra uma linha **"Referências:"** com cada fonte usada e suas datas-base, uma vez só: fontes em ordem alfabética (sem diferenciar maiúsculas) e, para cada fonte, as datas da mais antiga para a mais nova — ex.: "GOINFRA 09/2026 · SINAPI 10/2026 e 11/2026". Se o orçamento não tem itens, a linha não aparece. Vale para a tela, a impressão (RN-33) e o Excel (RN-23), que passa a ter a linha de referências e o regime no cabeçalho e não tem mais a coluna Data-base.
- **RN-35** — *(nova)* A importação da GOINFRA é **semiautomática**. O administrador baixa os dois relatórios "Composição do Serviço" de Obras Civis (com e sem desoneração), renomeia para `GOINFRA-AAAA-MM-com-desoneracao.xls` e `GOINFRA-AAAA-MM-sem-desoneracao.xls` e os coloca na pasta `dados`. O sistema lê a tabela, o regime e a data-base **de dentro** do arquivo. A importação é **recusada**, sem alterar a base, se:
  - faltar um dos dois arquivos do mês;
  - o regime ou o mês do nome for diferente do conteúdo;
  - a tabela não for a de Obras Civis;
  - o relatório tiver BDI diferente de 0%;
  - houver menos de 1.500 serviços, código repetido, ou serviço sem descrição, unidade ou preço;
  - os dois arquivos tiverem códigos, descrições ou unidades diferentes;
  - o mês for anterior ao da base atual;
  - o formato for desconhecido.

  Uma falha gera aviso por e-mail ao administrador.

- **RN-36** — *(v1.5)* **Base de insumos.** O sistema guarda os insumos do **SINAPI** (Goiás) e da **GOINFRA**, só do mês mais recente: código, descrição, unidade, classificação, preço não desonerado, preço desonerado e data-base. Se um insumo do SINAPI não tem preço em Goiás, o sistema usa o preço de **São Paulo** e o identifica como **SINAPI-SP**. A importação usa os mesmos arquivos e o mesmo push das composições e troca tudo de uma vez: se uma parte falhar, nada muda.
- **RN-37** — *(v1.5)* **Composição própria.** Cada usuário tem as suas CPUs, que valem para todas as suas obras. Campos obrigatórios: código (único por usuário, ex.: CPUI003), descrição e unidade. A CPU tem quatro grupos: **Equipamentos, Mão de obra, Materiais e Serviços**.
- **RN-38** — *(v1.5)* **Itens da CPU.** O usuário busca insumos e composições das bases ou digita um item de outra fonte (ORSE, SICRO, cotação). Cada item guarda fonte, código (opcional), descrição, unidade, coeficiente, data-base e os **dois preços**: não desonerado e desonerado. No item digitado, o segundo preço começa igual ao primeiro. Coeficiente e preços são maiores que zero; o coeficiente aceita várias casas decimais, e o preço, no máximo 2. Qualquer grupo aceita insumo ou composição: em **Mão de obra**, o padrão é a **composição "com encargos complementares"** (ex.: SINAPI 88309) e, em **Equipamentos**, a composição de CHP ou CHI. Na busca desses dois grupos, as composições aparecem primeiro, e os insumos vêm depois, identificados como "insumo".
- **RN-39** — *(v1.5)* **Cálculo da CPU.** Total do item = **TRUNCAR(coeficiente × preço; 2)**. Custo da CPU = soma dos totais de **todos** os itens, um valor para cada regime. Os valores são calculados pelo banco e nunca gravados. O BDI não entra na CPU, só no orçamento. O orçamento continua usando ARRED (RN-20).
- **RN-40** — *(v1.5)* **CPU no orçamento.** Na janela de serviço, as CPUs aparecem num terceiro grupo da busca, **PRÓPRIA**. Ao escolher uma, o sistema preenche fonte PRÓPRIA, código, descrição, unidade, o custo do regime do orçamento e a data-base **mais recente** entre os itens da CPU. **Insumos não aparecem na busca do orçamento**: só entram por meio de uma CPU.
- **RN-41** — *(v1.5)* **Mudanças na CPU.** Editar uma CPU **não muda** os orçamentos que já a usam. O botão "Atualizar preços" passa a incluir os itens PRÓPRIA, com a mesma prévia, e o "Comparar regimes" usa o custo atual da CPU em cada regime. Na própria CPU, um botão atualiza os preços dos itens SINAPI, SINAPI-SP e GOINFRA pela base atual, também com prévia. Uma CPU pode ser excluída mesmo se já foi usada, porque o orçamento guarda o próprio preço.
- **RN-42** — *(v1.5)* **Copiar da base.** O usuário pode criar uma CPU a partir de uma composição do SINAPI ou da GOINFRA, com todos os itens e coeficientes, e alterar o que quiser. A cópia recebe código e nome próprios. Se algum item não tiver preço, ele vem marcado, e a CPU só pode ser usada no orçamento depois de o preço ser preenchido.
- **RN-43** — *(v1.5)* **Composição com custo zero.** Composições que o SINAPI publica com custo **0,00** são tratadas como **"sem preço"** na busca, no comparativo e na atualização de preços. São 2.208 das 10.757 no SINAPI 11/2026. Por isso, o limite da RN-27 (recusar arquivo com mais de 5% sem preço) passa para **30%**, contando os zeros.

---

## 7. Critérios de aceitação

### 1. Login
**CA-1.1 — login válido**
Dado que o usuário André está cadastrado,
quando ele entra com e-mail e senha corretos,
então ele vê a lista das obras dele.

**CA-1.2 — senha errada**
Dado que o usuário André está cadastrado,
quando ele tenta entrar com a senha errada,
então o sistema mostra "E-mail ou senha inválidos" e não dá acesso.

**CA-1.3 — isolamento de dados**
Dado que a usuária Maria cadastrou a obra "Praça X",
quando o André faz login,
então a obra "Praça X" não aparece na lista dele.

### 2. Obras
**CA-2.1 — cadastro válido**
Dado que o André está logado,
quando ele cadastra a obra com nome "Praça Jardins do Cerrado" e endereço "APM 05, Goiânia",
então a obra "Praça Jardins do Cerrado" aparece na lista de obras dele.

**CA-2.2 — cadastro sem endereço**
Dado que o André está logado,
quando ele cadastra a obra com nome "Praça Jardins do Cerrado" mas não informa o endereço,
então o sistema mostra "Informe o endereço da obra" e a obra não aparece na lista.

### 3. Orçamentos
**CA-3.1 — criar orçamento**
Dado que o André tem a obra "Praça da Criança",
quando ele cria o orçamento "R00",
então o orçamento "R00" aparece na obra, sem itens e com total de R$ 0,00.

**CA-3.2 — orçamento sem nome**
Dado que o André tem a obra "Praça da Criança",
quando ele tenta criar um orçamento sem informar o nome,
então o sistema mostra "Informe o nome do orçamento" e o orçamento não é criado.

**CA-3.3 — orçamento sem obra**
Dado que um pedido de criação de orçamento não indica nenhuma obra,
quando esse pedido chega ao sistema,
então o sistema mostra "Selecione a obra do orçamento" e o orçamento não é criado.

### 3B. Etapas
**CA-3B.1 — criar etapa**
Dado que o orçamento R00 está cadastrado e sem nenhuma etapa,
quando o André adiciona a etapa "Serviços Preliminares",
então a etapa aparece como "1. Serviços Preliminares", com subtotal de R$ 0,00.

**CA-3B.2 — excluir etapa com itens**
Dado que a etapa "1. Serviços Preliminares" tem o item 1.1 (limpeza de calçada),
quando o André tenta excluir a etapa,
então o sistema mostra "Não é possível excluir: há serviços adicionados na etapa", e a etapa e o item 1.1 continuam aparecendo.

### 4. Itens
**CA-4.1 — adicionar item na etapa**
Dado que o orçamento R00 tem a etapa "1. Serviços Preliminares" criada e vazia,
quando o André adiciona um item com:
- fonte: SINAPI
- data-base: 10/2026
- código: EX001
- descrição: Limpeza de calçada
- unidade: m²
- quantidade: 500,00
- preço unitário: R$ 2,50
- memória de cálculo: área externa ao prédio totalizando 500 m²

então o item aparece com o número 1.1, o total do item é R$ 1.250,00 e o subtotal da etapa 1 é R$ 1.250,00.

**CA-4.2 — item sem quantidade**
Dado que o orçamento R00 tem a etapa "1. Serviços Preliminares",
quando o André adiciona o item "Poda de árvore" sem informar a quantidade,
então o sistema mostra "Informe a quantidade do item" e o item não é adicionado.

**CA-4.3 — editar quantidade**
Dado que o item 1.1 tem 500 m² a R$ 2,50 (total R$ 1.250,00) e é o único da etapa 1,
quando o André altera a quantidade para 600,
então o total do item passa a R$ 1.500,00 e o subtotal da etapa 1 passa a R$ 1.500,00.

**CA-4.4 — excluir item e renumerar**
Dado que a etapa 1 tem o item 1.1 (R$ 1.250,00) e o item 1.2 "Placa de obra" (R$ 800,00), com subtotal de R$ 2.050,00,
quando o André exclui o item 1.1,
então a "Placa de obra" passa a ser o item 1.1 e o subtotal da etapa passa a R$ 800,00.

**CA-4.5 — data-base em formato inválido**
Dado que o orçamento R00 tem a etapa "1. Serviços Preliminares",
quando o André adiciona um item com data-base "out/2026",
então o sistema mostra "Informe a data-base no formato MM/AAAA (ex.: 10/2026)" e o item não é adicionado.

### 5. Cálculos
**CA-5.1 — total do item**
Dado um orçamento com uma etapa,
quando o André adiciona um item com quantidade 10 e preço unitário R$ 35,00,
então o total do item aparece como R$ 350,00.

**CA-5.2 — total do orçamento com duas etapas**
Dado um orçamento com a etapa 1 (subtotal R$ 350,00),
quando o André cria a etapa 2 e adiciona um item com quantidade 2,5 e preço R$ 100,00,
então o subtotal da etapa 2 é R$ 250,00 e o total do orçamento é R$ 600,00.

**CA-5.3 — quantidade zero**
Dado um orçamento com uma etapa,
quando o André tenta adicionar um item com quantidade 0,
então o sistema mostra "A quantidade deve ser maior que zero" e o item não é salvo.

**CA-5.4 — arredondamento igual ao ARRED do Excel**
Dado um orçamento com uma etapa vazia,
quando o André adiciona um item com quantidade 0,5 e preço unitário R$ 2,01,
então o total do item aparece como R$ 1,01 (e não R$ 1,00).

**CA-5.5 — subtotal soma valores arredondados**
Dado uma etapa vazia,
quando o André adiciona três itens, cada um com quantidade 0,333 e preço unitário R$ 1,00,
então cada item aparece com quantidade 0,333 e total de R$ 0,33, e o subtotal da etapa é R$ 0,99.

**CA-5.6 — preço com mais de 2 casas**
Dado um orçamento com uma etapa,
quando o André tenta adicionar um item com preço unitário 2,505,
então o sistema mostra "O preço unitário deve ter no máximo 2 casas decimais" e o item não é salvo.

**CA-5.7 — quantidade com muitas casas decimais**
Dado um orçamento com uma etapa vazia,
quando o André adiciona um item com quantidade 0,112345 e preço unitário R$ 1.250.000,00,
então o item aparece com quantidade 0,112345 e total de R$ 140.431,25.

### 6. Consulta
**CA-6.1 — lista de orçamentos da obra**
Dado que a obra "Praça da Criança" tem o orçamento R00 com o item 1.1 (R$ 1.250,00),
quando o André abre a obra,
então ele vê o orçamento "R00" na lista, com total de R$ 1.250,00.

**CA-6.2 — detalhes do orçamento**
Dado o mesmo orçamento R00,
quando o André abre o R00,
então ele vê a etapa "1. Serviços Preliminares" com subtotal de R$ 1.250,00 e, dentro dela, o item 1.1: SINAPI · 10/2026 · EX001 · Limpeza de calçada · m² · 500,00 · R$ 2,50 · R$ 1.250,00.

**CA-6.4 — aparência de planilha**
Dado o orçamento R00 com a etapa "Serviços Preliminares" e os itens 1.1 (Limpeza de calçada, R$ 1.250,00) e 1.2 (Placa de obra, R$ 800,00),
quando o André abre o R00,
então ele vê uma tabela com as colunas Item, Fonte, Código, Descrição, Unid., Quant., Preço unit. (R$), Preço unit. c/ BDI (R$) e Total c/ BDI (R$) *(sem Data-base desde a v1.3)*; a linha "1 — SERVIÇOS PRELIMINARES — 2.050,00" em negrito; as linhas 1.1 e 1.2 abaixo dela; e a linha final "TOTAL c/ BDI — 2.050,00" em negrito (com BDI de 0%).

**CA-6.3 — obra sem orçamentos**
Dado que a obra "Parque Mutirama" não tem orçamentos,
quando o André abre a obra,
então ele vê a mensagem "Nenhum orçamento cadastrado" e o botão "Criar orçamento".

### 7. Tela do orçamento (v0.6)
**CA-7.1 — formulários ocultos**
Dado que o André abriu um orçamento,
quando a tela carrega,
então ele vê a planilha e o botão "+ Adicionar" acima dela, à direita, e nenhum formulário aparece.

**CA-7.2 — menu do botão**
Dado o orçamento aberto,
quando o André clica em "+ Adicionar",
então aparecem as opções "Etapa" e "Serviço".

**CA-7.3 — adicionar etapa pela janela**
Dado o orçamento aberto,
quando o André escolhe "Etapa", informa "Serviços Preliminares" e salva,
então a janela fecha e a etapa aparece na planilha.

**CA-7.4 — adicionar serviço pela janela**
Dado um orçamento com a etapa "1. Serviços Preliminares",
quando o André escolhe "Serviço", preenche os dados do CA-4.1 e salva,
então a janela fecha e o item 1.1 aparece na planilha com total de R$ 1.250,00.

**CA-7.5 — cancelar**
Dado que a janela de etapa ou de serviço está aberta e preenchida,
quando o André clica em "Cancelar",
então a janela fecha e nada é salvo.

**CA-7.6 — serviço sem etapa**
Dado um orçamento sem nenhuma etapa,
quando o André clica em "+ Adicionar",
então a opção "Serviço" aparece desabilitada, com o aviso "Crie uma etapa primeiro".

**CA-7.7 — erro dentro da janela**
Dado que a janela de serviço está aberta,
quando o André salva sem informar a quantidade,
então a mensagem "Informe a quantidade do item" aparece dentro da janela, e a janela continua aberta com os dados digitados.

**CA-7.8 — editar serviço**
Dado que o item 1.1 existe,
quando o André abre o item e clica em "Editar",
então a janela abre já preenchida, com o título "Editando item 1.1".

### 8. BDI (v0.7)
**CA-8.1 — orçamento começa com BDI zero**
Dado que o André criou o orçamento "R00",
quando ele abre o orçamento,
então ele vê "BDI: 0,00%", e o item 1.1 (500 × R$ 2,50) aparece com preço c/ BDI de R$ 2,50 e total c/ BDI de R$ 1.250,00.

**CA-8.2 — arredondamento no preço unitário (o "Jeito A")**
Dado um orçamento com BDI de 25,00% e uma etapa vazia,
quando o André adiciona um item com quantidade 3 e preço unitário R$ 0,33,
então o item aparece com preço c/ BDI de R$ 0,41 e total c/ BDI de R$ 1,23 (e não R$ 1,24).

**CA-8.3 — alterar o BDI recalcula tudo**
Dado o orçamento R00 com BDI de 0% e o item 1.1 (500 × R$ 2,50, total R$ 1.250,00),
quando o André altera o BDI para 25,73,
então o item 1.1 passa a ter preço c/ BDI de R$ 3,14 e total c/ BDI de R$ 1.570,00, e o subtotal da etapa e o TOTAL c/ BDI passam a R$ 1.570,00.

**CA-8.4 — BDI com mais de 2 casas**
Dado o orçamento R00,
quando o André tenta salvar o BDI 2,505,
então o sistema mostra "O BDI deve ter no máximo 2 casas decimais" e o BDI não muda.

**CA-8.5 — BDI vazio ou negativo**
Dado o orçamento R00,
quando o André tenta salvar o BDI vazio, ou com valor -1,
então o sistema mostra "Informe o BDI" (vazio) ou "O BDI não pode ser negativo" (-1), e o BDI não muda.

### 9. Duplicar orçamento (v0.8)
**CA-9.1 — duplicar**
Dado que a obra tem o orçamento R00 com BDI de 25%, 2 etapas e 4 itens, com TOTAL c/ BDI de R$ 126.856,32,
quando o André clica em "Duplicar" no R00 e informa o nome "R01",
então o R01 aparece na lista da obra com total de R$ 126.856,32 e, ao abri-lo, tem o BDI de 25% e as mesmas etapas e itens, com a mesma numeração.

**CA-9.2 — cópia independente**
Dado o R01 criado como cópia do R00,
quando o André altera a quantidade de um item do R01,
então o total do R01 muda e o total do R00 continua igual.

**CA-9.3 — nome vazio**
Dado a obra com o orçamento R00,
quando o André clica em "Duplicar" e confirma sem informar o nome,
então o sistema mostra "Informe o nome do orçamento" e nenhuma cópia é criada.

**CA-9.4 — cancelar**
Dado que o André clicou em "Duplicar",
quando ele clica em "Cancelar",
então nenhuma cópia é criada.

**CA-9.5 — orçamento de outro usuário**
Dado que a Maria tem um orçamento,
quando um pedido para duplicar esse orçamento é feito com o login do André,
então o banco recusa com "Orçamento não encontrado" e nenhuma cópia é criada.

### 10. Aparência (v0.8)
**CA-10.1 — planilha destacada**
Dado o orçamento R00 aberto,
quando a tela carrega,
então o cabeçalho tem fundo azul e texto branco, as linhas de etapa e a linha de TOTAL aparecem destacadas, e todos os valores continuam iguais aos de antes.

**CA-10.2 — celular**
Dado o orçamento aberto no celular,
quando a planilha não cabe na largura da tela,
então ela pode ser rolada para o lado, sem colunas espremidas.

### 11. Exportar para Excel (v0.9)
**CA-11.1 — exportar**
Dado o orçamento R00 aberto, com BDI de 25% e TOTAL c/ BDI de R$ 126.856,32,
quando o André clica em "Exportar Excel",
então o navegador baixa o arquivo "Obra - R00.xlsx" e, ao abrir no Excel, a planilha mostra as mesmas etapas, itens e valores da tela, com TOTAL c/ BDI de 126.856,32.

**CA-11.2 — fórmulas vivas**
Dado o arquivo exportado aberto no Excel,
quando o André muda a quantidade de um item,
então o total do item, o subtotal da etapa e o TOTAL são recalculados pelo próprio Excel, com ARRED de 2 casas.

**CA-11.3 — BDI na planilha**
Dado o arquivo exportado aberto no Excel,
quando o André muda o BDI no cabeçalho da planilha,
então todos os preços c/ BDI e totais são recalculados.

### 12. SINAPI e regime (v1.0)
**CA-12.1 — regime padrão**
Dado um orçamento criado antes da v1.0,
quando o André o abre,
então o cabeçalho mostra "Regime: Não desonerado".

**CA-12.2 — busca por código**
Dado o orçamento em regime não desonerado e a base SINAPI 11/2026 importada,
quando o André abre a janela de serviço e digita "94990" na busca,
então a composição 94990 aparece na lista com o preço de R$ 1.008,16.

**CA-12.3 — busca por palavras, sem acento**
Dado a janela de serviço aberta,
quando o André digita "calcada concreto execucao",
então a lista mostra composições cuja descrição contém "CALÇADA", "CONCRETO" e "EXECUÇÃO", entre elas a 94990.

**CA-12.4 — escolher preenche os campos**
Dado o orçamento em regime desonerado,
quando o André escolhe a 94990 na lista,
então os campos ficam: fonte SINAPI, código 94990, data-base 11/2026, unidade M3 e preço unitário 991,48; e, ao informar a quantidade e salvar, o item aparece na planilha.

**CA-12.5 — trocar o regime não reprecifica**
Dado um item SINAPI já lançado com o preço não desonerado,
quando o André troca o regime do orçamento para desonerado,
então o preço do item lançado continua o mesmo.

**CA-12.6 — base só de leitura**
Dado o André logado,
quando ele tenta alterar ou apagar uma composição da base SINAPI pelo sistema,
então o banco recusa.

**CA-12.7 — importação semiautomática**
Dado a base com data-base 11/2026,
quando o André coloca o arquivo SINAPI-2026-12-formato-xlsx.zip na pasta `dados` e faz push,
então o GitHub mostra a importação concluída, a base passa a ter só as composições de 12/2026, e os orçamentos existentes continuam com os mesmos valores.

### 13. Curva ABC, comparativo e atualização (v1.1)
Orçamento de teste **"TESTE FASE C"**, BDI 25%, regime não desonerado, base SINAPI 11/2026:

| Etapa | Fonte | Código | Data-base | Descrição | Unid. | Quant. | Preço unit. |
|---|---|---|---|---|---|---|---|
| 1 | SINAPI | 104658 | 11/2026 | (da busca) | M2 | 100 | 187,55 |
| 1 | SINAPI | 94990 | 11/2026 | (da busca) | M3 | 5 | 1.008,16 |
| 2 | SINAPI | 104658 | 11/2026 | (da busca) | M2 | 50 | 187,55 |
| 2 | Cotação | (vazio) | 11/2026 | Placa de obra | UN | 1 | 2.000,00 |
| 2 | SINAPI | 87292 | 10/2026 | (da busca) | M3 | 2 | 700,00 |
| 2 | SINAPI | 99999999 | 11/2026 | Código inexistente | UN | 1 | 100,00 |

TOTAL c/ BDI: R$ 45.842,00.

**CA-13.1 — Curva ABC**
Dado o orçamento TESTE FASE C,
quando o André clica em "Curva ABC",
então aparecem 5 linhas, nesta ordem: 104658 (quant. 150, total 35.166,00, 76,71%, acum. 76,71%, **A**); 94990 (6.301,00, 13,75%, acum. 90,46%, **A**); Placa de obra (2.500,00, 5,45%, acum. 95,91%, **B**); 87292 (1.750,00, 3,82%, acum. 99,73%, **C**); 99999999 (125,00, 0,27%, acum. 100,00%, **C**).

**CA-13.2 — orçamento sem itens**
Dado um orçamento sem itens,
quando o André abre a tela,
então os botões "Curva ABC", "Comparar regimes" e "Atualizar preços" ficam desativados.

**CA-13.3 — comparativo**
Dado o orçamento TESTE FASE C,
quando o André clica em "Comparar regimes", informa BDI 25 (não desonerado) e 28 (desonerado) e clica em "Comparar",
então aparecem: base 11/2026; não desonerado R$ 46.023,72; desonerado R$ 46.512,69; mais vantajoso **não desonerado**, diferença de R$ 488,97; 4 itens comparados pela base; com o mesmo preço nos dois: 2.2, 2.4.

**CA-13.4 — BDI inválido no comparativo**
Dado a janela do comparativo aberta,
quando o André informa BDI -1 em um dos regimes e clica em "Comparar",
então o sistema mostra "O BDI não pode ser negativo" e nenhum resultado aparece.

**CA-13.5 — comparativo não grava**
Dado que o André fez o comparativo do CA-13.3,
quando ele fecha a janela,
então o orçamento continua com BDI 25%, regime não desonerado e TOTAL c/ BDI de R$ 45.842,00.

**CA-13.6 — prévia da atualização**
Dado o orçamento TESTE FASE C,
quando o André clica em "Atualizar preços",
então a prévia mostra 5 itens: 2.3 (87292) "Será atualizado" de 700,00 · 10/2026 para 772,69 · 11/2026; 2.4 (99999999) "Código não encontrado na base"; 1.1, 1.2 e 2.1 "Já atualizado"; e o botão diz "Atualizar 1 item".

**CA-13.7 — cancelar a atualização**
Dado a prévia aberta,
quando o André clica em "Cancelar",
então nenhum item muda e o TOTAL c/ BDI continua R$ 45.842,00.

**CA-13.8 — confirmar a atualização**
Dado a prévia do CA-13.6,
quando o André clica em "Atualizar 1 item",
então aparece "1 item atualizado para a base atual.", o item 2.3 passa a ter preço 772,69 e data-base 11/2026, e o TOTAL c/ BDI passa a R$ 46.023,72.

**CA-13.9 — nada a atualizar**
Dado o orçamento já atualizado no CA-13.8,
quando o André abre de novo "Atualizar preços",
então o botão diz "Nada a atualizar" e fica desativado.

**CA-13.10 — orçamento de outro usuário**
Dado que a Maria tem um orçamento,
quando um pedido para atualizar os preços desse orçamento é feito com o login do André,
então o banco recusa com "Orçamento não encontrado" e nada muda.


### 14. Excluir obra e orçamento vazios (v1.2)
**CA-14.1 — excluir orçamento vazio**
Dado a obra com o orçamento "R99" sem nenhuma etapa,
quando o André clica em "Excluir" no R99 e confirma,
então o R99 some da lista.

**CA-14.2 — orçamento com etapa**
Dado o orçamento "R98" com uma etapa (mesmo sem itens),
quando o André clica em "Excluir" e confirma,
então o sistema mostra "Não é possível excluir: o orçamento tem etapas" e o R98 continua na lista.

**CA-14.3 — cancelar**
Dado o orçamento R99 vazio,
quando o André clica em "Excluir" e cancela a confirmação,
então nada é excluído.

**CA-14.4 — excluir obra vazia**
Dado a obra "Obra Teste Exclusão" sem nenhum orçamento,
quando o André clica em "Excluir" e confirma,
então a obra some da lista "Minhas obras".

**CA-14.5 — obra com orçamento**
Dado uma obra com pelo menos um orçamento,
quando o André clica em "Excluir" e confirma,
então o sistema mostra "Não é possível excluir: a obra tem orçamentos" e a obra continua na lista.

**CA-14.6 — dados de outro usuário**
Dado que a Maria tem uma obra vazia e um orçamento vazio,
quando um pedido para excluí-los é feito com o login do André,
então nada é excluído.

### 15. Responsável técnico e impressão (v1.2)
**CA-15.1 — dados do responsável**
Dado o orçamento R00 aberto,
quando o André clica em "Editar dados", informa "André Naves Machado", "CREA-GO 12345/D" e "Prefeitura de Goiânia" e salva,
então o cabeçalho mostra os três dados e, ao sair e abrir de novo, eles continuam lá.

**CA-15.2 — duplicar copia os dados**
Dado o R00 com os dados do CA-15.1,
quando o André duplica o R00 como "R01",
então o R01 mostra o mesmo responsável, registro e órgão.

**CA-15.3 — imprimir / PDF**
Dado o R00 com os dados do CA-15.1,
quando o André clica em "Imprimir / PDF",
então a pré-visualização sai em A4 paisagem com "PREFEITURA DE GOIÂNIA", "PLANILHA ORÇAMENTÁRIA", obra, orçamento, regime, BDI, responsável, registro e data de emissão no topo; a planilha com os mesmos valores e TOTAL c/ BDI da tela; o cabeçalho da tabela repetido em cada página; a assinatura no fim; e nenhum botão, campo ou memória de cálculo.

**CA-15.4 — sem responsável**
Dado um orçamento sem os dados do responsável,
quando o André imprime,
então o topo mostra "Responsável técnico: (não informado)" e a assinatura sai com "Responsável técnico" embaixo da linha.


### 16. Referências no cabeçalho (v1.3)
**CA-16.1 — uma fonte, uma data**
Dado o orçamento "R00 – Reforma completa" da obra Praça Demonstração (itens SINAPI 11/2026 e um item de Cotação 11/2026),
quando o André o abre,
então o cabeçalho mostra "Referências: Cotação 11/2026 · SINAPI 11/2026" e a planilha não tem a coluna Data-base.

**CA-16.2 — várias fontes e datas**
Dado esse orçamento,
quando o André adiciona um item com fonte "GOINFRA" e data-base 09/2026 e altera a data-base de um item SINAPI para 10/2026,
então o cabeçalho mostra "Referências: Cotação 11/2026 · GOINFRA 09/2026 · SINAPI 10/2026 e 11/2026".

**CA-16.3 — data-base ao abrir o item**
Dado o orçamento aberto,
quando o André clica num item,
então aparecem a data-base e a memória de cálculo do item.

**CA-16.4 — impressão e Excel**
Dado o orçamento do CA-16.2,
quando o André imprime e exporta para Excel,
então os dois trazem a mesma linha de referências no topo, sem a coluna Data-base, e o TOTAL c/ BDI do Excel é igual ao da tela.

**CA-16.5 — títulos estreitos**
Dado o orçamento aberto numa tela de computador,
quando a planilha carrega,
então os títulos "Preço unit. (R$)", "Preço unit. c/ BDI (R$)" e "Total c/ BDI (R$)" quebram em duas linhas e a planilha cabe sem rolar para o lado.

### 17. Base GOINFRA (v1.4)

**CA-17.1 — o SINAPI não se perde**
Dado a base SINAPI 11/2026 com 10.757 composições,
quando a tabela única é criada,
então as 10.757 continuam lá, a 94990 continua com 1.008,16 (não desonerado) e 991,48 (desonerado), e os CA-12.2 a CA-12.6 e CA-13.3 a CA-13.10 continuam passando.

**CA-17.2 — importar a GOINFRA**
Dado os dois arquivos GOINFRA de 08/2026 na pasta `dados`,
quando o André faz push,
então o GitHub mostra a importação concluída, com 1.955 serviços e data-base 08/2026; o 020100 fica com 5,54 (não desonerado) e 5,24 (desonerado); e o SINAPI não muda.

**CA-17.3 — arquivo faltando**
Dado só o arquivo com desoneração na pasta `dados`,
quando a importação roda,
então ela falha com uma mensagem que diz qual arquivo falta, e a base não muda.

**CA-17.4 — busca por código com zero à esquerda**
Dado um orçamento não desonerado,
quando o André busca "020100",
então aparece, no grupo GOINFRA 08/2026, "DEMOLIÇÃO MANUAL - COBERTURA TELHA METÁLICA COM TRANSPORTE ATÉ CAÇAMBA E CARGA", m2, R$ 5,54.

**CA-17.5 — busca por palavras**
Dado a janela de serviço aberta,
quando o André busca "demolicao telha metalica",
então o 020100 aparece no grupo GOINFRA, e os resultados do SINAPI, se houver, aparecem antes, no grupo deles.

**CA-17.6 — escolher preenche os campos**
Dado um orçamento em regime desonerado,
quando o André escolhe o 020100,
então os campos ficam: fonte GOINFRA, código 020100, data-base 08/2026, unidade m2 e preço unitário 5,24.

Orçamento de teste **"TESTE GOINFRA"**, BDI 25%, regime não desonerado, uma etapa:

| Item | Fonte | Código | Data-base | Descrição | Unid. | Quant. | Preço unit. | Total c/ BDI |
|---|---|---|---|---|---|---|---|---|
| 1.1 | GOINFRA | 020100 | 08/2026 | (da busca) | m2 | 100 | 5,54 | 693,00 |
| 1.2 | SINAPI | 94990 | 11/2026 | (da busca) | M3 | 5 | 1.008,16 | 6.301,00 |
| 1.3 | GOINFRA | 051023 | 07/2026 | (da busca) | m3 | 2 | 600,00 | 1.500,00 |
| 1.4 | GOINFRA | 999999 | 08/2026 | Código inexistente | un | 1 | 100,00 | 125,00 |
| 1.5 | ORSE | 00123 | 08/2026 | Serviço manual | un | 1 | 50,00 | 62,50 |

TOTAL c/ BDI: R$ 8.681,50.

**CA-17.7 — prévia com duas fontes**
Dado o orçamento TESTE GOINFRA,
quando o André clica em "Atualizar preços",
então a prévia mostra 4 itens: 1.1 e 1.2 "Já atualizado"; 1.3 "Será atualizado", de 600,00 · 07/2026 para 637,01 · 08/2026; 1.4 "Código não encontrado na base". O 1.5 não aparece.

**CA-17.8 — confirmar**
Dado a prévia do CA-17.7,
quando o André confirma,
então só o 1.3 muda e o TOTAL c/ BDI passa a R$ 8.774,02.

**CA-17.9 — comparar regimes com duas fontes**
Dado o mesmo orçamento,
quando o André compara com BDI 25 (não desonerado) e 28 (desonerado),
então aparecem: SINAPI 11/2026 e GOINFRA 08/2026; não desonerado R$ 8.774,02; desonerado R$ 8.831,59; mais vantajoso **não desonerado**, diferença de R$ 57,57; 3 itens comparados pela base; com o mesmo preço nos dois: 1.4 e 1.5.

> Os CA-17.7 a CA-17.9 usam o SINAPI 11/2026. Se o 12/2026 for importado antes do teste, os valores do 94990 precisam ser recalculados.

### 18. Composições próprias (v1.5)

**CA-18.1 — CPUI003, com os preços da planilha do CMEI Santa Fé (01/2026)**
Dado uma CPU em M2 com estes itens digitados:

| Grupo | Fonte | Código | Descrição | Unid. | Coef. | Preço | Total |
|---|---|---|---|---|---|---|---|
| Mão de obra | SINAPI | 88309 | Pedreiro | H | 0,0404 | 32,10 | 1,29 |
| Mão de obra | SINAPI | 88316 | Servente | H | 0,477119003 | 23,20 | 11,06 |
| Materiais | SINAPI | 345 | Arame galvanizado 18 BWG | KG | 0,03429 | 27,08 | 0,92 |
| Materiais | SINAPI | 4021 | Geotêxtil | M2 | 2,7 | 7,30 | 19,71 |
| Materiais | SINAPI | 4718 | Pedra britada n. 2 | M3 | 0,3 | 146,13 | 43,83 |
| Materiais | SINAPI-SP | 38051 | Tubo dreno PEAD | M | 1,05 | 6,87 | 7,21 |

então o subtotal de mão de obra é 12,35, o de materiais é 71,67 e o custo é **R$ 84,02**, igual ao da planilha.

**CA-18.2 — a mesma CPU com a base 11/2026**
Dado a CPU do CA-18.1 montada pela busca, com os mesmos coeficientes,
então o custo é **R$ 90,31** (não desonerado) e **R$ 89,71** (desonerado), e o item 38051 aparece como SINAPI-SP, com preço de R$ 6,67.

**CA-18.2B — mão de obra como composição**
Dado a CPU aberta no grupo Mão de obra,
quando o André busca "pedreiro",
então a composição 88309 "PEDREIRO COM ENCARGOS COMPLEMENTARES" aparece antes dos insumos, e os insumos vêm com a marca "insumo".

**CA-18.3 — nenhuma linha fica fora da soma**
Dado a CPUI004 da planilha digitada com os mesmos 19 itens,
então o custo é **R$ 570,71**, e não os R$ 562,16 da planilha, que deixa duas linhas fora dos subtotais.

**CA-18.4 — usar no orçamento**
Dado um orçamento não desonerado, com BDI de 23,54%,
quando o André busca a CPU do CA-18.1, escolhe e informa a quantidade 214,45,
então o item aparece com fonte PRÓPRIA, preço 84,02, preço c/ BDI 103,80 e total de R$ 22.259,91.

**CA-18.5 — insumo não entra direto no orçamento**
Dado a janela de serviço do orçamento,
quando o André busca "38051",
então o insumo não aparece.

**CA-18.6 — editar a CPU não muda o orçamento**
Dado o item do CA-18.4,
quando o André altera um coeficiente da CPU,
então o total do orçamento continua igual até ele usar "Atualizar preços" e confirmar.

**CA-18.7 — copiar da GOINFRA**
Quando o André cria uma CPU a partir da GOINFRA 020100,
então ela vem com Pedreiro (0,0225) e Servente (0,225), e custa R$ 5,54 (não desonerado) e R$ 5,24 (desonerado).

**CA-18.8 — dados de outro usuário**
Dado que a Maria tem uma CPU,
quando o André busca ou tenta abrir essa CPU,
então ela não aparece, e o banco recusa qualquer alteração.

**CA-18.9 — composição com custo zero**
Dado a composição SINAPI 100463, publicada com custo 0,00,
quando o André a busca,
então ela aparece como "sem preço", e a atualização de preços não falha por causa dela.

---

## 8. Questões em aberto

Nenhuma no momento. Decisões tomadas na versão 0.2:

1. **Cadastro de usuários:** feito apenas pelo administrador (RN-12).
2. **Editar e excluir:** o usuário edita tudo; exclui apenas itens e etapas vazias; obras e orçamentos só pelo administrador (RN-13, RN-14).
3. **Arredondamento:** ARRED(valor; 2) no total de cada item, antes de somar (RN-07).
4. **Fontes:** texto livre.
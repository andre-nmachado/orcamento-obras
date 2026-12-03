# AGENTS.md — Instruções para o agente de IA

> Este arquivo define **como** o agente deve trabalhar neste projeto. Leia-o inteiro antes de qualquer tarefa.

## Sobre o projeto

Sistema web de orçamento de obras (MVP). O dono do projeto, André, é engenheiro civil e está **aprendendo a programar**. Ele é o responsável pelo resultado e precisa entender e fiscalizar tudo o que for feito.

## Documentos de referência (ler antes de começar)

| Arquivo | Conteúdo | Autoridade |
|---|---|---|
| `spec.md` | **o que** o sistema faz: escopo, regras de negócio (RN) e critérios de aceitação (CA) | **máxima** |
| `plan.md` | **como** construir: tecnologias, banco de dados, telas e pastas | segue o `spec.md` |
| `tasks.md` | **em que ordem**: tarefas numeradas (T01, T02…) com "Pronto quando" | segue os dois acima |

Em caso de conflito, vale o `spec.md`.

## Regras de trabalho

### Escopo
1. **Siga o `spec.md`.** O que não está escrito nele não deve ser feito.
2. **Não invente funcionalidades** nem "melhorias" fora do escopo, mesmo que pareçam úteis. Sugira, mas não implemente.
3. **Não altere o `spec.md` por conta própria.** Se algo nele parecer errado ou incompleto, proponha a mudança e espere a aprovação do André.
4. **Na dúvida, pergunte.** Quando a spec não deixar algo claro, pergunte ao André o que ele decide, oferecendo sugestões com prós e contras. Não decida sozinho.

### Execução
5. **Uma tarefa por vez.** Execute apenas a tarefa do `tasks.md` que foi pedida. Não adiante tarefas seguintes.
6. **Não mexa no que já funciona.** Não apague nem reescreva código fora do escopo da tarefa atual.
7. **Não adicione bibliotecas, pacotes ou tecnologias** que não estejam no `plan.md` sem perguntar antes.
8. **Use nomes em português**, iguais aos da spec e do plano (`obras`, `orcamentos`, `etapas`, `itens`, `preco_unitario`…).

### Regras técnicas obrigatórias
9. **Valide no banco de dados**, não só na tela. Toda regra de negócio que puder ser garantida no PostgreSQL (`NOT NULL`, `CHECK`, `ON DELETE RESTRICT`, RLS) deve estar lá. A validação na tela serve apenas para avisar o usuário mais rápido.
10. **Arredondamento igual ao ARRED do Excel:** total do item = `round(quantidade * preco_unitario, 2)` com tipo `numeric` no PostgreSQL. Nunca use `float`/`real` para valores, nem arredondamento em JavaScript com `Math.round` ou `toFixed` para cálculos. O CA-5.4 (0,5 × 2,01 = 1,01) deve passar.
11. **Totais e numeração nunca são gravados**: são calculados nas views (RN-06, RN-07).

### Segurança
12. **Nunca escreva senhas, chaves ou URLs do Supabase no código** nem as envie ao Git. Elas ficam apenas no arquivo `.env.local`, que deve estar no `.gitignore`. Quem vê e altera as senhas é o André, no painel do Supabase.

### Comunicação
13. **Ao terminar cada tarefa, explique em português simples:**
    - quais arquivos foram criados ou alterados;
    - o que cada parte nova do código faz;
    - quais critérios de aceitação (CA) devem ser testados e **como testar**, passo a passo.
14. **Nunca diga que uma tarefa está pronta sem que os testes do "Pronto quando" tenham sido feitos.** Se não foi possível testar algo, diga isso claramente.

## Comandos úteis

| Ação | Comando |
|---|---|
| Instalar dependências | `npm install` |
| Rodar o sistema localmente | `npm run dev` |
| Ver o que mudou | `git status` |
| Registrar uma tarefa concluída | `git add <arquivos>` e `git commit -m "T0X: descrição"` |
| Enviar ao GitHub | `git push` |

**Mensagem de commit:** comece com o número da tarefa. Exemplo: `T08: adiciona tela de login`.

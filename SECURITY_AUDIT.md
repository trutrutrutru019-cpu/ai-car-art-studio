# Auditoria defensiva de segurança — AI Car Art Studio

## Resumo executivo

A auditoria foi realizada de forma autorizada e não destrutiva no repositório `trutrutrutru019-cpu/ai-car-art-studio` e no projeto Supabase atualmente acessível pelo conector, `ice` (`jucqvcysacxdakxrsejt`). A branch de trabalho é `security/hardening-zero-trust`. O projeto recebeu hardening de fronteira HTTP e autenticação administrativa no commit publicado `d900772`.

A auditoria encontrou e corrigiu exposição de detalhes internos em respostas HTTP, ausência de limites suficientes no proxy de ícones, controles de brute force do login administrativo e divergência do `project_id` local. Também foi aplicada diretamente no Supabase a migration `security_harden_security_definer_execute`, que remove execução direta anônima das funções sensíveis e bloqueia totalmente as funções de trigger para clientes.

O projeto ainda não deve ser declarado “zero trust” ou pronto para produção financeira. Permanecem riscos de atomicidade nas operações de saldo, drift de defaults entre código e banco, cobertura de testes RLS insuficiente e necessidade de auditoria de dependências usando o lockfile Bun.

## Correções aplicadas no repositório

Em `src/server.ts`, foram adicionados headers globais `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` e `Permissions-Policy`, além de tratamento de erro SSR sem exposição de stack trace.

Em `src/routes/api/tickers.ts`, mensagens internas foram removidas das respostas públicas; falhas retornam somente erro genérico de indisponibilidade. Em `src/routes/api/icon/$asset.ts`, foi aplicada allowlist de MIME types, timeout de upstream e limite de 2 MiB antes e depois do download.

Em `src/lib/admin.server.ts` e `src/lib/admin.functions.ts`, o token administrativo usa comparação constante e HMAC, e o login possui rate limit de cinco tentativas por janela de quinze minutos. Os testes de comparação constante, token e brute force passaram.

O painel administrativo deixou de ter rota pública `/admin`, hash, query string, atalho de teclado ou gesto de múltiplos toques. Ele usa um caminho UUID não indexado, mas esse caminho é apenas uma camada de ocultação: o acesso real continua exigindo chave do painel, senha, PIN e token HMAC validados no servidor. Nenhum valor dessas credenciais é enviado ao bundle inicial ou armazenado no frontend.

Em `supabase/config.toml`, o `project_id` foi corrigido para `jucqvcysacxdakxrsejt`, que é o único projeto listado e autorizado pelo conector atual. O identificador anterior `hgvqcuxegfjchdcjvrkq` não está mais autorizado pelo conector e não deve ser tratado como banco ativo deste checkout.

## Correção aplicada no Supabase

Foi aplicada a migration `security_harden_security_definer_execute` no projeto `jucqvcysacxdakxrsejt`:

```sql
revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.set_trade_settlement_hash() from anon, authenticated, public;
revoke execute on function public.has_role(uuid, public.app_role) from anon, public;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
```

A preservação de `authenticated` em `has_role` é intencional: as políticas RLS existentes chamam essa função para decisões administrativas. A verificação posterior mostrou que `handle_new_user` e `set_trade_settlement_hash` ficaram executáveis apenas por `postgres`/`service_role`, enquanto `has_role` ficou executável por `authenticated`, `service_role` e `postgres`, sem `anon` ou `public`.

O arquivo `AGENTS.md` proíbe editar manualmente `supabase/migrations/` e `drizzle/`; por isso, a migration foi aplicada pelo mecanismo de migration do Supabase e sua definição foi registrada neste relatório, sem criar um lockfile ou reescrever histórico publicado.

## Achados Supabase

O projeto está `ACTIVE_HEALTHY`, na região `sa-east-1`. As tabelas públicas verificadas — `user_roles`, `profiles`, `wallets`, `transactions` e `trades` — estão com RLS habilitado. As políticas observadas permitem leitura ao dono e ao administrador, inserção de perfil/transação com vínculo ao usuário autenticado e atualização de transações somente por administrador.

O Security Advisor indicou nove ocorrências de reavaliação por linha de `auth.uid()`/funções em políticas RLS. Isso é principalmente um problema de desempenho; pode ser otimizado com subqueries estáveis como `(select auth.uid())` depois de testes de regressão. Não deve ser alterado cegamente, pois as políticas também dependem de `has_role`.

Foi identificado um índice ausente para a foreign key `transactions.reviewed_by`. Esse índice deve ser criado em migration própria após confirmar o padrão de consultas administrativas. Índices reportados como não utilizados não devem ser removidos sem janela de observação, pois podem ser necessários em tráfego real.

## Riscos ainda abertos

As operações financeiras em `src/lib/account.functions.ts` realizam atualizações compensatórias fora de uma transação única. Em concorrência, isso pode causar corrida de saldo, dupla liquidação ou inconsistência após falha parcial. A correção recomendada é mover abertura, liquidação, depósito, saque e revisão para funções RPC transacionais com `update ... where` condicional, bloqueio de linha (`for update` quando apropriado), idempotência e trilha de auditoria.

Os defaults de `wallets` no banco atualmente conectado foram confirmados como `icebux = 0` e `fakebux = 0`. Há valores diferentes em versões anteriores do schema/relatório e em partes da aplicação; esse drift precisa de decisão explícita de produto, migration de normalização e teste antes de qualquer deploy financeiro.

Ainda faltam testes automatizados contra o banco para provar, com usuários dono, usuário diferente, administrador e `anon`, as operações `select`, `insert`, `update` e `delete` em todas as tabelas sensíveis. A ausência desses testes impede afirmar cobertura completa contra bypass de autorização.

O projeto usa `bun.lock`. A tentativa de instalação via npm falhou e o `pnpm audit` não é resultado válido porque não existe `pnpm-lock.yaml`; a auditoria de dependências deve ser repetida com Bun ou ferramenta compatível, sem gerar lockfiles alternativos.

O endpoint de tickers depende de upstream externo e apresentou timeout no ambiente local durante a validação; isso não foi tratado como bypass de autorização. Deve haver timeout/circuit breaker também em `fetchTickersFromExchanges` para evitar consumo indefinido de recursos quando uma exchange não responde.

## Validação executada

Os quatro testes de segurança adicionados passaram. O build de produção passou. O lint dos arquivos alterados passou; o lint global continua contendo aproximadamente 6.533 erros de Prettier preexistentes.

O servidor local respondeu `200` para `/` e enviou `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`. O asset inválido `/api/icon/<script>` respondeu `404`, sem conteúdo de imagem ou stack trace. As chamadas de tickers foram limitadas pelo upstream externo durante o teste e precisam do timeout interno mencionado acima.

## Classificação OWASP Top 10:2025

Os principais controles tratados cobrem Broken Access Control, Security Misconfiguration, Cryptographic Failures, Injection, Authentication Failures, Mishandling of Exceptional Conditions e Security Logging and Alerting Failures. A revisão de Software Supply Chain Failures permanece pendente até a auditoria do `bun.lock`; Insecure Design e Software or Data Integrity Failures permanecem parcialmente abertos por causa da atomicidade financeira e da necessidade de idempotência/auditoria.

## Referências oficiais

- [OWASP Top 10:2025](https://top10.owasp.org/2025/en/)
- [Supabase Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [Supabase Advisors](https://supabase.com/docs/guides/observability/advisors)
- [Supabase Production Security Checklist](https://supabase.com/docs/guides/security/production-checklist)

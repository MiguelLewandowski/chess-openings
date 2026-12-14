# Conta: visitante que vira conta, "Esqueci minha senha", formulários acessíveis e 404

Data: 14/12/2026. Origem: auditoria de 14/12 (B1, B3, B5, B6). Não mexe na tela da lição, nas
revisões, no quiz, no diagnóstico nem no tutorial.

## 1. Visitante que cria conta (ou entra numa) leva o progresso junto

Problema: "Criar conta" estando como visitante criava um `User` novo; o progresso ficava no
visitante, que some com o cookie.

- **Cadastro estando como visitante → conversão.** O web manda o token do visitante junto com o
  `POST /auth/register`. Se o token é de uma conta de visitante, a API **converte essa mesma
  conta** (mesmo `userId`): grava e-mail, senha e nome. A marca de visitante é o e-mail
  `@visitante.invalid` (`GuestAccount.ts`), então trocar o e-mail já tira a marca. Progresso,
  XP, sequência, envios de prática, escolhas de caminho, acessos e estilo do quiz ficam onde
  estão, porque nada muda de dono. E-mail já usado continua dando 409.
- **Login estando como visitante → mescla.** Decisão: mesclar, porque deixar o progresso para trás
  é exatamente o defeito da auditoria, e "oferecer" exigiria uma tela de escolha que o visitante
  não entende. As regras são poucas e conservadoras (função pura `planGuestMerge` no domínio):

  | Dado | Regra |
  |---|---|
  | Progresso SM-2 por exercício | Fica o mais recente (`updatedAt`). O SM-2 agenda a partir da última observação. |
  | XP | Soma. O XP do visitante foi ganho só nele; a mescla roda uma vez, porque o visitante é apagado na mesma transação. |
  | Sequência | Fica a maior das duas (já descontado o dia perdido) e a data de estudo mais recente. Pode contar um dia a menos que o real; nunca a mais. |
  | Envios de prática (idempotência) | Passam para a conta, menos os `attemptId` que já existirem nela. |
  | Escolha de caminho, acesso a curso | A conta manda; do visitante entram só as famílias/cursos que a conta não tem. |
  | Estilo do quiz | O da conta; se ela não tiver, o do visitante. |
  | Pedidos de curso | Passam para a conta. |

  Depois da mescla a conta de visitante é apagada. Tudo numa transação só.
- Token inválido, de outra conta não visitante ou ausente: cadastro e login funcionam como antes.

## 2. Esqueci minha senha

- `/esqueci-senha` (pt/en/es): campo de e-mail. `POST /auth/forgot-password` responde **sempre
  202 com o mesmo corpo**, exista ou não a conta, e o envio do e-mail corre fora da resposta
  (o tempo de resposta não denuncia quem tem conta). Visitante não recebe e-mail.
- Token: 32 bytes aleatórios em base64url, guardado só como **SHA-256** (`PasswordResetToken.tokenHash`),
  validade de **1 h**, uso único. No máximo 3 e-mails por conta por hora (contra bombardeio de
  caixa de entrada) e `@Throttle` de 3 pedidos por 15 min por visitante.
- E-mail curto em pt/en/es, remetente `Casa Philidor <contato@casaphilidor.com>`, com link
  `<WEB_ORIGIN>/redefinir-senha?token=...`.
- `/redefinir-senha?token=...`: senha nova (mín. 8) e confirmação. `POST /auth/reset-password`:
  token desconhecido, vencido ou usado → 400. Sucesso: grava a senha, marca o token como usado,
  invalida os outros tokens da conta e sobe `User.sessionVersion`; o JWT carrega `sv` e a API
  recusa token com versão velha (sessões antigas caem). O web, ao receber 401 com token, apaga o
  cookie e manda para o login.
- Envio por uma port `IMailer`. Produção: adapter SMTP (nodemailer) lendo `SMTP_HOST`,
  `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` via `requireEnv`, na hora do envio (a API
  sobe mesmo sem eles; o envio falha com erro no log). Fora de produção: adapter que guarda em
  memória e escreve o link no log. Teste e dev nunca mandam e-mail real.

## 3. Login e cadastro acessíveis

`<label htmlFor>` + `id` em cada campo, `autocomplete` (`name`, `email`, `current-password`,
`new-password`), `aria-invalid` e `aria-describedby` ligando o erro do campo, aviso geral com
`role="alert"`. Link "Esqueci minha senha" no login. Com sessão de visitante, cadastro e login
avisam que o progresso vai junto.

## 4. Página 404

Com sessão: "Ir para o painel" (`/painel`). Sem sessão: "Ir para o início" (`/`). Logo no topo.

## Migration (aditiva)

`User.sessionVersion Int @default(0)` e tabela `PasswordResetToken` (id, userId, tokenHash único,
expiresAt, usedAt, createdAt).

## Testes

- Domínio (Vitest, fakes): `planGuestMerge`, `ClaimGuestAccount`, `MergeGuestIntoAccount`,
  `RequestPasswordReset`, `ResetPassword`, texto do e-mail nos 3 idiomas.
- API (Jest/Supertest): visitante faz exercício → cadastra → mesmo id e progresso; visitante →
  login em conta existente → progresso somado e visitante apagado; esqueci senha responde igual
  para e-mail existente e inexistente; link do mailer de teste redefine; token reaproveitado → 400;
  token antigo → 401.
- Navegador (Playwright, portas 4600/4601): visitante faz lição → cria conta → painel com
  progresso; esqueci senha → link do log → redefinir → login; login/cadastro por teclado.

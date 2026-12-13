# Acesso a cursos (curso pago + código de resgate)

## Por quê

Para vender cursos (próprios e de criadores), o app precisa abrir um curso só para quem tem
direito. Hoje tudo é aberto. O checkout próprio (Asaas/Stripe) vem depois; agora entra a venda
pelo checkout do criador (Gumroad, Hotmart, Teachable), que entrega ao comprador um **código**.

## Como os melhores fazem

- **Chessable**: todo curso pago tem uma amostra grátis (as primeiras lições / "Free preview");
  o aluno estuda de verdade antes de pagar, e o resto aparece trancado na mesma trilha.
- **Teachable / Thinkific**: o criador gera cupons ou códigos em lote (uso único ou N usos, com
  validade) e manda para quem comprou fora da plataforma; o painel mostra quantos foram usados.
- **Gumroad**: cada venda gera uma *license key*; quem recebe a chave a valida num servidor, que
  conta os usos. É o mesmo desenho do nosso código: aleatório, contado no servidor.
- **Lichess / Duolingo**: o conteúdo de entrada é grátis e completo; o pago (ou o "Plus") fica
  ao lado, nunca no caminho de quem só quer experimentar. Por isso os cursos atuais seguem livres.

## Decisões

1. **Curso = família** (ou o slug da abertura sem família). Um código da Abertura do Bispo vale
   para os três caminhos dela.
2. `Opening.accessMode` (`FREE` | `PAID`, padrão `FREE`) e `Opening.freeLessonCount` (padrão 2).
   A migration não muda nenhum curso existente: todos ficam `FREE`.
3. A amostra são as `freeLessonCount` primeiras lições pela ordem (`order`) da abertura.
4. **O servidor decide.** `GET /lessons/:id` de lição paga sem direito responde **403** com
   `code: "COURSE_LOCKED"` e o curso; a tela só mostra o que a API já decidiu.
5. **Resgate exige conta real.** Visitante (conta descartável em cookie) não resgata: o acesso
   comprado sumiria com o cookie e o comprador teria pago por nada. A tela manda criar conta e
   volta para o resgate com o código.
6. Resgate **idempotente**: quem já tem o curso não gasta outro uso do código.
7. O uso do código é contado de forma atômica (`usedCount < maxUses` no próprio `UPDATE`), então
   dois resgates simultâneos não passam do limite.
8. Código: 12 caracteres em 3 grupos (`XXXX-XXXX-XXXX`), alfabeto sem letras ambíguas
   (sem 0/O, 1/I/L), ~59 bits de acaso do `crypto` do Node. Digitação é normalizada (caixa,
   espaços, hífens). Resgate com `@Throttle` de 5 por minuto.
9. Checkout próprio fica para depois: a origem do direito já tem `PURCHASE` reservada.

## Modelo

- `CourseAccess`: usuário × curso, origem (`CODE` | `ADMIN` | `PURCHASE`), código usado, data.
- `AccessCode`: código, curso, usos máximos, usos feitos, validade opcional, quem gerou, nota.

## API

| Rota | Quem | O quê |
|---|---|---|
| `POST /access/redeem` | conta real | resgata um código |
| `POST /admin/access-codes` | ADMIN | gera lote (até 1000) |
| `GET /admin/access-codes?course=` | ADMIN | lista códigos e uso |
| `PATCH /admin/courses/:course/access` | ADMIN | marca o curso livre/pago e a amostra |
| `PUT /admin/course-access` | ADMIN | concede acesso a um e-mail |
| `DELETE /admin/course-access?course=&email=` | ADMIN | revoga |

Erros do resgate: 404 `ACCESS_CODE_INVALID`, 410 `ACCESS_CODE_EXPIRED`,
409 `ACCESS_CODE_EXHAUSTED`, 403 `GUEST_CANNOT_REDEEM`.

## Plano

1. Domínio (test-first): `CourseAccess` (regra "pode abrir esta lição?"), `AccessCode`
   (gerar/normalizar), ports, casos de uso `RedeemAccessCode`, `GenerateAccessCodes`,
   `GrantCourseAccess`.
2. Prisma: schema + migration.
3. API: adapters, módulo `access`, trava no `LessonService`, `access` no read-model das
   aberturas; e2e.
4. Web: cadeado e bloco "Desbloqueie o curso completo", `/resgatar?codigo=`, cadastro/entrada
   que voltam ao destino, painel admin com CSV.

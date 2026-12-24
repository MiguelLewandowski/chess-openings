-- AlterTable
ALTER TABLE "User" ADD COLUMN "guestSeenAt" TIMESTAMP(3);

-- Quem já é visitante começa a contar os 30 dias agora: a sessão dele pode ter sido renovada ontem,
-- e a conta não guardava isso.
UPDATE "User" SET "guestSeenAt" = CURRENT_TIMESTAMP WHERE "email" LIKE '%@visitante.invalid';

-- Os pedidos de curso antigos guardam um código feito do endereço com um segredo que não muda, e
-- que por isso ainda poderia ser refeito. Vira um código ao acaso; o pedido continua contado.
UPDATE "CourseRequest" SET "requester" = 'visitor:' || md5(random()::text || "id") WHERE "requester" LIKE 'visitor:%';

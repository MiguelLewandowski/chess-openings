-- AlterTable
ALTER TABLE "User" ADD COLUMN     "remindersAskedAt" TIMESTAMP(3),
ALTER COLUMN "studyReminders" SET DEFAULT false;

-- A conta que já existe fica como está, ligada ou desligada, e não ouve a pergunta.
UPDATE "User" SET "remindersAskedAt" = CURRENT_TIMESTAMP WHERE "email" NOT LIKE '%@visitante.invalid';

-- O visitante nunca recebeu e-mail. Quando ele criar a conta, ela é uma conta nova: nasce desligada.
UPDATE "User" SET "studyReminders" = false WHERE "email" LIKE '%@visitante.invalid';

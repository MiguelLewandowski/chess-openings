-- As lições do começo rápido ficam abertas a todos, sem esperar a anterior. As que já existem
-- continuam como estão.
ALTER TABLE "Lesson" ADD COLUMN "quickStart" BOOLEAN NOT NULL DEFAULT false;

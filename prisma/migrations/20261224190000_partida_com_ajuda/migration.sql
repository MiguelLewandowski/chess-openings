-- A ajuda pedida em cada partida (dicas, lances desfeitos, barra de avaliação ligada) e a lição de
-- onde ela saiu. Nulo nas partidas antigas: o que elas já valeram na trilha continua valendo.
ALTER TABLE "SparringGame" ADD COLUMN "hints" INTEGER,
ADD COLUMN "undos" INTEGER,
ADD COLUMN "evalShown" BOOLEAN,
ADD COLUMN "lessonId" TEXT;

ALTER TABLE "SparringGame" ADD CONSTRAINT "SparringGame_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- O ON DELETE SET NULL acha as partidas da lição sem ler a tabela inteira.
CREATE INDEX "SparringGame_lessonId_idx" ON "SparringGame"("lessonId");

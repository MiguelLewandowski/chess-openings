-- A chave de cada lição: é por ela que uma versão nova do curso encontra a lição de antes. As que
-- já existem ficam com o próprio id (lessons:export escreve a chave no PGN).
ALTER TABLE "Lesson" ADD COLUMN "sourceKey" TEXT;
UPDATE "Lesson" SET "sourceKey" = "id";
ALTER TABLE "Lesson" ALTER COLUMN "sourceKey" SET NOT NULL;

-- O que saiu do curso não é apagado: some das telas e das revisões, e o progresso fica.
ALTER TABLE "Lesson" ADD COLUMN "retiredAt" TIMESTAMP(3);
ALTER TABLE "Exercise" ADD COLUMN "retiredAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Lesson_openingId_sourceKey_key" ON "Lesson"("openingId", "sourceKey");

-- Cada publicação de um curso, com o PGN: é o que permite voltar a uma versão anterior.
CREATE TABLE "CourseRelease" (
    "id" TEXT NOT NULL,
    "openingId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "pgn" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseRelease_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CourseRelease_openingId_number_key" ON "CourseRelease"("openingId", "number");
ALTER TABLE "CourseRelease" ADD CONSTRAINT "CourseRelease_openingId_fkey" FOREIGN KEY ("openingId") REFERENCES "Opening"("id") ON DELETE CASCADE ON UPDATE CASCADE;

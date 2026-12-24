-- A linha de que o aluno saiu numa partida volta como revisão, com o motivo.
ALTER TABLE "UserProgress" ADD COLUMN "leftBookPlayed" TEXT,
ADD COLUMN "leftBookMove" TEXT,
ADD COLUMN "leftBookAt" TIMESTAMP(3);

-- "Já sei mexer as peças" passa a valer em qualquer aparelho.
ALTER TABLE "User" ADD COLUMN "knowsMoves" TEXT;

-- AlterTable: o que escapou na prática. Só acrescenta colunas opcionais; as linhas antigas ficam nulas.
ALTER TABLE "PracticeSubmission" ADD COLUMN     "helpedMoves" JSONB,
ADD COLUMN     "missedMoves" JSONB,
ADD COLUMN     "seconds" INTEGER;

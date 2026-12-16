-- Faixa de rating (50 pontos) com índice junto do seed: o sorteio do próximo puzzle e o lote do
-- modo rápido deixam de varrer a tabela quando a faixa ou o tema têm poucos puzzles. Sem valor
-- padrão: quem grava um puzzle precisa dizer a faixa (ver puzzleBand no domínio).
ALTER TABLE "Puzzle" ADD COLUMN "band" INTEGER NOT NULL DEFAULT 0;

UPDATE "Puzzle" SET "band" = GREATEST(0, "rating" / 50);

ALTER TABLE "Puzzle" ALTER COLUMN "band" DROP DEFAULT;

CREATE INDEX "Puzzle_band_seed_idx" ON "Puzzle"("band", "seed");

-- Com a faixa, o índice de rating e o GIN de temas só atrapalhavam: o planejador os combinava num
-- bitmap que lia todos os puzzles do tema a cada faixa (~60 ms), em vez de andar no (band, seed).
DROP INDEX "Puzzle_rating_idx";
DROP INDEX "Puzzle_themes_idx";

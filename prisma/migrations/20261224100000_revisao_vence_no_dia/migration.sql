-- A revisão passa a vencer no começo do dia de Brasília (00:00 = 03:00 UTC), e não mais na hora
-- exata da última prática, com pelo menos 8 horas desde ela (reviewDueFrom, no domínio). Só as
-- datas já gravadas mudam, para a mesma regra: nenhuma linha é criada nem apagada, e o dia da
-- revisão continua o mesmo. Item nunca praticado (interval 0) fica como está.
UPDATE "UserProgress" SET "nextReview" = GREATEST(
  date_trunc('day', "nextReview" - interval '3 hours') + interval '3 hours',
  "nextReview" - make_interval(days => "interval") + interval '8 hours'
) WHERE "interval" > 0;

UPDATE "GameMistake" SET "nextReview" = GREATEST(
  date_trunc('day', "nextReview" - interval '3 hours') + interval '3 hours',
  "nextReview" - make_interval(days => "interval") + interval '8 hours'
) WHERE "interval" > 0;

UPDATE "SafetyCard" SET "nextReview" = GREATEST(
  date_trunc('day', "nextReview" - interval '3 hours') + interval '3 hours',
  "nextReview" - make_interval(days => "interval") + interval '8 hours'
) WHERE "interval" > 0;

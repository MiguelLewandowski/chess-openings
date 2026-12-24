-- O peão da lição (LessonPawn, no domínio): a casa de cada linha, a casa depois de cada prática, o
-- recorde de dias de estudo e a posição de uma marca. Tudo pode rodar de novo sem mudar nada.
ALTER TYPE "ProductEventType" ADD VALUE IF NOT EXISTS 'SESSION_DONE';
ALTER TABLE "UserProgress" ADD COLUMN IF NOT EXISTS "rank" INTEGER NOT NULL DEFAULT 4;
ALTER TABLE "PracticeSubmission" ADD COLUMN IF NOT EXISTS "rank" INTEGER;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "bestStreak" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "UserAchievement" ADD COLUMN IF NOT EXISTS "context" JSONB;

-- Os peões de quem já estudou nascem do maior intervalo que a linha alcançou, o de agora ou o de
-- uma prática guardada: 21 dias ou mais é dama (o corte de "Dominadas"), 7 ou mais a 7ª casa, 2 ou
-- mais a 6ª, senão a 5ª. Fica na 4ª só quem nunca passou da linha. O passado não diz se um lance
-- foi mostrado: na dúvida, conta a favor do aluno. GREATEST: um peão nunca volta.
UPDATE "UserProgress" AS p
SET "rank" = GREATEST(p."rank", born."rank")
FROM (
  SELECT up."id", CASE
    WHEN up."repetitions" = 0 AND done."best" IS NULL THEN 4
    WHEN GREATEST(up."interval", done."best") >= 21 THEN 8
    WHEN GREATEST(up."interval", done."best") >= 7 THEN 7
    WHEN GREATEST(up."interval", done."best") >= 2 THEN 6
    ELSE 5
  END AS "rank"
  FROM "UserProgress" up
  JOIN "Exercise" e ON e."id" = up."exerciseId" AND e."type" = 'PRACTICE' AND e."cardKind" IS NULL
  JOIN "Lesson" l ON l."id" = e."lessonId"
  JOIN "Opening" o ON o."id" = l."openingId" AND NOT o."isTutorial"
  LEFT JOIN (
    SELECT "userId", "exerciseId", MAX("intervalDays") AS "best"
    FROM "PracticeSubmission"
    WHERE "quality" >= 3
    GROUP BY 1, 2
  ) done ON done."userId" = up."userId" AND done."exerciseId" = up."exerciseId"
) born
WHERE born."id" = p."id";

-- O recorde é o maior que dá para provar: a sequência guardada, a de uma conquista de dias seguidos
-- ou o melhor trecho de dias com estudo gravado (dia de Brasília).
UPDATE "User" AS u
SET "bestStreak" = GREATEST(u."bestStreak", u."streak", proof."days")
FROM (
  SELECT "userId", MAX("days")::int AS "days"
  FROM (
    SELECT "userId", COUNT(*) AS "days"
    FROM (
      SELECT "userId", "day" - (ROW_NUMBER() OVER (PARTITION BY "userId" ORDER BY "day"))::int AS "run"
      FROM (
        SELECT DISTINCT "userId", ("at" - interval '3 hours')::date AS "day"
        FROM (
          SELECT "userId", "createdAt" AS "at" FROM "PracticeSubmission"
          UNION ALL SELECT "userId", "createdAt" FROM "PuzzleAttempt"
          UNION ALL SELECT "userId", "createdAt" FROM "SafetyAttempt"
          UNION ALL SELECT "userId", "createdAt" FROM "GameMistakeAttempt"
          UNION ALL SELECT "userId", "createdAt" FROM "CoordinateRound"
        ) study
      ) days
    ) runs
    GROUP BY "userId", "run"
    UNION ALL
    SELECT "userId", substring("key" from 8)::int FROM "UserAchievement" WHERE "key" IN ('streak-3', 'streak-7', 'streak-30')
    UNION ALL
    SELECT "id", "streak" FROM "User"
  ) candidates
  GROUP BY "userId"
) proof
WHERE proof."userId" = u."id";

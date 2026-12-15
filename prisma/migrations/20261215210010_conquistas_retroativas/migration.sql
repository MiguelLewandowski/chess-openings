-- Conquistas que os alunos antigos já tinham alcançado antes de as conquistas existirem.
-- Entram como já desbloqueadas: nunca aparecem como "conquista nova" no fim de uma lição.
-- Idempotente (ON CONFLICT): pode rodar de novo sem duplicar. Alvos iguais aos de
-- packages/domain/src/entities/Achievement.ts. "Meta batida" fica de fora: não há histórico.

-- Lições concluídas (linha de progresso fora de cartão), como findCompletedLessonIds.
INSERT INTO "UserAchievement" ("id", "userId", "key", "unlockedAt")
SELECT md5(random()::text || clock_timestamp()::text || l."userId" || k.key), l."userId", k.key, CURRENT_TIMESTAMP
FROM (
  SELECT up."userId", COUNT(DISTINCT e."lessonId") AS n
  FROM "UserProgress" up
  JOIN "Exercise" e ON e."id" = up."exerciseId"
  WHERE e."cardKind" IS NULL
  GROUP BY up."userId"
) l
JOIN (VALUES ('first-lesson', 1), ('lessons-10', 10), ('lessons-50', 50)) AS k(key, target) ON l.n >= k.target
ON CONFLICT ("userId", "key") DO NOTHING;

-- Dias seguidos: o maior trecho guardado é o da última sequência.
INSERT INTO "UserAchievement" ("id", "userId", "key", "unlockedAt")
SELECT md5(random()::text || clock_timestamp()::text || u."id" || k.key), u."id", k.key, CURRENT_TIMESTAMP
FROM "User" u
JOIN (VALUES ('streak-3', 3), ('streak-7', 7), ('streak-30', 30)) AS k(key, target) ON u."streak" >= k.target
ON CONFLICT ("userId", "key") DO NOTHING;

-- Níveis: o nível 5 começa em 1000 XP e o 10 em 4500 (cada nível custa 100 XP a mais).
INSERT INTO "UserAchievement" ("id", "userId", "key", "unlockedAt")
SELECT md5(random()::text || clock_timestamp()::text || u."id" || k.key), u."id", k.key, CURRENT_TIMESTAMP
FROM "User" u
JOIN (VALUES ('level-5', 1000), ('level-10', 4500)) AS k(key, xp) ON u."xp" >= k.xp
ON CONFLICT ("userId", "key") DO NOTHING;

-- Linha sem erro e sem dica: nota 5 numa prática registrada.
INSERT INTO "UserAchievement" ("id", "userId", "key", "unlockedAt")
SELECT md5(random()::text || clock_timestamp()::text || s."userId" || 'perfect-run'), s."userId", 'perfect-run', CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "userId" FROM "PracticeSubmission" WHERE "quality" = 5) s
ON CONFLICT ("userId", "key") DO NOTHING;

-- Curso completo: todas as lições de uma abertura concluídas.
INSERT INTO "UserAchievement" ("id", "userId", "key", "unlockedAt")
SELECT md5(random()::text || clock_timestamp()::text || f."userId" || 'course-finished'), f."userId", 'course-finished', CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT done."userId"
  FROM (
    SELECT up."userId", l."openingId", COUNT(DISTINCT l."id") AS n
    FROM "UserProgress" up
    JOIN "Exercise" e ON e."id" = up."exerciseId"
    JOIN "Lesson" l ON l."id" = e."lessonId"
    WHERE e."cardKind" IS NULL
    GROUP BY up."userId", l."openingId"
  ) done
  JOIN (SELECT "openingId", COUNT(*) AS n FROM "Lesson" GROUP BY "openingId") total
    ON total."openingId" = done."openingId" AND done.n >= total.n AND total.n > 0
) f
ON CONFLICT ("userId", "key") DO NOTHING;

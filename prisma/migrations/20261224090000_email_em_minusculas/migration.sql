-- O e-mail passa a ser guardado sempre em minúsculas e sem espaços nas pontas (a API normaliza
-- na entrada), para o mesmo endereço não abrir duas contas. Nada é apagado.

-- 1. Contas que só diferem por maiúsculas ou espaços: a mais antiga fica com o e-mail; as outras
-- continuam inteiras com um sufixo (".duplicada-<id>.invalid", domínio que nunca recebe e-mail) e
-- sem lembrete. Para achá-las: WHERE "email" LIKE '%.duplicada-%.invalid'.
UPDATE "User" u
SET "email" = lower(btrim(u."email")) || '.duplicada-' || u."id" || '.invalid', "studyReminders" = false
FROM (
  SELECT "id", row_number() OVER (PARTITION BY lower(btrim("email")) ORDER BY "createdAt", "id") AS n
  FROM "User"
) ranked
WHERE ranked."id" = u."id" AND ranked.n > 1;

-- 2. O resto só muda a forma. Depois do passo 1 não sobra colisão.
UPDATE "User" SET "email" = lower(btrim("email")) WHERE "email" <> lower(btrim("email"));

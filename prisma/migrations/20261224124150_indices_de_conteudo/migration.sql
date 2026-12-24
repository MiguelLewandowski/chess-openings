-- O Postgres não cria índice para chave estrangeira: cada lição aberta e cada capa lia a tabela
-- inteira de lances, e apagar um exercício relia a tabela por lance.
CREATE INDEX "Lesson_openingId_idx" ON "Lesson"("openingId");
CREATE INDEX "Exercise_lessonId_idx" ON "Exercise"("lessonId");
CREATE INDEX "Move_exerciseId_idx" ON "Move"("exerciseId");
CREATE INDEX "Move_parentId_idx" ON "Move"("parentId");

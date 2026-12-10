-- Recherche instantanée : index trigrammes pour les recherches « contient »
-- (ILIKE '%…%') sur les pseudos et alliances. Absents de schema.prisma (Prisma
-- ne sait pas les décrire) : ne pas lancer `prisma migrate dev`, qui les
-- supprimerait ; utiliser `prisma migrate deploy`.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "Player_nickname_trgm_idx" ON "Player" USING gin ("nickname" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Alliance_name_trgm_idx" ON "Alliance" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Alliance_tag_lower_idx" ON "Alliance" (lower("tag"));

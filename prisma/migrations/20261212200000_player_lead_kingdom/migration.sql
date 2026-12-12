-- Pistes de joueurs par royaume (les royaumes établis passent en premier)
CREATE INDEX "PlayerLead_kingdomId_idx" ON "PlayerLead"("kingdomId");

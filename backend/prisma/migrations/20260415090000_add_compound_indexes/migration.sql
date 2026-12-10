-- Session tablosu: aktif oturum sorgulama için compound index
-- (restaurantId, isActive, expiresAt) — session controller'daki
-- findUnique ve updateMany sorgularını hızlandırır
CREATE INDEX CONCURRENTLY IF NOT EXISTS "sessions_restaurant_id_is_active_expires_at_idx"
    ON "sessions" ("restaurant_id", "is_active", "expires_at");

-- Treat tablosu: bekleyen treat listeleme için compound index
-- (status, createdAt) — treat controller'daki pending/aktif sorguları hızlandırır
CREATE INDEX CONCURRENTLY IF NOT EXISTS "treats_status_created_at_idx"
    ON "treats" ("status", "created_at");

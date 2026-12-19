-- Serialize concurrent token issuance for one guild/user. Expired active rows
-- are marked expired by the atomic issuance statement before insertion.
CREATE UNIQUE INDEX "verify_tokens_active_guild_user_unique_idx"
  ON "verify_tokens" USING btree ("guild_id", "user_id")
  WHERE "status" IN ('pending', 'bot_update_pending');

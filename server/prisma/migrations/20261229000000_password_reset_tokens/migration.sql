-- Password reset tokens (only a hash of each token is stored). Safe to run twice.
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_role_account_id_idx" ON "password_reset_tokens"("role", "account_id");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_email_created_at_idx" ON "password_reset_tokens"("email", "created_at");
-- Keep it out of Supabase's public REST API; the server connects as the owner and is not affected.
ALTER TABLE "password_reset_tokens" ENABLE ROW LEVEL SECURITY;

BEGIN;

-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN     "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Subscriber" ADD COLUMN     "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Upload" ADD COLUMN     "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Domain" ADD COLUMN     "publication_id" TEXT;

-- CreateTable
CREATE TABLE "Publication" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PublicationMember" (
    "publication_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PublicationMember_pkey" PRIMARY KEY ("publication_id","author_id")
);

-- CreateTable
CREATE TABLE "PublicationInvite" (
    "id" TEXT NOT NULL,
    "publication_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),

    CONSTRAINT "PublicationInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Publication_slug_key" ON "Publication"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Publication_owner_id_key" ON "Publication"("owner_id");

-- CreateIndex
CREATE INDEX "PublicationMember_author_id_idx" ON "PublicationMember"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "PublicationInvite_token_hash_key" ON "PublicationInvite"("token_hash");

-- CreateIndex
CREATE INDEX "PublicationInvite_publication_id_email_idx" ON "PublicationInvite"("publication_id", "email");

-- CreateIndex
CREATE INDEX "Post_publication_id_status_slug_idx" ON "Post"("publication_id", "status", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_publication_id_key" ON "Setting"("publication_id");

-- CreateIndex
CREATE INDEX "Subscriber_publication_id_idx" ON "Subscriber"("publication_id");

-- CreateIndex
CREATE UNIQUE INDEX "Subscriber_email_publication_id_key" ON "Subscriber"("email", "publication_id");

-- CreateIndex
CREATE INDEX "Upload_publication_id_idx" ON "Upload"("publication_id");

-- CreateIndex
CREATE UNIQUE INDEX "Domain_publication_id_key" ON "Domain"("publication_id");

-- Copy the accounts present at migration time. New accounts opt in to publishing.
INSERT INTO "Publication" ("id", "name", "slug", "owner_id")
SELECT a."id",
       COALESCE(NULLIF(TRIM(s."site_title"), ''), NULLIF(TRIM(a."name"), ''), NULLIF(a."username", ''), 'Letterpad'),
       COALESCE(NULLIF(a."username", ''), ('legacy-' || a."id")),
       a."id"
FROM "Author" a
LEFT JOIN "Setting" s ON s."author_id" = a."id";

INSERT INTO "PublicationMember" ("publication_id", "author_id", "role")
SELECT "id", "owner_id", 'owner' FROM "Publication";

UPDATE "Post"
SET "publication_id" = (SELECT "id" FROM "Publication" WHERE "owner_id" = "Post"."author_id")
WHERE "publication_id" IS NULL;

UPDATE "Setting"
SET "publication_id" = (SELECT "id" FROM "Publication" WHERE "owner_id" = "Setting"."author_id")
WHERE "publication_id" IS NULL;

UPDATE "Domain"
SET "publication_id" = (SELECT "id" FROM "Publication" WHERE "owner_id" = "Domain"."author_id")
WHERE "publication_id" IS NULL;

UPDATE "Subscriber"
SET "publication_id" = (SELECT "id" FROM "Publication" WHERE "owner_id" = "Subscriber"."author_id")
WHERE "publication_id" IS NULL;

UPDATE "Upload"
SET "publication_id" = (SELECT "id" FROM "Publication" WHERE "owner_id" = "Upload"."author_id")
WHERE "publication_id" IS NULL;

COMMIT;

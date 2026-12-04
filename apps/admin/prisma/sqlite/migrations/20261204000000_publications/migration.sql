-- AlterTable
ALTER TABLE "Post" ADD COLUMN "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Setting" ADD COLUMN "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Subscriber" ADD COLUMN "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Upload" ADD COLUMN "publication_id" TEXT;

-- AlterTable
ALTER TABLE "Domain" ADD COLUMN "publication_id" TEXT;

-- SQLite previously omitted the tag counters read by GraphQL.
ALTER TABLE "Tag" ADD COLUMN "likes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Tag" ADD COLUMN "views" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Publication" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "PublicationMember" (
    "publication_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("publication_id", "author_id")
);

-- CreateTable
CREATE TABLE "PublicationInvite" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "publication_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "revokedAt" DATETIME,
    "acceptedAt" DATETIME
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Author" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT,
    "username" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT,
    "bio" TEXT,
    "occupation" TEXT,
    "signature" TEXT DEFAULT '',
    "company_name" TEXT,
    "avatar" TEXT,
    "social" TEXT NOT NULL DEFAULT '{}',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME,
    "verify_attempt_left" INTEGER DEFAULT 3,
    "register_step" TEXT DEFAULT '',
    "role_id" INTEGER,
    "login_type" TEXT NOT NULL DEFAULT 'credentials',
    "last_seen" DATETIME,
    "first_post_published" BOOLEAN NOT NULL DEFAULT false,
    "settings_updated" BOOLEAN NOT NULL DEFAULT false,
    "profile_updated" BOOLEAN NOT NULL DEFAULT false,
    "favourite" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "email_verified_at" DATETIME
);
INSERT INTO "new_Author" ("avatar", "bio", "company_name", "createdAt", "email", "favourite", "first_post_published", "id", "last_seen", "login_type", "name", "occupation", "password", "profile_updated", "register_step", "role_id", "settings_updated", "signature", "social", "updatedAt", "username", "verified", "verify_attempt_left") SELECT "avatar", "bio", "company_name", "createdAt", "email", "favourite", "first_post_published", "id", "last_seen", "login_type", "name", "occupation", "password", "profile_updated", "register_step", "role_id", "settings_updated", "signature", "social", "updatedAt", "username", "verified", "verify_attempt_left" FROM "Author";
DROP TABLE "Author";
ALTER TABLE "new_Author" RENAME TO "Author";
CREATE UNIQUE INDEX "Author_username_key" ON "Author"("username");
CREATE UNIQUE INDEX "Author_email_key" ON "Author"("email");
CREATE INDEX "Author_role_id_idx" ON "Author"("role_id");
CREATE INDEX "Author_username_idx" ON "Author"("username");
CREATE INDEX "Author_email_idx" ON "Author"("email");
CREATE INDEX "Author_username_password_idx" ON "Author"("username", "password");
CREATE TABLE "new_EmailDelivery" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "template_id" TEXT,
    "author_id" TEXT,
    "post_id" TEXT,
    "subscriber_id" INTEGER,
    "follower_id" TEXT,
    "following_id" TEXT,
    "delivered" INTEGER,
    "last_delivery_attempt" DATETIME,
    "createdAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME
);
INSERT INTO "new_EmailDelivery" ("author_id", "createdAt", "delivered", "id", "last_delivery_attempt", "post_id", "subscriber_id", "template_id", "updatedAt") SELECT "author_id", "createdAt", "delivered", "id", "last_delivery_attempt", "post_id", "subscriber_id", "template_id", "updatedAt" FROM "EmailDelivery";
DROP TABLE "EmailDelivery";
ALTER TABLE "new_EmailDelivery" RENAME TO "EmailDelivery";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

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

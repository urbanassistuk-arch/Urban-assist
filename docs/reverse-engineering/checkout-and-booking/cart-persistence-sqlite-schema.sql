-- ==============================================================================
-- Urban Company Android Application (com.urbanclap.urbanclap v7.6.90, build 729)
-- Component: Local Cart & Survey Persistence Database (UCDatabase)
-- Source Decompilation: classes5.dex
--   - com.urbanclap.urbanclap.ucshared.models.uccart.UCDatabase
--   - com.urbanclap.urbanclap.ucshared.models.uccart.UCDatabase_Impl
--   - com.urbanclap.urbanclap.ucshared.models.uccart.dao.j (PackageItemDao_Impl)
--   - com.urbanclap.urbanclap.ucshared.models.uccart.dao.k (QuestionDao_Impl)
-- Target Engine: SQLite 3 / Android Room Persistence Library
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Room Master Metadata Table
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `room_master_table` (
    `id` INTEGER PRIMARY KEY,
    `identity_hash` TEXT NOT NULL
);

-- ------------------------------------------------------------------------------
-- 2. Core Cart Persistence: `packageItems`
-- Model: com.urbanclap.urbanclap.ucshared.models.uccart.entity.PackageItemEntity
-- DAO: com.urbanclap.urbanclap.ucshared.models.uccart.dao.PackageItemDao
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `packageItems` (
    `itemId` TEXT NOT NULL,
    `quantity` INTEGER NOT NULL,
    `sectionId` TEXT NOT NULL,
    `categoryKey` TEXT NOT NULL,
    `cityKey` TEXT NOT NULL,
    `metaDataJson` TEXT,
    `updatedAt` INTEGER NOT NULL,
    PRIMARY KEY(`itemId`)
);

-- Performance and Scoped Isolation Indices for Cart Queries
CREATE INDEX IF NOT EXISTS `index_packageItems_categoryKey_cityKey` 
ON `packageItems` (`categoryKey`, `cityKey`);

CREATE INDEX IF NOT EXISTS `index_packageItems_updatedAt` 
ON `packageItems` (`updatedAt` DESC);

-- ------------------------------------------------------------------------------
-- 3. Questionnaire & Discovery Answers: `questions`
-- Model: com.urbanclap.urbanclap.ucshared.models.uccart.entity.QuestionEntity
-- DAO: com.urbanclap.urbanclap.ucshared.models.uccart.dao.QuestionDao
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `questions` (
    `questionId` TEXT NOT NULL,
    `questionType` TEXT NOT NULL,
    `cityKey` TEXT NOT NULL,
    `categoryKey` TEXT NOT NULL,
    `updatedAt` INTEGER NOT NULL,
    PRIMARY KEY(`questionId`)
);

CREATE INDEX IF NOT EXISTS `index_questions_categoryKey_cityKey` 
ON `questions` (`categoryKey`, `cityKey`);

-- ------------------------------------------------------------------------------
-- 4. Auxiliary Database Tables in UCDatabase
-- ------------------------------------------------------------------------------

-- App Configuration & Geofencing Settings Cache
CREATE TABLE IF NOT EXISTS `AppConfig` (
    `id` INTEGER NOT NULL,
    `appConfig` TEXT NOT NULL,
    `resourceList` TEXT,
    `localtionInfo` TEXT NOT NULL,
    `updateAndInfoDialogModel` TEXT,
    PRIMARY KEY(`id`)
);

-- Recent Search Queries & Discovery History
CREATE TABLE IF NOT EXISTS `SearchTable` (
    `_id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
    `cityKey` TEXT NOT NULL,
    `image` TEXT,
    `imageShape` TEXT,
    `title` TEXT NOT NULL,
    `subtitles` TEXT,
    `tapAction` TEXT NOT NULL,
    `analytics` TEXT
);

-- Offline / Background Download Worker Tasks
CREATE TABLE IF NOT EXISTS `TaskTable` (
    `taskId` TEXT NOT NULL,
    `taskType` INTEGER NOT NULL,
    `serializedMetaData` BLOB,
    PRIMARY KEY(`taskId`)
);

-- Video Onboarding / Safety Protocol Video Status
CREATE TABLE IF NOT EXISTS `VideoSeenRequests` (
    `requestId` TEXT NOT NULL,
    `status` TEXT NOT NULL,
    PRIMARY KEY(`requestId`)
);

-- Web / Dynamic Micro-Frontend Assets Cache Table
CREATE TABLE IF NOT EXISTS `WebResourceTable` (
    `resourceKey` TEXT NOT NULL,
    `fileHash` TEXT NOT NULL,
    `mimeType` TEXT NOT NULL,
    PRIMARY KEY(`resourceKey`)
);

-- ==============================================================================
-- 5. Authentic Room DAO DML Operations (Data Manipulation Language)
-- Extracted verbatim from Dalvik string pools and bytecode in PackageItemDao_Impl
-- ==============================================================================

-- Q1. Active Cart Query (Ordered by most recently mutated item)
-- Method: PackageItemDao.m()
-- Dalvik opcode const-string: "SELECT * FROM packageItems ORDER BY updatedAt DESC"
-- Parameters: None
-- Usage: Hydrates the in-memory cart and floating IStickyView upon market view attach.
-- ------------------------------------------------------------------------------
-- SELECT * FROM packageItems ORDER BY updatedAt DESC;

-- Q2. Atomic Item Increment Query
-- Method: PackageItemDao.n(String itemId)
-- Dalvik opcode const-string: "UPDATE packageItems SET quantity = quantity + 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ?"
-- Parameters: ?1 = itemId (TEXT)
-- Notes: Thread-safe in-place mutation without intermediate read-modify-write hazard.
-- ------------------------------------------------------------------------------
-- UPDATE packageItems SET quantity = quantity + 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ?;

-- Q3. Atomic Item Decrement Query (with Zero Quantity Guardrail)
-- Method: PackageItemDao.t(String itemId)
-- Dalvik opcode const-string: "UPDATE packageItems SET quantity = quantity - 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ? AND quantity > 0"
-- Parameters: ?1 = itemId (TEXT)
-- Notes: Enforces strictly positive quantity; prevents negative inventory under rapid double-taps.
-- ------------------------------------------------------------------------------
-- UPDATE packageItems SET quantity = quantity - 1, updatedAt = CURRENT_TIMESTAMP WHERE itemId = ? AND quantity > 0;

-- Q4. Single Item Removal Query
-- Method: PackageItemDao.o(String itemId) / PackageItemDao_Impl$b
-- Dalvik opcode const-string: "DELETE FROM `packageItems` WHERE `itemId` = ?"
-- Parameters: ?1 = itemId (TEXT)
-- Usage: Invoked when decremented item hits quantity = 0.
-- ------------------------------------------------------------------------------
-- DELETE FROM packageItems WHERE itemId = ?;

-- Q5. Scoped Category & City Guardrail Deletion Query
-- Method: PackageItemDao.s(String categoryKey, String cityKey)
-- Dalvik opcode const-string: "DELETE FROM packageItems WHERE categoryKey = ? AND cityKey = ?"
-- Parameters: ?1 = categoryKey (TEXT), ?2 = cityKey (TEXT)
-- Usage: Enforces cart locality isolation. When a user navigates to a new category
--        or changes operational city, foreign items are cleared atomically.
-- ------------------------------------------------------------------------------
-- DELETE FROM packageItems WHERE categoryKey = ? AND cityKey = ?;

-- Q6. Complete Cart Clear Query
-- Method: PackageItemDao.p()
-- Dalvik opcode const-string: "DELETE FROM packageItems"
-- Parameters: None
-- Usage: Invoked upon order placement, logout, or explicit customer "Clear Cart" confirmation.
-- ------------------------------------------------------------------------------
-- DELETE FROM packageItems;

-- Q7. Entity Insertion Adapter (Insert or Abort)
-- Method: PackageItemDao_Impl$a.createQuery()
-- Dalvik opcode const-string: "INSERT OR ABORT INTO `packageItems` (`itemId`,`quantity`,`sectionId`,`categoryKey`,`cityKey`,`metaDataJson`,`updatedAt`) VALUES (?,?,?,?,?,?,?)"
-- Parameters:
--   ?1: itemId (TEXT NOT NULL)
--   ?2: quantity (INTEGER NOT NULL)
--   ?3: sectionId (TEXT NOT NULL)
--   ?4: categoryKey (TEXT NOT NULL)
--   ?5: cityKey (TEXT NOT NULL)
--   ?6: metaDataJson (TEXT NULLABLE - serialized variants, add-ons, pricing options)
--   ?7: updatedAt (INTEGER NOT NULL - epoch milliseconds timestamp)
-- ------------------------------------------------------------------------------
-- INSERT OR ABORT INTO `packageItems` (`itemId`,`quantity`,`sectionId`,`categoryKey`,`cityKey`,`metaDataJson`,`updatedAt`) VALUES (?,?,?,?,?,?,?);

-- Q8. Entity Update Adapter (Update or Abort)
-- Method: PackageItemDao_Impl$c.createQuery()
-- Dalvik opcode const-string: "UPDATE OR ABORT `packageItems` SET `itemId` = ?,`quantity` = ?,`sectionId` = ?,`categoryKey` = ?,`cityKey` = ?,`metaDataJson` = ?,`updatedAt` = ? WHERE `itemId` = ?"
-- ------------------------------------------------------------------------------
-- UPDATE OR ABORT `packageItems` SET `itemId` = ?,`quantity` = ?,`sectionId` = ?,`categoryKey` = ?,`cityKey` = ?,`metaDataJson` = ?,`updatedAt` = ? WHERE `itemId` = ?;

-- ==============================================================================
-- 6. Room Schema Evolution & Migration History
-- Extracted from classes5.dex UCDatabase Migration Classes (UCDatabase$a - UCDatabase$l)
-- ==============================================================================
-- Migration from Schema Version 8 to 9 (UCDatabase$h):
--   ALTER TABLE `packageItems` ADD COLUMN `metaDataJson` TEXT;
--
-- Migration from Schema Version 9 to 10 (UCDatabase$i):
--   CREATE TABLE IF NOT EXISTS `questions` (
--       `questionId` TEXT NOT NULL,
--       `questionType` TEXT NOT NULL,
--       `cityKey` TEXT NOT NULL,
--       `categoryKey` TEXT NOT NULL,
--       `updatedAt` INTEGER NOT NULL,
--       PRIMARY KEY(`questionId`)
--   );
-- ==============================================================================

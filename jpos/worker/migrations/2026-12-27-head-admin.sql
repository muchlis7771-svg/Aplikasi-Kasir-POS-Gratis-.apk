-- Migrasi Head Admin v225 (D1 "jpos"). TIDAK perlu dijalankan manual: worker menjalankannya sendiri sekali saat pertama dibuka (cfg ha_mig=225).
-- Hanya menambah tabel & kolom; tidak ada data yang diubah atau dihapus. Untuk menjalankan manual:
--   npx wrangler d1 execute jpos --remote --file=jpos/worker/migrations/2026-12-27-head-admin.sql
-- SQLite tidak punya "ADD COLUMN IF NOT EXISTS": bila sebuah kolom sudah ada, baris ALTER itu gagal "duplicate column name" dan aman dilewati.

CREATE TABLE IF NOT EXISTS audit_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,actor TEXT,action TEXT,target TEXT,detail TEXT,ip TEXT);
CREATE INDEX IF NOT EXISTS audit_logs_t ON audit_logs(t);
CREATE TABLE IF NOT EXISTS cron_logs(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,job TEXT,ok INTEGER,ms INTEGER,how TEXT,det TEXT);
CREATE INDEX IF NOT EXISTS cron_logs_j ON cron_logs(job,t);
CREATE TABLE IF NOT EXISTS ai_usage(day TEXT NOT NULL,prov TEXT NOT NULL,kind TEXT NOT NULL,n INTEGER DEFAULT 0,err INTEGER DEFAULT 0,PRIMARY KEY(day,prov,kind));
CREATE TABLE IF NOT EXISTS pay_events(id INTEGER PRIMARY KEY AUTOINCREMENT,t INTEGER,prov TEXT,ref TEXT,invoice TEXT,amount INTEGER,status TEXT,ok INTEGER,det TEXT);
CREATE TABLE IF NOT EXISTS ha_seen(k TEXT PRIMARY KEY,seq INTEGER,t INTEGER);

ALTER TABLE inv ADD COLUMN payment_method TEXT;
ALTER TABLE inv ADD COLUMN unique_code INTEGER;
ALTER TABLE inv ADD COLUMN proof_url TEXT;
ALTER TABLE inv ADD COLUMN invoice_number TEXT;
ALTER TABLE inv ADD COLUMN verified_by TEXT;
ALTER TABLE inv ADD COLUMN verified_at INTEGER;
ALTER TABLE inv ADD COLUMN admin_note TEXT;
ALTER TABLE inv ADD COLUMN is_test INTEGER;
ALTER TABLE jp_code ADD COLUMN payment_method TEXT;
ALTER TABLE jp_code ADD COLUMN unique_code INTEGER;
ALTER TABLE jp_code ADD COLUMN proof_url TEXT;
ALTER TABLE jp_code ADD COLUMN invoice_number TEXT;
ALTER TABLE jp_code ADD COLUMN verified_by TEXT;
ALTER TABLE jp_code ADD COLUMN verified_at INTEGER;
ALTER TABLE jp_code ADD COLUMN admin_note TEXT;
ALTER TABLE jp_code ADD COLUMN is_test INTEGER;
ALTER TABLE unified_orders ADD COLUMN payment_method TEXT;
ALTER TABLE unified_orders ADD COLUMN unique_code INTEGER;
ALTER TABLE unified_orders ADD COLUMN proof_url TEXT;
ALTER TABLE unified_orders ADD COLUMN invoice_number TEXT;
ALTER TABLE unified_orders ADD COLUMN verified_by TEXT;
ALTER TABLE unified_orders ADD COLUMN verified_at INTEGER;
ALTER TABLE unified_orders ADD COLUMN admin_note TEXT;
ALTER TABLE unified_orders ADD COLUMN is_test INTEGER;
ALTER TABLE agent_leads ADD COLUMN is_test INTEGER;
ALTER TABLE agent_leads ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE ib_leads ADD COLUMN is_test INTEGER;
ALTER TABLE ib_leads ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE leads ADD COLUMN is_test INTEGER;
ALTER TABLE leads ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE projreq ADD COLUMN is_test INTEGER;
ALTER TABLE projreq ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE dlleads ADD COLUMN is_test INTEGER;
ALTER TABLE dlleads ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE cs_esc ADD COLUMN topic TEXT;
ALTER TABLE cs_esc ADD COLUMN hits INTEGER DEFAULT 1;
ALTER TABLE cs_esc ADD COLUMN archived INTEGER DEFAULT 0;
ALTER TABLE hs_cust ADD COLUMN opt_out INTEGER DEFAULT 0;
ALTER TABLE chat ADD COLUMN auto INTEGER;
ALTER TABLE referrals ADD COLUMN bonus TEXT;
ALTER TABLE referrals ADD COLUMN bonus_t INTEGER;

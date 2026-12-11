-- V4: 讀後小測驗 — wrong book (錯題本) + answer log
-- Run this once in Supabase Dashboard > SQL Editor. Safe to re-run (does not drop existing data).

-- Wrong book: one row per (user, quiz, question)
CREATE TABLE IF NOT EXISTS quiz_wrongbook (
  user_name TEXT NOT NULL,
  quiz_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  wrong_count INT NOT NULL DEFAULT 0,
  unsure_count INT NOT NULL DEFAULT 0,
  streak INT NOT NULL DEFAULT 0,          -- consecutive correct answers on/after the due date (2 → removed)
  removed BOOLEAN NOT NULL DEFAULT FALSE, -- TRUE = mastered or removed by hand (kept for history)
  manual BOOLEAN NOT NULL DEFAULT FALSE,  -- added by hand
  note TEXT NOT NULL DEFAULT '',          -- personal note
  due_at TIMESTAMPTZ,
  last_answered TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,                 -- client time; newer side wins when syncing
  PRIMARY KEY (user_name, quiz_id, question_id)
);

-- Every answer (for future stats)
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_name TEXT NOT NULL,
  quiz_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  correct BOOLEAN NOT NULL,
  unsure BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE quiz_wrongbook ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;

-- Same model as highlights/annotations: anonymous read/write, users identified by name only
DROP POLICY IF EXISTS "Allow all quiz_wrongbook" ON quiz_wrongbook;
DROP POLICY IF EXISTS "Allow all quiz_attempts" ON quiz_attempts;
CREATE POLICY "Allow all quiz_wrongbook" ON quiz_wrongbook FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all quiz_attempts" ON quiz_attempts FOR ALL USING (true) WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_qa_user ON quiz_attempts(user_name, quiz_id);

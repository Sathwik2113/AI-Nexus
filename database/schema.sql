-- ══════════════════════════════════════════════════════════════════
--  AI NEXUS — MySQL Database Schema
--  Theme: #D3E7FF background · #1B1B1B font
--
--  Run this file:
--    mysql -u root -p < schema.sql
--  Or paste it into MySQL Workbench / phpMyAdmin
-- ══════════════════════════════════════════════════════════════════

-- 1. Create database
CREATE DATABASE IF NOT EXISTS ai_nexus
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ai_nexus;

-- ══════════════════════════════════════════════════════════════════
-- 2. TABLE: datasets
-- ══════════════════════════════════════════════════════════════════
DROP TABLE IF EXISTS experiments;
DROP TABLE IF EXISTS datasets;

CREATE TABLE datasets (
  id          INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  title       VARCHAR(255)   NOT NULL                    COMMENT 'Unique dataset name',
  description TEXT                                       COMMENT 'What the dataset contains',
  type        ENUM('numeric','image','text','time-series','other')
              NOT NULL DEFAULT 'numeric'                 COMMENT 'Data type category',
  size        VARCHAR(50)                                COMMENT 'Human-readable file size',
  file        VARCHAR(500)                               COMMENT 'Server-side path to uploaded CSV',
  created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  UNIQUE KEY uq_datasets_title (title),
  INDEX      idx_datasets_type (type),
  INDEX      idx_datasets_created (created_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COMMENT='Stores ML training dataset metadata';


-- ══════════════════════════════════════════════════════════════════
-- 3. TABLE: experiments
-- ══════════════════════════════════════════════════════════════════
CREATE TABLE experiments (
  id          INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  dataset     VARCHAR(255)   NOT NULL                    COMMENT 'References datasets.title',
  model       VARCHAR(100)   NOT NULL                    COMMENT 'Classifier/regressor class name',
  accuracy    DOUBLE         NOT NULL                    COMMENT 'Score between 0 and 1',
  parameters  JSON                                       COMMENT 'Optional hyperparameters (future use)',
  notes       TEXT                                       COMMENT 'Optional free-form notes',
  created_at  TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX idx_exp_dataset  (dataset),
  INDEX idx_exp_model    (model),
  INDEX idx_exp_accuracy (accuracy DESC),
  INDEX idx_exp_created  (created_at DESC),

  CONSTRAINT fk_exp_dataset
    FOREIGN KEY (dataset)
    REFERENCES datasets(title)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COMMENT='ML training experiment results';


-- ══════════════════════════════════════════════════════════════════
-- 4. SEED DATA — sample records to populate the dashboard
-- ══════════════════════════════════════════════════════════════════

INSERT IGNORE INTO datasets (title, description, type, size) VALUES
  ('Iris Flowers',      'Classic iris flower classification: 4 numeric features, 3 species, 150 rows.',                  'numeric',     '4.5 KB'),
  ('Twitter Sentiment', '50 000 labelled tweets: positive, negative, neutral. Pre-tokenised.',                            'text',        '18 MB'),
  ('Cat vs Dog',        '25 000 labelled JPEG images resized to 224×224 for binary CNN classification.',                  'image',       '2.1 GB'),
  ('S&P 500 OHLCV',     '5 years of daily Open-High-Low-Close-Volume data for all S&P 500 constituents.',                'time-series', '32 MB'),
  ('Customer Churn',    'Telecom customer records: 21 numeric/categorical features, binary churn label, 7 000 rows.',     'numeric',     '2.3 MB');

INSERT INTO experiments (dataset, model, accuracy, created_at) VALUES
  ('Iris Flowers',      'DecisionTreeClassifier',  0.9667, '2025-03-10 09:15:00'),
  ('Iris Flowers',      'KNeighborsClassifier',    0.9333, '2025-03-10 09:32:00'),
  ('Iris Flowers',      'LinearRegression',         0.8821, '2025-03-11 14:05:00'),
  ('Twitter Sentiment', 'DecisionTreeClassifier',  0.8140, '2025-03-12 11:20:00'),
  ('Customer Churn',    'KNeighborsClassifier',    0.8760, '2025-03-13 16:45:00'),
  ('Customer Churn',    'DecisionTreeClassifier',  0.8920, '2025-03-13 17:00:00');


-- ══════════════════════════════════════════════════════════════════
-- 5. USEFUL REFERENCE QUERIES
-- ══════════════════════════════════════════════════════════════════

-- View all datasets
-- SELECT id, title, type, size, created_at FROM datasets ORDER BY created_at DESC;

-- View all experiments with accuracy %
-- SELECT id, dataset, model, ROUND(accuracy*100,2) AS pct, created_at
-- FROM experiments ORDER BY accuracy DESC;

-- Best result per model
-- SELECT model, ROUND(MAX(accuracy)*100,2) AS best_pct
-- FROM experiments GROUP BY model ORDER BY best_pct DESC;

-- Average accuracy per model
-- SELECT model,
--        ROUND(AVG(accuracy)*100,2) AS avg_pct,
--        ROUND(MAX(accuracy)*100,2) AS best_pct,
--        COUNT(*) AS runs
-- FROM experiments GROUP BY model;

-- Dataset type distribution
-- SELECT type, COUNT(*) AS n FROM datasets GROUP BY type;

-- Delete a dataset (experiments auto-deleted via FK CASCADE)
-- DELETE FROM datasets WHERE title = 'Iris Flowers';


-- ══════════════════════════════════════════════════════════════════
-- 6. VERIFY ROW COUNTS
-- ══════════════════════════════════════════════════════════════════
SELECT 'datasets'    AS tbl, COUNT(*) AS rows FROM datasets
UNION ALL
SELECT 'experiments' AS tbl, COUNT(*) AS rows FROM experiments;

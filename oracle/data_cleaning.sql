-- Optional Oracle cleaning template.
-- Prefer scripts/trace_pipeline.py for the authoritative reproducible run.
-- This statement identifies exact duplicates while retaining the lowest SourceIndex.

WITH RANKED AS (
  SELECT SOURCE_INDEX,
         ROW_NUMBER() OVER (
           PARTITION BY TIME_ELAPSED, V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14,
                        V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27, V28,
                        AMOUNT, CLASS
           ORDER BY SOURCE_INDEX
         ) AS DUPLICATE_SEQUENCE
  FROM CC_TRANSACTIONS
)
SELECT COUNT(*) AS EXACT_DUPLICATE_ROWS_TO_REMOVE
FROM RANKED
WHERE DUPLICATE_SEQUENCE > 1;

-- Review the audit count before uncommenting the delete.
-- DELETE FROM CC_TRANSACTIONS
-- WHERE SOURCE_INDEX IN (
--   SELECT SOURCE_INDEX FROM (
--     SELECT SOURCE_INDEX,
--            ROW_NUMBER() OVER (
--              PARTITION BY TIME_ELAPSED, V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14,
--                               V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27, V28,
--                               AMOUNT, CLASS
--              ORDER BY SOURCE_INDEX
--            ) AS DUPLICATE_SEQUENCE
--     FROM CC_TRANSACTIONS
--   ) WHERE DUPLICATE_SEQUENCE > 1
-- );
-- COMMIT;

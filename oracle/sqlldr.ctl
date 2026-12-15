-- SQL*Loader control file for the cleaned TRACE export.
-- Decompress first: gzip -dc data/processed/creditcard_cleaned.csv.gz > /tmp/creditcard_cleaned.csv
-- Run: sqlldr userid=USER/PASSWORD@HOST:PORT/SERVICE control=oracle/sqlldr.ctl data=/tmp/creditcard_cleaned.csv

OPTIONS (SKIP=1, ROWS=5000, DIRECT=FALSE)
LOAD DATA
INFILE *
APPEND
INTO TABLE CC_TRANSACTIONS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
TRAILING NULLCOLS
(
  SOURCE_INDEX,
  TIME_ELAPSED,
  V1, V2, V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14,
  V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27, V28,
  AMOUNT,
  CLASS
)

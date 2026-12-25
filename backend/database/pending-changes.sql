-- NOT APPLIED to live. Two columns are too short; this only makes them longer, no value is changed.
--   1. finishing a consultation saves notes longer than the 191 characters the column holds
--   2. long prescriptions: the same limit on the list of medicines
-- Make a backup first.
ALTER TABLE appointments MODIFY notes TEXT NULL;
ALTER TABLE prescriptions MODIFY medications TEXT NOT NULL;

-- To go back (MySQL refuses it when a value has become longer than 191 characters):
-- ALTER TABLE appointments MODIFY notes VARCHAR(191) NULL;
-- ALTER TABLE prescriptions MODIFY medications VARCHAR(191) NOT NULL;

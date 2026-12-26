-- Fictional owner for catalog, B2B and assistance flows.
WITH owner AS (
  INSERT INTO enab.account(auth_subject,email,display_name,status)
  VALUES ('demo-owner','owner@example.invalid','Demo Owner','active')
  RETURNING id
), approved AS (
  INSERT INTO enab.application(applicant_id,legal_name,status,subject_type,submitted_at)
  SELECT id,'Demo Shop','approved','individual',now() FROM owner
  RETURNING id,applicant_id
)
INSERT INTO enab.shop(owner_id,application_id,name,status)
SELECT applicant_id,id,'Demo Shop','active' FROM approved;

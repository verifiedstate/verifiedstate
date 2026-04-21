-- Phase 2.6.3: Confidence decomposition on assertions
-- Additive. Old rows get NULL default. verification_score stays as aggregate.

ALTER TABLE assertions ADD COLUMN confidence_components JSONB DEFAULT NULL;

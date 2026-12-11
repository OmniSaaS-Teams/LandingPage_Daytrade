CREATE TABLE bank_movement_checks (
  bank_source text NOT NULL,
  movement_id text NOT NULL,
  PRIMARY KEY (bank_source, movement_id)
);

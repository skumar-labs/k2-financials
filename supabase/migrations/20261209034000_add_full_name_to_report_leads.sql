/*
# Full name on calculator report leads

1. Plain-English explanation
- The "Email me my report" form now asks for the visitor's full name instead of first name.
- Adds report_leads.full_name. first_name is kept (filled with the first word of the full name)
  so older code keeps working; existing rows get full_name copied from first_name.

2. Changes
- New column: full_name text (1–120 characters)
- Backfill: full_name = first_name for existing rows
*/

ALTER TABLE public.report_leads
  ADD COLUMN IF NOT EXISTS full_name text CHECK (full_name IS NULL OR char_length(full_name) BETWEEN 1 AND 120);

UPDATE public.report_leads SET full_name = first_name WHERE full_name IS NULL;

-- Datos de quien responde la encuesta de seguimiento.

alter table public.workshop_survey_responses
  add column if not exists respondent_name text not null default '',
  add column if not exists respondent_email text not null default '',
  add column if not exists phone_code text not null default '',
  add column if not exists respondent_phone text not null default '';

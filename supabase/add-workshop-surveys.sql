-- Encuesta de seguimiento por taller.
-- El QR público apunta a /encuesta/<token>.
-- Mismo acceso anon que el resto del panel: el servidor usa la anon key.

create table if not exists public.workshop_surveys (
  id text primary key,
  workshop_id text not null,
  token text not null,
  title text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists workshop_surveys_workshop_id_idx
  on public.workshop_surveys (workshop_id);

create unique index if not exists workshop_surveys_token_idx
  on public.workshop_surveys (token);

create table if not exists public.workshop_survey_questions (
  id text primary key,
  survey_id text not null references public.workshop_surveys (id) on delete cascade,
  position integer not null check (position >= 0),
  kind text not null check (kind in ('multiple', 'true_false', 'text', 'yes_no')),
  prompt text not null default '',
  options jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint workshop_survey_questions_options_array
    check (jsonb_typeof(options) = 'array')
);

create index if not exists workshop_survey_questions_survey_idx
  on public.workshop_survey_questions (survey_id, position);

create table if not exists public.workshop_survey_responses (
  id text primary key,
  survey_id text not null references public.workshop_surveys (id) on delete cascade,
  submitted_at timestamptz not null default now()
);

create index if not exists workshop_survey_responses_survey_idx
  on public.workshop_survey_responses (survey_id, submitted_at desc);

create table if not exists public.workshop_survey_answers (
  id text primary key,
  response_id text not null references public.workshop_survey_responses (id) on delete cascade,
  question_id text not null references public.workshop_survey_questions (id) on delete cascade,
  value text not null default ''
);

create index if not exists workshop_survey_answers_response_idx
  on public.workshop_survey_answers (response_id);

alter table public.workshop_surveys enable row level security;
alter table public.workshop_survey_questions enable row level security;
alter table public.workshop_survey_responses enable row level security;
alter table public.workshop_survey_answers enable row level security;

drop policy if exists "anon_all_workshop_surveys" on public.workshop_surveys;
create policy "anon_all_workshop_surveys"
  on public.workshop_surveys for all to anon using (true) with check (true);

drop policy if exists "anon_all_workshop_survey_questions" on public.workshop_survey_questions;
create policy "anon_all_workshop_survey_questions"
  on public.workshop_survey_questions for all to anon using (true) with check (true);

drop policy if exists "anon_all_workshop_survey_responses" on public.workshop_survey_responses;
create policy "anon_all_workshop_survey_responses"
  on public.workshop_survey_responses for all to anon using (true) with check (true);

drop policy if exists "anon_all_workshop_survey_answers" on public.workshop_survey_answers;
create policy "anon_all_workshop_survey_answers"
  on public.workshop_survey_answers for all to anon using (true) with check (true);

grant all on table public.workshop_surveys to anon, authenticated, service_role;
grant all on table public.workshop_survey_questions to anon, authenticated, service_role;
grant all on table public.workshop_survey_responses to anon, authenticated, service_role;
grant all on table public.workshop_survey_answers to anon, authenticated, service_role;

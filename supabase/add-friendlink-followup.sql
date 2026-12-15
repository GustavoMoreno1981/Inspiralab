-- Seguimiento cordial: nota, calamidad y saludos de cada contacto.
-- Ya está aplicado en el proyecto InspiralabOficial.
-- Si FriendLink se usa en otra base, ejecútalo en el SQL Editor.

alter table public.friendlink_employees
  add column if not exists note text not null default '',
  add column if not exists calamity text not null default '',
  add column if not exists greetings jsonb not null default '[]'::jsonb;

notify pgrst, 'reload schema';

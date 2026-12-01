-- Endurecimento apontado pelo linter do Supabase.
-- Visitante sem login (anon) só pode chamar as duas funções do link público.
revoke execute on all functions in schema public from anon, public;
grant execute on function public.public_tracking(text), public.public_decide_quote(text, text[]) to anon;
-- Funções de gatilho não são chamadas pela API.
revoke execute on function public.emit_webhook(), public.touch() from authenticated;
alter function public.touch() set search_path = public;
-- Funções criadas depois também não ficam abertas para anon por padrão.
alter default privileges in schema public revoke execute on functions from anon, public;
-- pg_net fora do schema public.
drop extension if exists pg_net;
create extension pg_net with schema extensions;

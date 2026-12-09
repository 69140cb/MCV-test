-- Mon Vestiaire Club : 🏆 tournois extérieurs (l'équipe se déplace, 1 à 3 jours)
-- À coller une seule fois dans Supabase → SQL Editor → Run. Peut être relancé sans risque.
-- Règles d'accès de deux nouvelles collections :
--   trnfam/{événement}_{joueuse} : autorisations de déplacement et de nuitée signées par la famille
--                                  → lues et écrites seulement par la FAMILLE de la joueuse et le STAFF de l'équipe
--   trnpay/{événement}_{joueuse} : participation payée (noté par le staff)
--                                  → lue par la famille et le staff, écrite seulement par le STAFF de l'équipe
-- La fiche du tournoi elle-même (hébergement, transport, matchs…) reste dans events/ comme les autres rendez-vous.
begin;

create or replace function public.vs_trn_ok(c uuid, p text, d jsonb) returns boolean language sql stable security definer set search_path to 'public' as $$
  -- le document est bien rangé sous {événement}_{joueuse} et porte l'équipe de l'événement
  select coalesce(d ->> 'ev', '') <> '' and coalesce(d ->> 'pid', '') <> ''
     and split_part(p, '/', 2) = (d ->> 'ev') || '_' || (d ->> 'pid')
     and coalesce(nullif(d ->> 'eq', ''), 'u18f') = coalesce((select coalesce(nullif(e.data ->> 'eq', ''), 'u18f') from public.docs e where e.club = c and e.path = 'events/' || (d ->> 'ev') and e.data ->> 'type' = 'tournoi'), '-');
$$;
grant execute on function public.vs_trn_ok(uuid, text, jsonb) to authenticated;

create or replace function public.vs_trn_staff(c uuid, p_eq text) returns boolean language sql stable security definer set search_path to 'public' as $$
  -- staff de l'équipe (mêmes rôles que pour les fiches sécurité)
  select public.vs_my_roles(c) && array['coach','adjoint','dirigeant','dt','rtg','rtf','r11','rfr','rsport','coordinateur','gapp']::text[]
     and public.vs_in_my_teams(c, coalesce(nullif(p_eq, ''), 'u18f'));
$$;
grant execute on function public.vs_trn_staff(uuid, text) to authenticated;

do $$ declare src text; rd text; wr text; anchor text; begin
  rd := 'when split_part(p, ''/'', 1) in (''trnfam'', ''trnpay'') then public.is_member(c) and (public.vs_is_family(c, d ->> ''pid'') or public.vs_trn_staff(c, d ->> ''eq'')) ';
  wr := 'when split_part(p, ''/'', 1) = ''trnfam'' then public.is_member(c) and public.vs_trn_ok(c, p, d) and (public.vs_is_family(c, d ->> ''pid'') or public.vs_trn_staff(c, d ->> ''eq'')) '
     || 'when split_part(p, ''/'', 1) = ''trnpay'' then public.is_member(c) and public.vs_trn_ok(c, p, d) and public.vs_trn_staff(c, d ->> ''eq'') ';
  select pg_get_functiondef('public.vs_can_read(uuid,text,jsonb)'::regprocedure) into src;
  if position('''trnfam''' in src) = 0 then
    anchor := 'when split_part(p, ''/'', 1) = ''bless''';
    if position(anchor in src) = 0 then raise exception 'Règle de lecture introuvable (lancez d''abord acces-infirmerie-securite-mvs.sql) : rien n''est modifié'; end if;
    src := replace(src, anchor, rd || anchor);
    execute src;
  end if;
  select pg_get_functiondef('public.vs_can_write(uuid,text,jsonb)'::regprocedure) into src;
  if position('''trnfam''' in src) = 0 then
    anchor := 'when split_part(p, ''/'', 1) = ''bless''';
    if position(anchor in src) = 0 then anchor := 'when not public.is_member(c) then false'; end if;
    if position(anchor in src) = 0 then raise exception 'Règle d''écriture introuvable : rien n''est modifié'; end if;
    src := replace(src, anchor, wr || anchor);
    execute src;
  end if;
end $$;
commit;

select position('''trnfam''' in pg_get_functiondef('public.vs_can_read(uuid,text,jsonb)'::regprocedure)) > 0 as lecture,
       position('''trnpay''' in pg_get_functiondef('public.vs_can_write(uuid,text,jsonb)'::regprocedure)) > 0 as ecriture;

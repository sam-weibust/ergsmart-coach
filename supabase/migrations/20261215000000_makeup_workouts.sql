-- Make-up workouts.
--
-- When an athlete misses a practice that had a posted workout (the coach's
-- published practice workout, or an erg workout set for that day), they owe
-- a make-up. They mark it done from their Today screen, and the coach sees
-- who has made it up. A coach can excuse one. Nothing is created ahead of
-- time: what's owed is worked out from attendance, planned absences and the
-- workouts, and only "done" and "excused" are stored.

CREATE TABLE IF NOT EXISTS public.makeup_workouts (
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  missed_date date NOT NULL,
  status text NOT NULL CHECK (status IN ('done', 'excused')),
  note text CHECK (char_length(note) <= 200),
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id, user_id, missed_date)
);
ALTER TABLE public.makeup_workouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.makeup_workouts FROM anon, authenticated;

-- How many days back a missed practice still asks for a make-up.
CREATE OR REPLACE FUNCTION public.makeup_window_days()
RETURNS int LANGUAGE sql IMMUTABLE AS $$ SELECT 7 $$;

-- The workout the team did on a day, or nothing. The coach's published
-- practice workout comes first, then an erg workout set for the whole team.
CREATE OR REPLACE FUNCTION public.team_workout_on(_team_id uuid, _date date)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT jsonb_build_object('title', 'Practice workout', 'detail', p.workout_description)
       FROM practice_entries p
      WHERE p.team_id = _team_id AND p.practice_date = _date
        AND p.workout_published_at IS NOT NULL
        AND nullif(btrim(coalesce(p.workout_description, '')), '') IS NOT NULL
      ORDER BY p.workout_published_at DESC LIMIT 1),
    (SELECT jsonb_build_object('title', a.title, 'detail', coalesce(a.description, ''), 'assignment_id', a.id)
       FROM erg_assignments a
      WHERE a.team_id = _team_id AND a.scheduled_date = _date
        AND coalesce(a.status, 'active') = 'active'
        AND coalesce(a.assigned_to, '["team"]'::jsonb) @> '["team"]'::jsonb
      ORDER BY a.created_at DESC LIMIT 1))
$$;

-- Make-ups for a team. A coach gets everyone's; an athlete gets only their
-- own. Each row: user_id, name, missed_date, title, detail, status (owed,
-- done or excused), note, updated_at.
CREATE OR REPLACE FUNCTION public.team_makeups(_team_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _me uuid := auth.uid();
  _coach boolean;
  _today date := team_local_date(_team_id);
BEGIN
  IF _me IS NULL THEN
    RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501';
  END IF;
  _coach := is_team_coach(_me, _team_id);
  IF NOT _coach AND NOT is_team_member(_me, _team_id) THEN
    RAISE EXCEPTION 'Not on this team' USING ERRCODE = '42501';
  END IF;

  RETURN coalesce((
    SELECT jsonb_agg(item ORDER BY item->>'missed_date' DESC, item->>'name')
    FROM (
      SELECT jsonb_build_object(
        'user_id', m.user_id,
        'name', coalesce(nullif(btrim(p.full_name), ''), nullif(btrim(p.username), ''), 'Unnamed'),
        'missed_date', d.day,
        'title', tw.w->>'title',
        'detail', tw.w->>'detail',
        'status', coalesce(mw.status, 'owed'),
        'note', mw.note,
        'updated_at', mw.updated_at) AS item
      FROM team_members m
      CROSS JOIN LATERAL generate_series(_today - (makeup_window_days() - 1), _today, interval '1 day') AS g(ts)
      CROSS JOIN LATERAL (SELECT g.ts::date AS day) d
      CROSS JOIN LATERAL (SELECT team_workout_on(_team_id, d.day) AS w) tw
      LEFT JOIN profiles p ON p.id = m.user_id
      LEFT JOIN makeup_workouts mw ON mw.team_id = _team_id AND mw.user_id = m.user_id AND mw.missed_date = d.day
      WHERE m.team_id = _team_id
        AND (_coach OR m.user_id = _me)
        AND tw.w IS NOT NULL
        -- missed: marked absent or excused, or had a planned absence and never checked in
        AND (
          EXISTS (SELECT 1 FROM attendance a WHERE a.team_id = _team_id AND a.user_id = m.user_id
                    AND a.date = d.day AND a.status IN ('absent', 'excused'))
          OR (EXISTS (SELECT 1 FROM planned_absences pa WHERE pa.team_id = _team_id AND pa.user_id = m.user_id
                        AND d.day BETWEEN pa.start_date AND pa.end_date)
              AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.team_id = _team_id AND a.user_id = m.user_id
                                AND a.date = d.day AND a.status = 'present'))
        )
        -- logged the erg workout anyway: nothing to make up
        AND NOT EXISTS (SELECT 1 FROM erg_assignment_results r
                         WHERE r.assignment_id = (tw.w->>'assignment_id')::uuid AND r.athlete_id = m.user_id
                           AND r.status = 'completed')
    ) s
  ), '[]'::jsonb);
END;
$$;

-- The athlete marks a make-up done. Returns done or not_owed.
CREATE OR REPLACE FUNCTION public.finish_makeup(_team_id uuid, _missed_date date, _note text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _me uuid := auth.uid();
BEGIN
  IF _me IS NULL OR NOT is_team_member(_me, _team_id) THEN
    RETURN 'not_owed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(team_makeups(_team_id)) r
                  WHERE (r->>'missed_date')::date = _missed_date AND (r->>'user_id')::uuid = _me) THEN
    RETURN 'not_owed';
  END IF;
  INSERT INTO makeup_workouts (team_id, user_id, missed_date, status, note, decided_by)
  VALUES (_team_id, _me, _missed_date, 'done', left(nullif(btrim(coalesce(_note, '')), ''), 200), _me)
  ON CONFLICT (team_id, user_id, missed_date)
    DO UPDATE SET status = 'done', note = EXCLUDED.note, decided_by = _me, updated_at = now();
  RETURN 'done';
END;
$$;

-- A coach excuses a make-up, or takes the excuse back. Returns excused,
-- cleared or not_owed.
CREATE OR REPLACE FUNCTION public.excuse_makeup(_team_id uuid, _user_id uuid, _missed_date date, _excuse boolean DEFAULT true)
RETURNS text
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT is_team_coach(auth.uid(), _team_id) THEN
    RAISE EXCEPTION 'Only a coach of this team can excuse a make-up' USING ERRCODE = '42501';
  END IF;
  IF NOT _excuse THEN
    DELETE FROM makeup_workouts WHERE team_id = _team_id AND user_id = _user_id
       AND missed_date = _missed_date AND status = 'excused';
    RETURN 'cleared';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM jsonb_array_elements(team_makeups(_team_id)) r
                  WHERE (r->>'missed_date')::date = _missed_date AND (r->>'user_id')::uuid = _user_id) THEN
    RETURN 'not_owed';
  END IF;
  INSERT INTO makeup_workouts (team_id, user_id, missed_date, status, decided_by)
  VALUES (_team_id, _user_id, _missed_date, 'excused', auth.uid())
  ON CONFLICT (team_id, user_id, missed_date)
    DO UPDATE SET status = 'excused', decided_by = auth.uid(), updated_at = now();
  RETURN 'excused';
END;
$$;

REVOKE ALL ON FUNCTION public.makeup_window_days() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.team_workout_on(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.team_makeups(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finish_makeup(uuid, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.excuse_makeup(uuid, uuid, date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.makeup_window_days() TO authenticated;
GRANT EXECUTE ON FUNCTION public.team_makeups(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finish_makeup(uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.excuse_makeup(uuid, uuid, date, boolean) TO authenticated;

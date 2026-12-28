-- The match report asks for "Staff notes: for the staff only", but they sat on the event, which every family in the
-- team can read. They now have a place of their own that only the people who run the team can open. Saving is
-- unchanged: whatever is written to events.staff_notes is moved here on its way in and never rests on the event.
CREATE TABLE public.event_staff_notes (
  event_id uuid PRIMARY KEY REFERENCES public.events(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  notes text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.event_staff_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.event_staff_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.event_staff_notes TO authenticated;
GRANT ALL ON public.event_staff_notes TO service_role;
-- runs_event() also answers yes to the backend itself, so the event's team is asked about directly.
CREATE POLICY "The team's staff read staff notes" ON public.event_staff_notes FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.events e WHERE e.id = event_id AND public.runs_team(e.team_id)));

CREATE OR REPLACE FUNCTION public.keep_staff_notes_apart()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF NEW.staff_notes IS NOT NULL THEN
    INSERT INTO public.event_staff_notes (event_id, notes) VALUES (NEW.id, NEW.staff_notes)
      ON CONFLICT (event_id) DO UPDATE SET notes = excluded.notes, updated_at = now();
    NEW.staff_notes := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.keep_staff_notes_apart() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER keep_staff_notes_apart BEFORE INSERT OR UPDATE OF staff_notes ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.keep_staff_notes_apart();

-- Blank ones stay where they are: touching an event works out its reminders and statistics again.
UPDATE public.events SET staff_notes = staff_notes WHERE btrim(staff_notes) <> '';

-- An academy could lose its last administrator, by a removal, a change of role or an end date, and then nobody could
-- manage it or put it right. A club already keeps at least one. Closing the academy or an account still works.
CREATE OR REPLACE FUNCTION public.academy_keeps_an_admin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.role NOT IN ('academy_admin', 'head_of_academy') OR OLD.ends_on < current_date THEN RETURN COALESCE(NEW, OLD); END IF;
  IF TG_OP = 'UPDATE' AND NEW.academy_id = OLD.academy_id AND NEW.role IN ('academy_admin', 'head_of_academy') AND (NEW.ends_on IS NULL OR NEW.ends_on IS NOT DISTINCT FROM OLD.ends_on) THEN RETURN NEW; END IF;
  -- Two leaving at the same moment take turns.
  PERFORM 1 FROM public.academies a WHERE a.id = OLD.academy_id FOR UPDATE;
  IF FOUND AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = OLD.user_id) AND NOT EXISTS (
    SELECT 1 FROM public.user_academies ua WHERE ua.academy_id = OLD.academy_id AND ua.id <> OLD.id
      AND ua.role IN ('academy_admin', 'head_of_academy') AND ua.ends_on IS NULL)
  THEN RAISE EXCEPTION 'last_academy_admin' USING ERRCODE = 'P0001'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
REVOKE ALL ON FUNCTION public.academy_keeps_an_admin() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER academy_keeps_an_admin BEFORE DELETE OR UPDATE OF role, ends_on, academy_id ON public.user_academies
  FOR EACH ROW EXECUTE FUNCTION public.academy_keeps_an_admin();

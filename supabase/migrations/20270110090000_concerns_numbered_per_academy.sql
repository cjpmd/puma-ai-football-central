-- Concerns were numbered across every academy, so one club's first could be "Concern 7". A gap looks as if a concern has been
-- lost or hidden, and it tells a club how many others have. Each academy now counts its own, from 1, in the order they came.
ALTER TABLE public.academy_concerns ALTER COLUMN number DROP IDENTITY;
WITH counted AS (SELECT id, row_number() OVER (PARTITION BY academy_id ORDER BY reported_at, number) AS n FROM public.academy_concerns)
UPDATE public.academy_concerns c SET number = counted.n FROM counted WHERE counted.id = c.id AND c.number <> counted.n;

CREATE FUNCTION public.number_academy_concern()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- One at a time for each academy, so two reported together don't share a number.
  PERFORM 1 FROM public.academies a WHERE a.id = NEW.academy_id FOR UPDATE;
  NEW.number := COALESCE((SELECT max(c.number) FROM public.academy_concerns c WHERE c.academy_id = NEW.academy_id), 0) + 1;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.number_academy_concern() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER academy_concerns_number BEFORE INSERT ON public.academy_concerns FOR EACH ROW EXECUTE FUNCTION public.number_academy_concern();
CREATE UNIQUE INDEX academy_concerns_number_key ON public.academy_concerns (academy_id, number);

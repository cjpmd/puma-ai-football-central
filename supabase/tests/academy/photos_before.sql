-- The part of the photo store the rules apply to, with the rules as they were on the live database.
DROP SCHEMA IF EXISTS storage CASCADE; CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO anon, authenticated;
CREATE TABLE storage.objects (bucket_id text, name text, owner uuid DEFAULT auth.uid(), PRIMARY KEY (bucket_id, name));
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
GRANT EXECUTE ON FUNCTION storage.foldername(text) TO anon, authenticated;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY; GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
CREATE POLICY "Allow public read access" ON storage.objects FOR SELECT USING (bucket_id = 'player_photos');
CREATE POLICY "Anyone can view avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Allow authenticated delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'player_photos' AND auth.uid() = owner);
CREATE POLICY "Allow authenticated update" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'player_photos' AND auth.uid() = owner);
CREATE POLICY "Authenticated users can upload player photos as owner" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'player_photos' AND owner = auth.uid());
CREATE POLICY "Users can upload own avatar" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can update own avatar" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "Users can delete own avatar" ON storage.objects FOR DELETE USING (bucket_id = 'avatars' AND auth.uid()::text = (storage.foldername(name))[1]);
INSERT INTO storage.objects VALUES ('player_photos', t.id(301) || '/1.jpg', t.id(2)), ('avatars', t.id(2) || '/1.jpg', t.id(2)), ('avatars', t.id(7) || '/1.jpg', t.id(7));

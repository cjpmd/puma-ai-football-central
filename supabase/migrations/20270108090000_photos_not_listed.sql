-- Anyone, signed in or not, could ask the storage service to list every player's and every person's photo. A photo is still
-- shown by its own address, which holds a long random id; only the listing closes. People keep sight of the files they added
-- themselves, which replacing and removing one needs.
DROP POLICY IF EXISTS "Allow public read access" ON storage.objects;
DROP POLICY IF EXISTS "Anyone can view avatars" ON storage.objects;
DROP POLICY IF EXISTS "Your own player photos" ON storage.objects;
DROP POLICY IF EXISTS "Your own profile photos" ON storage.objects;
CREATE POLICY "Your own player photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'player_photos' AND owner = (SELECT auth.uid()));
CREATE POLICY "Your own profile photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text);

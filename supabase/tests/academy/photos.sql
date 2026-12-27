-- Follows photos_before.sql and 20270108090000_photos_not_listed.sql. 2 coach who added the photo, 7 parent, 9 stranger.
TRUNCATE t.passed;
SELECT t.gives(p, 'SELECT count(*)::text FROM storage.objects WHERE bucket_id = ''player_photos''', '0', 'person ' || p || ' cannot list the photos') FROM unnest(ARRAY[0, 7, 9]) p;
SELECT t.gives(0, 'SELECT count(*)::text FROM storage.objects', '0', 'signed out sees no file at all');
SELECT t.gives(2, 'SELECT count(*)::text FROM storage.objects WHERE bucket_id = ''player_photos''', '1', 'whoever added one still finds it');
SELECT t.gives(7, 'SELECT count(*)::text FROM storage.objects WHERE bucket_id = ''avatars''', '1', 'a person finds their own profile photo and no other');
SELECT t.gives(2, format('INSERT INTO storage.objects (bucket_id, name) VALUES (''player_photos'', ''%s/2.jpg'') ON CONFLICT (bucket_id, name) DO UPDATE SET name = excluded.name RETURNING ''in''', t.id(301)), 'in', 'adding a photo still works');
SELECT t.gives(7, format('INSERT INTO storage.objects (bucket_id, name) VALUES (''avatars'', ''%s/1.jpg'') ON CONFLICT (bucket_id, name) DO UPDATE SET name = excluded.name RETURNING ''in''', t.id(7)), 'in', 'and replacing a profile photo');
SELECT t.rows(9, 'DELETE FROM storage.objects RETURNING 1', 0, 'a stranger removes nothing');
SELECT t.rows(2, 'DELETE FROM storage.objects WHERE bucket_id = ''player_photos'' RETURNING 1', 2, 'whoever added a photo removes it');
SELECT count(*) || ' photo checks passed' FROM t.passed;

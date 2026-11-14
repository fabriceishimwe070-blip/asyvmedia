SELECT p.id, p.user_id, u.username, p.media_type, p.duration_seconds, p.visibility,
       LEFT(p.title,28) AS title, LEFT(p.media_url,44) AS media_url,
       CHAR_LENGTH(p.description) AS desclen
FROM posts p JOIN users u ON u.id = p.user_id
WHERE p.description LIKE '%ASYVSSL\\_SAVE\\_V1%'
ORDER BY p.id DESC LIMIT 12;

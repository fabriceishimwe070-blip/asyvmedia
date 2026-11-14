# End-to-end test of the Slideshow Studio "Save to Feed" publish path.
# Replicates exactly what asyv_slideshow_addon.js publishShow() sends.
$ErrorActionPreference = 'Stop'
$base = 'http://localhost/asyvmedia'

# --- 1. login as the member (session cookie kept in $session)
$login = @{ identifier = 'ishimwe'; password = '123456' } | ConvertTo-Json
$r = Invoke-WebRequest -Uri "$base/api.php?action=login" -Method Post -Body $login -ContentType 'application/json' -SessionVariable session -UseBasicParsing
Write-Output ("LOGIN: " + $r.Content)

# --- 2. build the same setup payload + marker the addon encodes
$setup = @{
    v = 1; intervalMs = 3000; animation = 'wave'; loop = $true; volume = 80
    photos = @(
        @{ url = 'uploads/images/media_1791708943_db9364b1adb8.jpg'; name = 'image'; by = 'ISHIMWE FABRICE'; postId = 167 },
        @{ url = 'uploads/images/media_1792830173_e88804339af7.png'; name = 'shoot'; by = 'ISHIMWE FABRICE'; postId = 171 }
    )
} | ConvertTo-Json -Compress -Depth 5
$b64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($setup)) -replace '=+$',''
$desc = "Saved from the Slideshow Studio - 2 photos, 3s each, wave transition. ASYVSSL_SAVE_V1:${b64}:1"

# --- 3. publish with the SAME fields as publishShow()
$token = 'd' + (Get-Random) + 'e1e2f3a4b5c6d7e8f9a0b1c2d3e4'
$token = ('{0:x32}' -f (Get-Random -Maximum 999999999)) + ('{0:x14}' -f (Get-Random -Maximum 99999999999))
$token = $token.Substring(0,32)
$form = @{
    title = 'ZZ Addon E2E Test Show'
    category = 'Photography'
    description = $desc
    duration_seconds = '0'
    media_type = 'image'
    media_url = 'uploads/images/media_1791708943_db9364b1adb8.jpg'
    thumbnail_url = 'uploads/images/media_1791708943_db9364b1adb8.jpg'
    publish_token = $token
}
$r2 = Invoke-WebRequest -Uri "$base/api.php?action=create_post" -Method Post -Body $form -WebSession $session -UseBasicParsing
Write-Output ("CREATE: " + $r2.Content)
$created = $r2.Content | ConvertFrom-Json
$pid1 = $created.post_id

# --- 4. idempotency: same token again must NOT create a second post
$r3 = Invoke-WebRequest -Uri "$base/api.php?action=create_post" -Method Post -Body $form -WebSession $session -UseBasicParsing
Write-Output ("RETRY:  " + $r3.Content)

# --- 5. get_posts must return it with the marker intact
$r4 = Invoke-WebRequest -Uri "$base/api.php?action=get_posts&type=image" -WebSession $session -UseBasicParsing
$data = $r4.Content | ConvertFrom-Json
$found = $data.posts | Where-Object { $_.id -eq $pid1 }
if ($found -and $found.description -like '*ASYVSSL_SAVE_V1:*') {
    Write-Output ("FEED:   post $pid1 present WITH marker -> addon will render Play chip. title=" + $found.title + " media=" + $found.media_type)
} else {
    Write-Output "FEED:   MISSING or marker lost!"
}

# --- 6. cleanup: delete the test post (its own owner session can do this)
$r5 = Invoke-WebRequest -Uri "$base/api.php?action=delete_post" -Method Post -Body @{ post_id = $pid1 } -WebSession $session -UseBasicParsing
Write-Output ("DELETE: " + $r5.Content)

# Generates a page at bingo/<initials>/index.html for every Player in roster.json, which redirects to their Card in
# the live Game, so the links handed out before Games lived in Firestore keep working. Removes generated pages for
# Players no longer in the Roster.
# Also lists every picture in bingo/hands/ in hands.json, for the hands that fly with the sausages.
# Run it after editing roster.json, the title in game.json or the pictures in bingo/hands/, then commit the result.
$ErrorActionPreference = 'Stop'

$bingoDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$generatorMarker = '<meta name="generator" content="bingo/build.ps1">'
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

$template = @'
<!DOCTYPE html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="generator" content="bingo/build.ps1">
	<meta http-equiv="refresh" content="0; url=../play/?player=__INITIALS__">
	<title>__TITLE__</title>
	<link rel="stylesheet" href="../bingo.css">
</head>
<body>
	<main class="app">
		<p class="message"><a href="../play/?player=__INITIALS__">Open your Card</a></p>
	</main>
</body>
</html>
'@

$roster = Get-Content (Join-Path $bingoDir 'roster.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$game = Get-Content (Join-Path $bingoDir 'game.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$template = $template.Replace('__TITLE__', [System.Net.WebUtility]::HtmlEncode($game.title))
$allInitials = @()

foreach ($player in $roster) {
	$initials = "$player".Trim().ToLowerInvariant()
	if ($initials -notmatch '^[a-z0-9-]+$') {
		throw "Invalid initials '$player': use only letters a-z, digits and '-'."
	}
	if ($allInitials -contains $initials) {
		throw "Duplicate initials '$initials' in roster.json."
	}
	$allInitials += $initials

	$playerDir = Join-Path $bingoDir $initials
	New-Item -ItemType Directory -Path $playerDir -Force | Out-Null
	[System.IO.File]::WriteAllText((Join-Path $playerDir 'index.html'), $template.Replace('__INITIALS__', $initials), $utf8NoBom)
	Write-Host "Redirect to the Card: bingo/$initials/"
}

Get-ChildItem $bingoDir -Directory | Where-Object { $allInitials -notcontains $_.Name } | ForEach-Object {
	$files = @(Get-ChildItem $_.FullName -Force)
	$page = Join-Path $_.FullName 'index.html'
	if ($files.Count -eq 1 -and (Test-Path $page) -and (Get-Content $page -Raw).Contains($generatorMarker)) {
		Remove-Item $_.FullName -Recurse
		Write-Host "Removed stale redirect: bingo/$($_.Name)/"
	}
}

$handFiles = @(Get-ChildItem (Join-Path $bingoDir 'hands') -File |
	Where-Object { $_.Extension -in '.png', '.jpg', '.jpeg', '.gif', '.webp' } |
	Sort-Object Name |
	ForEach-Object { $_.Name })
[System.IO.File]::WriteAllText((Join-Path $bingoDir 'hands.json'), (ConvertTo-Json -InputObject $handFiles -Compress) + "`n", $utf8NoBom)
Write-Host "Hand pictures: $($handFiles.Count) listed in bingo/hands.json"

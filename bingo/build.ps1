# Generates a Card page at bingo/<initials>/index.html for every Player in roster.json,
# and removes generated Card pages for Players no longer in the Roster.
# Run it after editing roster.json or the title in game.json, then commit the result.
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
	<meta name="bingo-player" content="__INITIALS__">
	<title>__TITLE__</title>
	<link rel="stylesheet" href="../bingo.css">
</head>
<body>
	<main id="app" class="app"></main>
	<script src="../bingo.js"></script>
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
	Write-Host "Card page: bingo/$initials/"
}

Get-ChildItem $bingoDir -Directory | Where-Object { $allInitials -notcontains $_.Name } | ForEach-Object {
	$files = @(Get-ChildItem $_.FullName -Force)
	$page = Join-Path $_.FullName 'index.html'
	if ($files.Count -eq 1 -and (Test-Path $page) -and (Get-Content $page -Raw).Contains($generatorMarker)) {
		Remove-Item $_.FullName -Recurse
		Write-Host "Removed stale Card page: bingo/$($_.Name)/"
	}
}

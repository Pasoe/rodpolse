# Lists every picture in bingo/hands/ in hands.json, for the hands that fly with the sausages.
# Run it after editing the pictures in bingo/hands/, then commit the result.
$ErrorActionPreference = 'Stop'

$bingoDir = Split-Path -Parent $MyInvocation.MyCommand.Definition
$utf8NoBom = New-Object System.Text.UTF8Encoding $false

$handFiles = @(Get-ChildItem (Join-Path $bingoDir 'hands') -File |
	Where-Object { $_.Extension -in '.png', '.jpg', '.jpeg', '.gif', '.webp' } |
	Sort-Object Name |
	ForEach-Object { $_.Name })
[System.IO.File]::WriteAllText((Join-Path $bingoDir 'hands.json'), (ConvertTo-Json -InputObject $handFiles -Compress) + "`n", $utf8NoBom)
Write-Host "Hand pictures: $($handFiles.Count) listed in bingo/hands.json"

# Sets the Password: asks for it at a hidden prompt and saves its hash in game.json as "passwordHash".
# Commit game.json and deploy; every device then asks for the new Password once.
# Remove passwordHash from game.json to open the game without a Password.
$ErrorActionPreference = 'Stop'

try {
	$securePassword = Read-Host 'New Password' -AsSecureString
	$password = [System.Net.NetworkCredential]::new('', $securePassword).Password.Trim()
	if (-not $password) {
		throw 'The Password cannot be empty.'
	}
	# The prefix must match PASSWORD_PREFIX in bingo.js.
	$bytes = [System.Text.Encoding]::UTF8.GetBytes("bingo-password|$password")
	$hash = -join ([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })

	$gamePath = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Definition) 'game.json'
	$json = [System.IO.File]::ReadAllText($gamePath)
	$newline = if ($json.Contains("`r`n")) { "`r`n" } else { "`n" }
	$property = "`"passwordHash`": `"$hash`""
	if ($json -match '"passwordHash"\s*:') {
		$json = [regex]::Replace($json, '"passwordHash"\s*:\s*"[^"]*"', $property)
	} else {
		$json = [regex]::Replace($json, '^\{\r?\n', "{$newline`t$property,$newline")
	}
	$json | ConvertFrom-Json | Out-Null
	[System.IO.File]::WriteAllText($gamePath, $json, (New-Object System.Text.UTF8Encoding $false))
	Write-Host "Saved the new Password's hash in game.json. Commit and deploy it to take effect."
} catch {
	Write-Host "Failed: $($_.Exception.Message)" -ForegroundColor Red
} finally {
	Read-Host 'Press Enter to close' | Out-Null
}

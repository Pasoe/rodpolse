# Sets the Password: asks for it at a hidden prompt and saves its hash in game.json as "passwordHash".
# With -Boss it sets the Boss Password instead, saved as "bossPasswordHash", which unlocks the Boss page (bingo/boss/).
# Commit game.json and deploy; every device then asks for the new password once.
# Remove passwordHash from game.json to open the game without a Password. The Boss page stays locked without bossPasswordHash.
param(
	[switch]$Boss
)
$ErrorActionPreference = 'Stop'

# The prefixes must match LOCKS in scripts/ui/lock.js.
$locks = @{
	Player = @{ Label = 'Password'; Property = 'passwordHash'; Prefix = 'bingo-password|' }
	Boss = @{ Label = 'Boss Password'; Property = 'bossPasswordHash'; Prefix = 'bingo-boss-password|' }
}
$lock = if ($Boss) { $locks.Boss } else { $locks.Player }
$otherLock = if ($Boss) { $locks.Player } else { $locks.Boss }

function Get-PasswordHash($prefix, $password) {
	$bytes = [System.Text.Encoding]::UTF8.GetBytes("$prefix$password")
	-join ([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })
}

try {
	$securePassword = Read-Host "New $($lock.Label)" -AsSecureString
	$password = [System.Net.NetworkCredential]::new('', $securePassword).Password.Trim()
	if (-not $password) {
		throw "The $($lock.Label) cannot be empty."
	}
	$hash = Get-PasswordHash $lock.Prefix $password

	$gamePath = Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Definition) 'game.json'
	$json = [System.IO.File]::ReadAllText($gamePath)
	if (($json | ConvertFrom-Json).($otherLock.Property) -eq (Get-PasswordHash $otherLock.Prefix $password)) {
		throw "The $($lock.Label) must not be the same as the $($otherLock.Label)."
	}
	$newline = if ($json.Contains("`r`n")) { "`r`n" } else { "`n" }
	$property = "`"$($lock.Property)`": `"$hash`""
	if ($json -match "`"$($lock.Property)`"\s*:") {
		$json = [regex]::Replace($json, "`"$($lock.Property)`"\s*:\s*`"[^`"]*`"", $property)
	} else {
		$json = [regex]::Replace($json, '^\{\r?\n', "{$newline`t$property,$newline")
	}
	$json | ConvertFrom-Json | Out-Null
	[System.IO.File]::WriteAllText($gamePath, $json, (New-Object System.Text.UTF8Encoding $false))
	Write-Host "Saved the new $($lock.Label)'s hash in game.json. Commit and deploy it to take effect."
} catch {
	Write-Host "Failed: $($_.Exception.Message)" -ForegroundColor Red
} finally {
	Read-Host 'Press Enter to close' | Out-Null
}
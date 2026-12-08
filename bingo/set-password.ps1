# Prints the hash of a new Big Boss Password for the Firestore document secrets/bigBoss { keyHash }, which the user
# creates or edits by hand in the Firebase console (see bingo/_docs/design.md, Permissions). Asks for the password at a
# hidden prompt. Games' Boss Passwords are set on the Big Boss page and Boss pages instead.
param(
	[switch]$BigBoss
)
$ErrorActionPreference = 'Stop'
if (-not $BigBoss) {
	throw 'Run it with -BigBoss. The team Password and the game.json Boss Password are gone.'
}

# The prefix must match unlockBigBoss in scripts/data/bosses.js.
$prefix = 'bingo-big-boss|'

try {
	$securePassword = Read-Host 'New Big Boss Password' -AsSecureString
	$password = [System.Net.NetworkCredential]::new('', $securePassword).Password.Trim()
	if (-not $password) {
		throw 'The Big Boss Password cannot be empty.'
	}
	$bytes = [System.Text.Encoding]::UTF8.GetBytes("$prefix$password")
	$hash = -join ([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') })
	Write-Host "keyHash for secrets/bigBoss: $hash"
} catch {
	Write-Host "Failed: $($_.Exception.Message)" -ForegroundColor Red
} finally {
	Read-Host 'Press Enter to close' | Out-Null
}

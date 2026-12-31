# Makes the key that release builds of the phone app are signed with. Run once: .\android\make-key.ps1
# You choose the password. The key goes to daybook-signing in your user folder, outside the project.
$ErrorActionPreference = 'Stop'
$keytool = 'C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe'
$folder = Join-Path $HOME 'daybook-signing'
$key = Join-Path $folder 'daybook.jks'
if (Test-Path $key) { Write-Host "There is already a key at $key. Nothing was changed."; return }

function Read-Secret($prompt) {
    $secret = Read-Host $prompt -AsSecureString
    (New-Object System.Net.NetworkCredential('', $secret)).Password
}
$password = Read-Secret 'Choose a password for the key (6 or more letters and numbers)'
if ($password -notmatch '^[\x21-\x7E]{6,}$') { Write-Host 'Use 6 or more English letters, numbers or symbols. Nothing was made.'; return }
if ($password -cne (Read-Secret 'Type it again')) { Write-Host 'The two did not match. Nothing was made.'; return }

New-Item -ItemType Directory -Force $folder | Out-Null
$env:DAYBOOK_KEY = $password
& $keytool -genkeypair -keystore $key -alias daybook -keyalg RSA -keysize 4096 -validity 10000 -dname 'CN=Daybook' -storepass:env DAYBOOK_KEY -keypass:env DAYBOOK_KEY
$env:DAYBOOK_KEY = $null
if (-not (Test-Path $key)) { Write-Host 'The key could not be made.'; return }

# where the build looks for it; this file is never committed
$settings = "storeFile=$($key.Replace('\', '/'))`npassword=$($password.Replace('\', '\\'))`n"
[System.IO.File]::WriteAllText((Join-Path $PSScriptRoot 'keystore.properties'), $settings, [System.Text.Encoding]::ASCII)

Write-Host ''
Write-Host "Done. Your key is in $folder"
Write-Host 'Copy that folder to a USB stick or another safe place, and remember the password.'
Write-Host 'Without both, no update can ever be installed over the app.'

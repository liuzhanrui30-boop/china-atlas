$ErrorActionPreference = 'Stop'
$folder = Join-Path (Split-Path -Parent $PSScriptRoot) '.atlas-media'
$target = Join-Path $folder 'deepseek.env'
Write-Host "China Atlas | DeepSeek local preview"
Write-Host "The key will be stored as plain text in $target (ignored by Git)."
Write-Host "Use a private Windows account. Never share this file or upload it with your app."
if (Test-Path -LiteralPath $target) {
  if ((Read-Host 'Replace the local preview key? Type YES to continue') -cne 'YES') {return}
}
$secret = Read-Host 'DeepSeek API key (hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
  $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr).Trim()
  if ($key -notmatch '^[a-zA-Z0-9_-]{16,256}$') {throw 'Unexpected key format. No file written.'}
  [System.IO.Directory]::CreateDirectory($folder) | Out-Null
  [System.IO.File]::WriteAllText($target, "DEEPSEEK_API_KEY=$key" + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
  Write-Host 'Configured for local preview only. Reopen the Assistant tab. Usage is billed by DeepSeek.'
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  $secret.Dispose()
  $key = $null
}

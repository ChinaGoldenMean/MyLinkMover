$zipPath = Join-Path $env:USERPROFILE ".tauri\nsis-3.11.zip"
$urls = @(
    "https://mirror.ghproxy.com/https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.11/nsis-3.11.zip",
    "https://ghp.ci/https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.11/nsis-3.11.zip",
    "https://github.com/tauri-apps/binary-releases/releases/download/nsis-3.11/nsis-3.11.zip"
)

foreach ($url in $urls) {
    Write-Host "Trying: $url"
    try {
        Invoke-WebRequest -Uri $url -OutFile $zipPath -TimeoutSec 60
        $size = (Get-Item $zipPath).Length
        if ($size -gt 1000000) {
            Write-Host "Download OK: $size bytes"
            exit 0
        } else {
            Write-Host "File too small: $size bytes, likely error page"
            Remove-Item $zipPath -Force -ErrorAction SilentlyContinue
        }
    } catch {
        Write-Host "Failed: $($_.Exception.Message)"
    }
}

Write-Host "All download attempts failed."
exit 1

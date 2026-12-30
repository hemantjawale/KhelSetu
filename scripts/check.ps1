# Run from PowerShell after installing the prerequisites listed in README.md.
$ErrorActionPreference = "Stop"
function Invoke-KhelSetuCheck {
    param([string]$Path, [scriptblock]$Check)
    Push-Location -LiteralPath (Join-Path $PSScriptRoot "../$Path")
    try {
        & $Check
        if ($LASTEXITCODE -ne 0) { throw "Check failed in $Path ($LASTEXITCODE)" }
    } finally {
        Pop-Location
    }
}
Invoke-KhelSetuCheck "ml" { python motion_packet.py }
Invoke-KhelSetuCheck "ml" { python train_review.py --demo }
Invoke-KhelSetuCheck "apps/web" { npm test }
Invoke-KhelSetuCheck "apps/web" { npm run typecheck }
Invoke-KhelSetuCheck "apps/web" { npm run build }
Invoke-KhelSetuCheck "apps/android" { .\gradlew.bat :app:assembleDebug :app:testDebugUnitTest }


Write-Host "Stopping NEXT PATH AI..." -ForegroundColor Cyan

$Ports = @(8000, 5173)

foreach ($Port in $Ports) {
    $Connections = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue

    foreach ($Connection in $Connections) {
        $ProcessIdToStop = $Connection.OwningProcess

        if ($ProcessIdToStop -ne 0) {
            Stop-Process -Id $ProcessIdToStop -Force -ErrorAction SilentlyContinue
            Write-Host "Stopped service on port $Port"
        }
    }
}

Write-Host "NEXT PATH AI services stopped." -ForegroundColor Green

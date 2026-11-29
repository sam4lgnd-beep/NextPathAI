param([string]$DatabaseName = 'nextpathai_db')

if ($DatabaseName -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') {
    Write-Host "Invalid database name. Use only letters, numbers and underscores, starting with a letter or underscore." -ForegroundColor Red
    exit 1
}

$ErrorActionPreference = "Stop"

$ProjectRoot = $PSScriptRoot
$BackupFile = Join-Path $ProjectRoot "database_backup\nextpathai_db.backup"
$EnvFile = Join-Path $ProjectRoot "backend\.env"
$EnvTemplate = Join-Path $ProjectRoot "backend\.env.example"
$Requirements = Join-Path $ProjectRoot "backend\requirements.txt"
$FrontendFolder = Join-Path $ProjectRoot "frontend"

$DatabaseCreated = $false
$EnvCreated = $false
$InstallationCompleted = $false

Write-Host "`n====================================" -ForegroundColor Cyan
Write-Host "       NEXT PATH AI INSTALLER" -ForegroundColor Cyan
Write-Host "====================================" -ForegroundColor Cyan

try {
    # Check required files
    foreach ($File in @($BackupFile, $EnvTemplate, $Requirements,
        (Join-Path $FrontendFolder "package-lock.json"))) {
        if (!(Test-Path $File)) {
            throw "Required file not found: $File"
        }
    }

    if (Test-Path $EnvFile) {
        throw "backend\.env already exists. Installer will not overwrite it."
    }

    # Find PostgreSQL tools
    $PgBin = "C:\Program Files\PostgreSQL\19\bin"
    $Psql = Join-Path $PgBin "psql.exe"
    $Createdb = Join-Path $PgBin "createdb.exe"
    $Dropdb = Join-Path $PgBin "dropdb.exe"
    $PgRestore = Join-Path $PgBin "pg_restore.exe"

    foreach ($Tool in @($Psql, $Createdb, $Dropdb, $PgRestore)) {
        if (!(Test-Path $Tool)) {
            throw "PostgreSQL 19 tools not found. Install PostgreSQL 19 first."
        }
    }

    # Check Python
    $PythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (!$PythonCommand) {
        throw "Python was not found. Install Python 3.11 and try again."
    }

    $PythonVersion = (& python --version 2>&1 | Out-String).Trim()
    if ($PythonVersion -notmatch "Python 3\.11\.") {
        throw "Python 3.11 is required. Detected: $PythonVersion"
    }

    # Check Node.js and npm
    if (!(Get-Command node -ErrorAction SilentlyContinue)) {
        throw "Node.js was not found. Install Node.js first."
    }
    if (!(Get-Command npm -ErrorAction SilentlyContinue)) {
        throw "npm was not found. Reinstall Node.js with npm."
    }

    Write-Host "`nChecking PostgreSQL connection..." -ForegroundColor Yellow

    $SecurePassword = Read-Host "Enter the PostgreSQL postgres-user password" -AsSecureString
    $BSTR = [IntPtr]::Zero
    $DbPassword = ""

    try {
        $BSTR = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecurePassword)
        $DbPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($BSTR)
        $env:PGPASSWORD = $DbPassword

        # Check database existence without modifying anything
        $DbQuery = "SELECT 1 FROM pg_database WHERE datname = '$DatabaseName'"
        $DbCheck = & $Psql -h localhost -p 5432 -U postgres -d postgres -tAc $DbQuery 2>&1

        if ($LASTEXITCODE -ne 0) {
            throw "Could not connect to PostgreSQL. Check the password and make sure PostgreSQL is running. Details: $DbCheck"
        }

        if (($DbCheck | Out-String).Trim() -eq "1") {
            throw "Database $DatabaseName already exists. Installer stopped to protect existing data. No database was changed."
        }

        Write-Host "`nCreating database..." -ForegroundColor Yellow

        & $Createdb -h localhost -p 5432 -U postgres -O postgres $DatabaseName
        if ($LASTEXITCODE -ne 0) {
            throw "Database creation failed."
        }
        $DatabaseCreated = $true

        Write-Host "Restoring database backup..." -ForegroundColor Yellow

        & $PgRestore -h localhost -p 5432 -U postgres -d $DatabaseName --no-owner --no-privileges $BackupFile

        if ($LASTEXITCODE -ne 0) {
            Write-Host "Restore failed. Removing the newly created incomplete database..." -ForegroundColor Yellow
            & $Dropdb -h localhost -p 5432 -U postgres $DatabaseName
            if ($LASTEXITCODE -eq 0) {
                $DatabaseCreated = $false
            }
            throw "Database restoration failed. The incomplete database was removed."
        }

        # Create a fresh application environment file
        if (Test-Path $EnvFile) {
            throw "backend\.env already exists. Installer will not overwrite it."
        }

        $Template = Get-Content $EnvTemplate -Raw
        $EscapedPassword = $DbPassword.Replace('\', '\\').Replace('"', '\"')
        $JwtBytes = New-Object byte[] 64
        $Rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try {
            $Rng.GetBytes($JwtBytes)
        }
        finally {
            $Rng.Dispose()
        }
        $JwtSecret = [BitConverter]::ToString($JwtBytes).Replace("-", "").ToLowerInvariant()

        $NewEnv = $Template.Replace("DB_PASSWORD=change_this_password", ('DB_PASSWORD="' + $EscapedPassword + '"'))
        $NewEnv = $NewEnv.Replace("replace_with_a_long_random_secret", $JwtSecret)
        $NewEnv = $NewEnv.Replace("DB_NAME=nextpathai_db", "DB_NAME=$DatabaseName")

        $Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText($EnvFile, $NewEnv, $Utf8NoBom)
        $EnvCreated = $true

        Write-Host "`nInstalling backend dependencies..." -ForegroundColor Yellow

        $VenvPython = Join-Path $ProjectRoot "backend\.venv\Scripts\python.exe"
        if (!(Test-Path $VenvPython)) {
            & python -m venv (Join-Path $ProjectRoot "backend\.venv")
            if ($LASTEXITCODE -ne 0) {
                throw "Could not create Python virtual environment."
            }
        }

        & $VenvPython -m pip install --upgrade pip
        if ($LASTEXITCODE -ne 0) {
            throw "Could not upgrade pip."
        }

        & $VenvPython -m pip install -r $Requirements
        if ($LASTEXITCODE -ne 0) {
            throw "Backend dependency installation failed."
        }

        Write-Host "`nInstalling frontend dependencies..." -ForegroundColor Yellow

        Push-Location $FrontendFolder
        try {
            & npm ci
            if ($LASTEXITCODE -ne 0) {
                throw "Frontend dependency installation failed."
            }
        }
        finally {
            Pop-Location
        }

        $InstallationCompleted = $true

        Write-Host "`n====================================" -ForegroundColor Green
        Write-Host "       INSTALLATION COMPLETE!" -ForegroundColor Green
        Write-Host "====================================" -ForegroundColor Green
        Write-Host "Database restored successfully."
        Write-Host "Application configuration created."
        Write-Host "Backend and frontend dependencies installed."
        Write-Host "`nTo launch NEXT PATH AI, run:"
        Write-Host ".\start.ps1" -ForegroundColor Cyan
    }
    finally {
        if (!$InstallationCompleted) {
            Write-Host "`nCleaning up incomplete installation..." -ForegroundColor Yellow

            if ($EnvCreated -and (Test-Path $EnvFile)) {
                try {
                    Remove-Item $EnvFile -Force -ErrorAction Stop
                    Write-Host "Removed generated backend configuration."
                }
                catch {
                    Write-Host "WARNING: Could not remove generated .env file." -ForegroundColor Red
                }
            }

            if ($DatabaseCreated -and $DbPassword) {
                try {
                    & $Dropdb -h localhost -p 5432 -U postgres $DatabaseName
                    if ($LASTEXITCODE -eq 0) {
                        Write-Host "Removed incomplete database."
                    }
                    else {
                        Write-Host "WARNING: Could not remove incomplete database. Check PostgreSQL manually." -ForegroundColor Red
                    }
                }
                catch {
                    Write-Host "WARNING: Database cleanup failed. Check PostgreSQL manually." -ForegroundColor Red
                }
            }
        }

        Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
        $DbPassword = $null
        if ($BSTR -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($BSTR)
        }
        if ($SecurePassword) {
            $SecurePassword.Dispose()
        }
    }
}
catch {
    Write-Host "`nINSTALLATION STOPPED:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    $global:LASTEXITCODE = 1
    exit 1
}
finally {
    Write-Host "`nPress Enter to close..."
    Read-Host
}

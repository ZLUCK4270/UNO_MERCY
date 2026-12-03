$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " UNO_MERCY - Validación Obligatoria Pre-Commit (Windows)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Get-Command link.exe -ErrorAction SilentlyContinue)) {
    $vsPaths = @(
        "C:\Program Files\Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat",
        "C:\Program Files\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat",
        "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat",
        "C:\Program Files\Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat",
        "C:\Program Files\Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat"
    )
    $vcvars = $vsPaths | Where-Object { Test-Path $_ } | Select-Object -First 1
    if ($vcvars) {
        Write-Host "[INFO] Cargando entorno MSVC desde $vcvars..." -ForegroundColor DarkGray
        $envLines = cmd /c "`"$vcvars`" >nul 2>&1 && set"
        foreach ($line in $envLines) {
            if ($line -match "^([^=]+)=(.*)$") {
                [System.Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
            }
        }
    }
}

$cargoBin = Join-Path $env:USERPROFILE ".cargo\bin"
if ((Test-Path $cargoBin) -and -not ($env:PATH -split ";" | Where-Object { $_ -eq $cargoBin })) {
    $env:PATH = "$cargoBin;$env:PATH"
}

$cargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
if (-not $cargoCmd) {
    Write-Host ""
    Write-Host "[BLOQUEADO: NO HACER COMMIT] 'cargo' no está instalado o no está en el PATH." -ForegroundColor Red
    Write-Host "Instala Rust desde https://rustup.rs y vuelve a ejecutar este script." -ForegroundColor Yellow
    exit 1
}

Write-Host "[1/3] Verificando formato (cargo fmt --all -- --check)..."
& cargo fmt --all -- --check
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "[BLOQUEADO: NO HACER COMMIT] Ejecuta 'cargo fmt --all' para corregir el formato." -ForegroundColor Red
    exit 1
}

Write-Host "[2/3] Verificando linter (cargo clippy --workspace --all-targets -- -D warnings)..."
& cargo clippy --workspace --all-targets -- -D warnings
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "[BLOQUEADO: NO HACER COMMIT] Clippy encontró problemas." -ForegroundColor Red
    exit 1
}

Write-Host "[3/3] Ejecutando tests del workspace (cargo test --workspace)..."
& cargo test --workspace
if ($LASTEXITCODE -ne 0) {
    Write-Host ""
    Write-Host "[BLOQUEADO: NO HACER COMMIT] Fallaron uno o más tests." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[APROBADO PARA COMMIT] Todos los tests y checks pasaron correctamente." -ForegroundColor Green
exit 0

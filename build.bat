@echo off
setlocal
set OUTPUT=lanflow.exe
set "LOCAL_UPX=%~dp0tools\upx\upx.exe"

if exist "%LOCAL_UPX%" (
    set "UPX_EXE=%LOCAL_UPX%"
) else (
    where upx >nul 2>&1
    if errorlevel 1 (
        echo UPX was not found. Install UPX or place upx.exe in tools\upx.
        exit /b 1
    )
    set "UPX_EXE=upx"
)

echo Building optimized LanFlow...
go build -trimpath -ldflags "-s -w" -o %OUTPUT% .

if errorlevel 1 (
    echo Build failed!
    exit /b 1
)

echo Compressing %OUTPUT% with UPX...
%UPX_EXE% --best --lzma %OUTPUT%

if errorlevel 1 (
    echo UPX compression failed!
    exit /b 1
)

echo Build complete: %OUTPUT%
endlocal

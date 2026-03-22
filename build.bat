@echo off
set VERSION=1.0.0
set OUTPUT=lanflow.exe

echo Building LanFlow v%sVERSION%...
go build -ldflags "-X main.version=%VERSION%" -o %OUTPUT% .

if errorlevel 1 (
    echo Build failed!
    exit /b 1
)

echo Build complete: %OUTPUT%

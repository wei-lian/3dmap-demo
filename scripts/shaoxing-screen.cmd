@echo off
setlocal
chcp 65001 >nul
set "nodebin=%~dp0runtime\node.exe"
if not exist "%nodebin%" (
  where.exe node.exe >nul 2>nul
  if errorlevel 1 (
    echo 未找到内置运行时。请完整解压放映包，或安装 Node.js 18 及更新版本。
    pause
    exit /b 1
  )
  set "nodebin=node.exe"
)
"%nodebin%" -e "process.exit(Number(process.versions.node.split('.')[0]) < 18 ? 1 : 0)"
if errorlevel 1 (
  echo 当前 Node.js 版本过低，请升级到 18 或更新版本。
  pause
  exit /b 1
)
set "launch=--open"
if /i "%~1"=="--no-open" set "launch="
"%nodebin%" "%~dp0shaoxing-exhibit.mjs" %launch%
if errorlevel 1 (
  pause
  exit /b 1
)

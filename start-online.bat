@echo off
chcp 65001 >nul
title 桌游会所 - 联机模式
echo ========================================
echo    桌游会所 - 联机启动中...
echo ========================================
echo.

cd /d D:\桌游

echo [1/4] 检查构建产物...
if not exist "dist\index.html" (
  echo 未找到 dist\index.html，正在构建前端...
  call npm run build
  if errorlevel 1 (
    echo 构建失败！
    pause
    exit /b 1
  )
)

echo [2/4] 启动后端服务器...
start "桌游会所 Server" cmd /c "cd /d D:\桌游\server && npx tsx src\main.ts"

timeout /t 4 /nobreak >nul

echo [3/4] 启动 cloudflared 隧道...
REM Check if cloudflared is installed
where cloudflared >nul 2>nul
if errorlevel 1 (
  echo.
  echo [警告] 未找到 cloudflared，跳过公网隧道。
  echo 本地访问地址：http://localhost:3001
  echo.
  start http://localhost:3001
  echo.
  echo 按任意键关闭此窗口（服务器将继续运行）...
  pause >nul
  exit /b 0
)

REM Start cloudflared in background, capture output to temp file
set TUNNEL_LOG=%TEMP%\cloudflared_output.txt
start /b "" cloudflared tunnel --url http://localhost:3001 > "%TUNNEL_LOG%" 2>&1

echo 正在等待隧道建立...
set TUNNEL_URL=
set TRY=0

:WAIT_TUNNEL
timeout /t 3 /nobreak >nul
set /a TRY+=1

REM Parse the log file for the HTTPS URL
for /f "tokens=2 delims= " %%a in ('findstr /C:"https://" "%TUNNEL_LOG%" 2^>nul') do (
  if not defined TUNNEL_URL set TUNNEL_URL=%%a
)

if not defined TUNNEL_URL (
  if %TRY% LSS 10 (
    echo   重试中... ^(尝试 %TRY%/10^)
    goto WAIT_TUNNEL
  )
  echo   [警告] 未能获取隧道地址，请检查 cloudflared 输出。
  echo   本地访问地址：http://localhost:3001
  start http://localhost:3001
  echo.
  echo 按任意键关闭此窗口（服务器将继续运行）...
  pause >nul
  exit /b 0
)

echo [4/4] 隧道已建立！
echo.
echo ========================================
echo    联机地址（分享这个给朋友）：
echo    %TUNNEL_URL%
echo ========================================
echo.
echo    本地地址：http://localhost:3001
echo.
start %TUNNEL_URL%

echo.
echo 按任意键关闭此窗口（服务器和隧道将继续运行）...
pause >nul

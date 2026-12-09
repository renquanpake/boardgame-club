@echo off
chcp 65001 >nul
title 桌游会所 - 预览模式
echo ========================================
echo    桌游会所 - 预览模式
echo ========================================
echo.

cd /d D:\桌游

echo [1/2] 启动预览服务器...
echo.
start "桌游会所 Preview" cmd /c "npx vite preview --port 4173 --host"

timeout /t 2 /nobreak >nul

echo [2/2] 打开浏览器...
start http://localhost:4173

echo.
echo ========================================
echo    预览模式启动完成！
echo    http://localhost:4173
echo ========================================
echo.
pause >nul

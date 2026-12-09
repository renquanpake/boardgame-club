@echo off
chcp 65001 >nul
title 桌游会所 - 开发服务器
echo ========================================
echo    桌游会所 - 启动中...
echo ========================================
echo.

cd /d D:\桌游

echo [1/3] 启动后端服务器...
start "桌游会所 Backend" cmd /c "cd /d D:\桌游\server && npx tsx src\main.ts"

REM Wait for backend to start
timeout /t 4 /nobreak >nul

echo [2/3] 启动前端开发服务器...
start "桌游会所 Frontend" cmd /c "npm run dev"

REM Wait for frontend to start
timeout /t 4 /nobreak >nul

echo [3/3] 打开浏览器...
start http://localhost:5174

echo.
echo ========================================
echo    启动完成！
echo    前端: http://localhost:5174
echo    后端: http://localhost:3001
echo ========================================
echo.
echo 按任意键关闭此窗口...
pause >nul

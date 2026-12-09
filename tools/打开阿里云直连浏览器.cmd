@echo off
setlocal
rem 单独启动一个不走系统代理的浏览器窗口，用来看阿里云/国内站点。
rem 不修改 Windows 系统代理，不影响 Codex 使用 VPN。

set URL=https://bailian.console.aliyun.com/
set PROFILE=%TEMP%\aliyun-direct-browser-profile

if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --user-data-dir="%PROFILE%" --proxy-server="direct://" --proxy-bypass-list="*" "%URL%"
  exit /b
)

if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --user-data-dir="%PROFILE%" --proxy-server="direct://" --proxy-bypass-list="*" "%URL%"
  exit /b
)

if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --user-data-dir="%PROFILE%" --proxy-server="direct://" --proxy-bypass-list="*" "%URL%"
  exit /b
)

echo 没找到 Edge 或 Chrome，请手动安装/确认路径。
pause

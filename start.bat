@echo off
chcp 65001 >nul
title 生活助理 Cloud
cd /d "%~dp0"
if exist "..\life-assistant\python\python.exe" (
    set PY=..\life-assistant\python\python.exe
) else (
    set PY=python
)
echo 启动中... 打开 http://127.0.0.1:8787
"%PY%" server.py %1
pause
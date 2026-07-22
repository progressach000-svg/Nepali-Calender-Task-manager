@echo off
title Nepali BS Calendar App Launcher
echo Checking Python environment...

:: Try running standard python
python --version >nul 2>&1
if %errorlevel% equ 0 (
    echo Launching app with system Python...
    python server.py
    exit /b
)

:: Try running with absolute pythoncore path
set ABS_PATH="C:\Users\ACER\AppData\Local\Python\pythoncore-3.14-64\python.exe"
if exist %ABS_PATH% (
    echo Launching app with local Python core...
    %ABS_PATH% server.py
    exit /b
)

echo ERROR: Python is not installed or not in path!
echo Please install Python 3.10+ from python.org to run this application.
pause

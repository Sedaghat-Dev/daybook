; the app adds itself to Windows startup while a second device is on; uninstalling takes that out
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Daybook"
!macroend

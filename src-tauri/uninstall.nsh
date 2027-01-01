; takes out what the app added to Windows: starting with it (earlier versions), and the evening reminder
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Daybook"
  nsExec::Exec 'schtasks /Delete /TN "Daybook reminder" /F'
  Pop $0
  DeleteRegKey HKCU "Software\Classes\daybook"
!macroend

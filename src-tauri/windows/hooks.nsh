; See docs/adr/0006-windows-installer.md

!define OPENRIZE_RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"
!define OPENRIZE_APPROVED_KEY "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run"
!define OPENRIZE_RUN_VALUE "OpenRize"
!define OPENRIZE_EXEC_TIMEOUT 30000

!macro NSIS_HOOK_POSTINSTALL
  ${If} ${FileExists} "$INSTDIR\rize.exe"
    nsExec::Exec /TIMEOUT=${OPENRIZE_EXEC_TIMEOUT} '"$INSTDIR\rize.exe" install-path'
    Pop $0
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ${If} $UpdateMode <> 1
    ${If} ${FileExists} "$INSTDIR\rize.exe"
      nsExec::Exec /TIMEOUT=${OPENRIZE_EXEC_TIMEOUT} '"$INSTDIR\rize.exe" uninstall-path'
      Pop $0
    ${EndIf}
    DeleteRegValue HKCU "${OPENRIZE_RUN_KEY}" "${OPENRIZE_RUN_VALUE}"
    DeleteRegValue HKCU "${OPENRIZE_APPROVED_KEY}" "${OPENRIZE_RUN_VALUE}"
  ${EndIf}
!macroend

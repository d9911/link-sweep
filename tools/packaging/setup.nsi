; Installer for one user, without administrator rights.
Unicode true
SetCompressor /SOLID lzma
!include MUI2.nsh
!include FileFunc.nsh

!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\LinkSweep"
Name "Link Sweep"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\Link Sweep"
InstallDirRegKey HKCU "${KEY}" "InstallLocation"
RequestExecutionLevel user
ManifestDPIAware true
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Link Sweep"
VIAddVersionKey "FileDescription" "Link Sweep ${VERSION}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Denis Gutsuliak, MIT"

!define MUI_ICON "${FOLDER}/link-sweep.ico"
!define MUI_UNICON "${FOLDER}/link-sweep.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\LinkSweep.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_LICENSE "${FOLDER}/LICENSE.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
; The first one is used when there is no translation.
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "Japanese"
!insertmacro MUI_LANGUAGE "Korean"
!insertmacro MUI_LANGUAGE "PortugueseBR"

; Stops only the Node.js of this folder: its files cannot be replaced while it works.
; The installer is a 32-bit program, Sysnative leads it to PowerShell that sees 64-bit programs.
!macro StopApplication
  System::Call 'kernel32::SetEnvironmentVariable(t "LINK_SWEEP_NODE", t "$INSTDIR\runtime\node.exe")'
  nsExec::Exec `"$WINDIR\Sysnative\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "Get-Process node -ErrorAction SilentlyContinue | Where-Object { $$_.Path -eq $$env:LINK_SWEEP_NODE } | Stop-Process -Force; Start-Sleep -Milliseconds 500"`
  Pop $0
!macroend

!macro RemoveProgram
  RMDir /r "$INSTDIR\app"
  RMDir /r "$INSTDIR\runtime"
  Delete "$INSTDIR\LinkSweep.exe"
  Delete "$INSTDIR\link-sweep.cmd"
  Delete "$INSTDIR\link-sweep.ico"
  Delete "$INSTDIR\LICENSE.txt"
!macroend

Section
  !insertmacro StopApplication
  !insertmacro RemoveProgram
  SetOutPath "$INSTDIR"
  File /r "${FOLDER}/*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Link Sweep.lnk" "$INSTDIR\LinkSweep.exe" "" "$INSTDIR\link-sweep.ico"
  WriteRegStr HKCU "${KEY}" "DisplayName" "Link Sweep"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\link-sweep.ico"
  WriteRegStr HKCU "${KEY}" "Publisher" "Denis Gutsuliak"
  WriteRegStr HKCU "${KEY}" "URLInfoAbout" "${REPOSITORY}"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $0
SectionEnd

Section "Uninstall"
  !insertmacro StopApplication
  !insertmacro RemoveProgram
  Delete "$SMPROGRAMS\Link Sweep.lnk"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR" ; only if nothing of the user is left there
  DeleteRegKey HKCU "${KEY}"
SectionEnd

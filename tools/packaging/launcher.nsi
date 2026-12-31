; LinkSweep.exe: starts the application without a console window and leaves.
Unicode true
Name "Link Sweep"
OutFile "${OUTPUT}"
Icon "${FOLDER}/link-sweep.ico"
RequestExecutionLevel user
SilentInstall silent
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Link Sweep"
VIAddVersionKey "FileDescription" "Link Sweep"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Denis Gutsuliak, MIT"

Section
  SetOutPath "$EXEDIR"
  ExecShell "open" "$EXEDIR\runtime\node.exe" '"$EXEDIR\app\server.mjs" --open --idle 30' SW_HIDE
SectionEnd

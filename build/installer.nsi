; Installer di CONTI Gestionale costruito con makensis nativo (senza Wine).
; Riproduce le impostazioni di electron-builder: installazione per l'utente in
; %LOCALAPPDATA%\Programs\CONTI Gestionale, stessa chiave di disinstallazione (appId it.contiimmobiliare.pagamenti),
; collegamenti sul desktop e nel menu Start. I dati in %APPDATA%\ContiPagamenti non vengono toccati.
; Uso: makensis -DVERSIONE=2.11.1 -DSORGENTE=release/win-unpacked -DUSCITA=release/CONTI-Gestionale-Setup-2.11.1.exe build/installer.nsi

Unicode true
SetCompressor /SOLID lzma
!include "MUI2.nsh"
!include "FileFunc.nsh"

!define NOME "CONTI Gestionale"
!define EXE "CONTI Gestionale.exe"
!define DISINSTALLA "Uninstall CONTI Gestionale.exe"
!define GUID "a505dfa3-10a9-5139-9f0f-fa905e999502"
!define CHIAVE_UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\${GUID}"
!define CHIAVE_APP "Software\${GUID}"

Name "${NOME}"
OutFile "${USCITA}"
RequestExecutionLevel user
InstallDir "$LOCALAPPDATA\Programs\${NOME}"
InstallDirRegKey HKCU "${CHIAVE_APP}" "InstallLocation"
BrandingText "Conti Immobiliare"
VIProductVersion "${VERSIONE}.0"
VIAddVersionKey /LANG=1040 "ProductName" "${NOME}"
VIAddVersionKey /LANG=1040 "FileDescription" "${NOME}"
VIAddVersionKey /LANG=1040 "CompanyName" "Conti Immobiliare"
VIAddVersionKey /LANG=1040 "LegalCopyright" "© 2026 Conti Immobiliare"
VIAddVersionKey /LANG=1040 "FileVersion" "${VERSIONE}"
VIAddVersionKey /LANG=1040 "ProductVersion" "${VERSIONE}"

; Con /AGGIORNA (avvio dal programma stesso) salta la scelta della cartella, installa e riapre il programma.
Var Aggiorna

!define MUI_ICON "build/icon.ico"
!define MUI_UNICON "build/icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Avvia ${NOME}"
!define MUI_PAGE_CUSTOMFUNCTION_PRE SaltaSeAggiorna
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_PRE RiapriSeAggiorna
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Italian"

Function .onInit
  StrCpy $Aggiorna 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/AGGIORNA" $1
  IfErrors +2
  StrCpy $Aggiorna 1
FunctionEnd

Function SaltaSeAggiorna
  StrCmp $Aggiorna 1 0 +2
  Abort
FunctionEnd

; aggiornamento: al posto della pagina finale riapre subito il programma
Function RiapriSeAggiorna
  StrCmp $Aggiorna 1 0 +3
  Exec '"$INSTDIR\${EXE}"'
  Abort
FunctionEnd

; Chiude il programma se è aperto (anche quello nascosto nell'area di notifica)
!macro ChiudiProgramma
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Sleep 1500
!macroend

Section "Installa"
  !insertmacro ChiudiProgramma
  ; rimuove i file della versione precedente (non i dati, che sono in %APPDATA%)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  SetOutPath "$INSTDIR"
  File /r "${SORGENTE}\*.*"
  WriteUninstaller "$INSTDIR\${DISINSTALLA}"

  CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${EXE}"
  CreateShortCut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${EXE}"

  WriteRegStr HKCU "${CHIAVE_APP}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "DisplayName" "${NOME} ${VERSIONE}"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "DisplayVersion" "${VERSIONE}"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "Publisher" "Conti Immobiliare"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHIAVE_UNINST}" "UninstallString" '"$INSTDIR\${DISINSTALLA}" /currentuser'
  WriteRegStr HKCU "${CHIAVE_UNINST}" "QuietUninstallString" '"$INSTDIR\${DISINSTALLA}" /currentuser /S'
  WriteRegDWORD HKCU "${CHIAVE_UNINST}" "NoModify" 1
  WriteRegDWORD HKCU "${CHIAVE_UNINST}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${CHIAVE_UNINST}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  !insertmacro ChiudiProgramma
  Delete "$DESKTOP\${NOME}.lnk"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${CHIAVE_UNINST}"
  DeleteRegKey HKCU "${CHIAVE_APP}"
SectionEnd

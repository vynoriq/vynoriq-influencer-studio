; Vynoriq Influencer Studio installer (electron-builder includes this file).
; One dark window with three pages: welcome (with the folder), installing, ready. Pictures come from tools/make-setup-art.cjs.
ManifestDPIAware true
!ifndef BUILD_UNINSTALLER
  AutoCloseWindow true
!endif

!include LogicLib.nsh
!include nsDialogs.nsh
!include WinMessages.nsh
!include FileFunc.nsh

!ifndef BUILD_UNINSTALLER

!define V_BG FF5D8F
!define V_BGREF 0x8F5DFF
!define ART "${BUILD_RESOURCES_DIR}\setup"
!define MUI_CUSTOMFUNCTION_GUIINIT vGuiInit

Var vZ      ; display scale of the pictures, in percent
Var vPage
Var vPath
Var vPathText
Var vMain
Var vSide
Var vMainPic
Var vMainHot
Var vSidePic
Var vSideHot
Var vOver
Var vHand
Var vFont

!macro vArt Z
  ${Case} ${Z}
    File "/oname=$PLUGINSDIR\welcome.jpg" "${ART}\welcome-${Z}.jpg"
    File "/oname=$PLUGINSDIR\install.jpg" "${ART}\install-${Z}.jpg"
    File "/oname=$PLUGINSDIR\done.jpg" "${ART}\done-${Z}.jpg"
    File "/oname=$PLUGINSDIR\b-install.png" "${ART}\b-install-${Z}.png"
    File "/oname=$PLUGINSDIR\h-install.png" "${ART}\h-install-${Z}.png"
    File "/oname=$PLUGINSDIR\b-change.png" "${ART}\b-change-${Z}.png"
    File "/oname=$PLUGINSDIR\h-change.png" "${ART}\h-change-${Z}.png"
    File "/oname=$PLUGINSDIR\b-open.png" "${ART}\b-open-${Z}.png"
    File "/oname=$PLUGINSDIR\h-open.png" "${ART}\h-open-${Z}.png"
    File "/oname=$PLUGINSDIR\b-close.png" "${ART}\b-close-${Z}.png"
    File "/oname=$PLUGINSDIR\h-close.png" "${ART}\h-close-${Z}.png"
    ${Break}
!macroend

; design pixels -> screen pixels
!macro vPx OUT N
  IntOp ${OUT} ${N} * $vZ
  IntOp ${OUT} ${OUT} / 100
!macroend
!define vPx "!insertmacro vPx"

; picture file (jpg or png) -> bitmap handle
!macro vLoad OUT FILE
  StrCpy ${OUT} 0
  System::Call 'gdiplus::GdipCreateBitmapFromFile(w "${FILE}", *p 0 r8)'
  System::Call 'gdiplus::GdipCreateHBITMAPFromBitmap(p r8, *p 0 r9, i 0xFFFF5D8F)'
  System::Call 'gdiplus::GdipDisposeImage(p r8)'
  StrCpy ${OUT} $9
!macroend
!define vLoad "!insertmacro vLoad"

; A button drawn as a picture. Needs the page in $vPage.
!macro vButton OUT NAME X Y W H FN
  ${vPx} $1 ${X}
  ${vPx} $2 ${Y}
  ${vPx} $3 ${W}
  ${vPx} $4 ${H}
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${WS_CLIPSIBLINGS}|${SS_BITMAP}|${SS_NOTIFY} 0 $1 $2 $3 $4 "${NAME}"
  Pop ${OUT}
  ${NSD_OnClick} ${OUT} ${FN}
!macroend

!macro vBackground NAME
  ${vPx} $3 900
  ${vPx} $4 540
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${WS_CLIPSIBLINGS}|${SS_BITMAP} 0 0 0 $3 $4 ""
  Pop $0
  ${vLoad} $1 "$PLUGINSDIR\${NAME}.jpg"
  SendMessage $0 ${STM_SETIMAGE} 0 $1
  ; behind everything else on the page
  System::Call 'user32::SetWindowPos(p $0, p 1, i 0, i 0, i 0, i 0, i 0x13)'
!macroend

!macro vButtonPics MAIN SIDE
  StrCpy $vOver 0
  ${vLoad} $vMainPic "$PLUGINSDIR\b-${MAIN}.png"
  ${vLoad} $vMainHot "$PLUGINSDIR\h-${MAIN}.png"
  ${vLoad} $vSidePic "$PLUGINSDIR\b-${SIDE}.png"
  ${vLoad} $vSideHot "$PLUGINSDIR\h-${SIDE}.png"
  SendMessage $vMain ${STM_SETIMAGE} 0 $vMainPic
  SendMessage $vSide ${STM_SETIMAGE} 0 $vSidePic
  ${NSD_CreateTimer} vHover 40
!macroend

!macro vHide ID
  ; NSIS shows its buttons again on every page, so they are also moved outside the window
  GetDlgItem $4 $HWNDPARENT ${ID}
  ShowWindow $4 ${SW_HIDE}
  System::Call 'user32::SetWindowPos(p $4, p 0, i -4000, i -4000, i 0, i 0, i 0x15)'
!macroend

; The functions are written out here, after electron-builder has declared what they use.
!macro customWelcomePage
Function vGuiInit
  InitPluginsDir
  System::Call 'user32::GetDC(p 0) p .r0'
  System::Call 'gdi32::GetDeviceCaps(p r0, i 88) i .r1'
  System::Call 'user32::ReleaseDC(p 0, p r0)'
  IntOp $1 $1 * 100
  IntOp $1 $1 / 96
  ; the largest picture set that fits the display scale and the screen
  System::Call 'user32::GetSystemMetrics(i 1) i .r2'
  StrCpy $vZ 100
  ${ForEach} $3 125 300 + 25
    ${If} $3 != 275
    ${AndIf} $3 <= $1
      IntOp $4 $3 * 600
      IntOp $4 $4 / 100
      ${If} $4 < $2
        StrCpy $vZ $3
      ${EndIf}
    ${EndIf}
  ${Next}
  ${Switch} $vZ
    !insertmacro vArt 100
    !insertmacro vArt 125
    !insertmacro vArt 150
    !insertmacro vArt 175
    !insertmacro vArt 200
    !insertmacro vArt 225
    !insertmacro vArt 250
    !insertmacro vArt 300
  ${EndSwitch}
  System::Call '*(i 1, p 0, i 0, i 0) p .r0'
  System::Call 'gdiplus::GdiplusStartup(*p .r1, p r0, p 0)'
  System::Free $0
  System::Call 'user32::LoadCursor(p 0, i 32649) p .r0'
  StrCpy $vHand $0
  ${vPx} $0 13
  System::Call 'gdi32::CreateFont(i -r0, i 0, i 0, i 0, i 400, i 0, i 0, i 0, i 1, i 0, i 0, i 5, i 0, t "Segoe UI") p .r1'
  StrCpy $vFont $1

  ; a dark title bar that runs into the window (Windows 10 and 11; older versions ignore it)
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 0, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i ${V_BGREF}, i 4)'
  SetCtlColors $HWNDPARENT 0x2A0615 0x${V_BG}

  ; hide the classic header, lines, branding and buttons: the pages draw their own
  ${ForEach} $3 1034 1039 + 1
    GetDlgItem $4 $HWNDPARENT $3
    ShowWindow $4 ${SW_HIDE}
  ${Next}
  !insertmacro vHide 1
  !insertmacro vHide 2
  !insertmacro vHide 3
  !insertmacro vHide 1028
  !insertmacro vHide 1256
  !insertmacro vHide 1035
  !insertmacro vHide 1045

  ; size the window to the picture and put it in the middle of the screen
  ${vPx} $5 900
  ${vPx} $6 540
  System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -16) i .r7'
  System::Call '*(i 0, i 0, i r5, i r6) p .r0'
  System::Call 'user32::AdjustWindowRect(p r0, i r7, i 0)'
  System::Call '*$0(i .r1, i .r2, i .r3, i .r4)'
  System::Free $0
  IntOp $3 $3 - $1
  IntOp $4 $4 - $2
  System::Call 'user32::GetSystemMetrics(i 0) i .r1'
  System::Call 'user32::GetSystemMetrics(i 1) i .r2'
  IntOp $1 $1 - $3
  IntOp $1 $1 / 2
  IntOp $2 $2 - $4
  IntOp $2 $2 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i r1, i r2, i r3, i r4, i 0x34)'
  GetDlgItem $4 $HWNDPARENT 1018
  System::Call 'user32::SetWindowPos(p r4, p 0, i 0, i 0, i r5, i r6, i 0x14)'
FunctionEnd

; lights a button under the mouse and shows the hand
Function vHover
  System::Call '*(i 0, i 0) p .r5'
  System::Call 'user32::GetCursorPos(p r5)'
  System::Call '*$5(i .r1, i .r2)'
  System::Free $5
  System::Call 'user32::WindowFromPoint(i r1, i r2) p .r3'
  ${If} $3 == $vOver
    Return
  ${EndIf}
  ${If} $vOver == $vMain
    SendMessage $vMain ${STM_SETIMAGE} 0 $vMainPic
  ${ElseIf} $vOver == $vSide
    SendMessage $vSide ${STM_SETIMAGE} 0 $vSidePic
  ${EndIf}
  StrCpy $vOver $3
  StrCpy $4 0
  ${If} $3 == $vMain
    SendMessage $vMain ${STM_SETIMAGE} 0 $vMainHot
    StrCpy $4 $vHand
  ${ElseIf} $3 == $vSide
    SendMessage $vSide ${STM_SETIMAGE} 0 $vSideHot
    StrCpy $4 $vHand
  ${EndIf}
  ${If} $4 == 0
    System::Call 'user32::LoadCursor(p 0, i 32512) p .r4'
  ${EndIf}
  System::Call 'user32::SetClassLong(p $vMain, i -12, p r4)'
FunctionEnd

Function vNext
  SendMessage $HWNDPARENT ${WM_COMMAND} 1 0
FunctionEnd

; --- page 1: welcome and folder ---
Function vWelcome
  ${If} ${Silent}
  ${OrIf} ${isUpdated}
    Abort
  ${EndIf}
  nsDialogs::Create 1018
  Pop $vPage
  SetCtlColors $vPage 0x2A0615 0x${V_BG}
  !insertmacro vButton $vMain install 44 462 344 44 vNext
  !insertmacro vButton $vSide change 304 408 84 34 vChange
  ${vPx} $1 44
  ${vPx} $2 392
  ${vPx} $3 250
  ${vPx} $4 20
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${WS_CLIPSIBLINGS} 0 $1 $2 $3 $4 "Install folder"
  Pop $0
  SendMessage $0 ${WM_SETFONT} $vFont 1
  SetCtlColors $0 0x2A0615 0x${V_BG}
  ${vPx} $2 416
  nsDialogs::CreateControl STATIC ${WS_VISIBLE}|${WS_CHILD}|${WS_CLIPSIBLINGS}|0x8080 0 $1 $2 $3 $4 "$INSTDIR"
  Pop $vPathText
  SendMessage $vPathText ${WM_SETFONT} $vFont 1
  SetCtlColors $vPathText 0x2A0615 0x${V_BG}
  !insertmacro vBackground welcome
  !insertmacro vButtonPics install change
  StrCpy $vPath $INSTDIR
  nsDialogs::Show
FunctionEnd

Function vChange
  nsDialogs::SelectFolderDialog "Choose the folder for Vynoriq Influencer Studio" "$PROGRAMFILES"
  Pop $0
  ${If} $0 == error
  ${OrIf} $0 == ""
    Return
  ${EndIf}
  ; always a folder of its own, so uninstalling never touches other files
  ${GetFileName} $0 $1
  ${If} $1 != "${APP_FILENAME}"
    ${If} $1 == ""
      StrCpy $0 $0 -1
    ${EndIf}
    StrCpy $0 "$0\${APP_FILENAME}"
  ${EndIf}
  StrCpy $vPath $0
  ${NSD_SetText} $vPathText $vPath
FunctionEnd

Function vWelcomeLeave
  ${NSD_KillTimer} vHover
FunctionEnd

; The install mode page (next in electron-builder's order) sets the folder again, so the choice is applied here, just before installing.
Function vBeforeInstall
  ${If} $vPath != ""
    StrCpy $INSTDIR $vPath
  ${EndIf}
FunctionEnd

; --- page 2: installing ---
Function vInstallShow
  FindWindow $0 "#32770" "" $HWNDPARENT
  StrCpy $vPage $0
  SetCtlColors $vPage 0x2A0615 0x${V_BG}
  ${vPx} $3 900
  ${vPx} $4 540
  System::Call 'user32::SetWindowPos(p $vPage, p 0, i 0, i 0, i r3, i r4, i 0x14)'
  GetDlgItem $1 $vPage 1027
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $vPage 1016
  ShowWindow $1 ${SW_HIDE}
  GetDlgItem $1 $vPage 1006
  ShowWindow $1 ${SW_HIDE}
  ; a slim flat bar in the app's pink
  GetDlgItem $1 $vPage 1004
  System::Call 'uxtheme::SetWindowTheme(p r1, w " ", w " ")'
  System::Call 'user32::SetWindowLong(p r1, i -20, i 0)'
  System::Call 'user32::GetWindowLong(p r1, i -16) i .r2'
  IntOp $2 $2 & 0xFF7FFFFF
  IntOp $2 $2 | 0x04000001
  System::Call 'user32::SetWindowLong(p r1, i -16, i r2)'
  SendMessage $1 0x409 0 0x15062A
  SendMessage $1 0x2001 0 0xD2BEFF
  ${vPx} $3 44
  ${vPx} $4 226
  ${vPx} $5 320
  ${vPx} $6 6
  System::Call 'user32::SetWindowPos(p r1, p 0, i r3, i r4, i r5, i r6, i 0x34)'
  ${vPx} $3 900
  ${vPx} $4 540
  System::Call 'user32::CreateWindowEx(i 0, t "STATIC", t "", i ${WS_VISIBLE}|${WS_CHILD}|${WS_CLIPSIBLINGS}|${SS_BITMAP}, i 0, i 0, i r3, i r4, p $vPage, p 0, p 0, p 0) p .r0'
  ${vLoad} $1 "$PLUGINSDIR\install.jpg"
  SendMessage $0 ${STM_SETIMAGE} 0 $1
  System::Call 'user32::SetWindowPos(p $0, p 1, i 0, i 0, i 0, i 0, i 0x13)'
FunctionEnd

; --- page 3: ready ---
Function vOpen
  StrCpy $1 ""
  ${If} ${isUpdated}
    StrCpy $1 "--updated"
  ${EndIf}
  HideWindow
  ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
  Call vNext
FunctionEnd

Function vDone
  nsDialogs::Create 1018
  Pop $vPage
  SetCtlColors $vPage 0x2A0615 0x${V_BG}
  !insertmacro vButton $vMain open 44 462 232 44 vOpen
  !insertmacro vButton $vSide close 288 462 100 44 vNext
  !insertmacro vBackground done
  !insertmacro vButtonPics open close
  nsDialogs::Show
FunctionEnd

  Page custom vWelcome vWelcomeLeave
!macroend

; Install for this user unless a copy for all users is already there: no question, no administrator prompt.
!macro customInstallMode
  ${If} $hasPerMachineInstallation == "1"
  ${AndIf} $hasPerUserInstallation == "0"
    StrCpy $isForceMachineInstall "1"
  ${Else}
    StrCpy $isForceCurrentInstall "1"
  ${EndIf}
!macroend

!macro customPageAfterChangeDir
  !define MUI_PAGE_CUSTOMFUNCTION_PRE vBeforeInstall
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW vInstallShow
!macroend

!macro customFinishPage
  Page custom vDone vWelcomeLeave
!macroend

!endif

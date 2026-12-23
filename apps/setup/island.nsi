Unicode True
SetCompressor /SOLID lzma
SetCompressorDictSize 16
RequestExecutionLevel user
ManifestDPIAware true
CRCCheck force
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!define APP "摸摸岛桌宠"
!define RELEASE "1.1.0"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MomoIslandPet"
!define APPDIR "$LOCALAPPDATA\Programs\MomoIsland"
Name "${APP}"
Caption "${APP}安装"
OutFile "..\out\MomoIsland-Setup-1.1.0-x64.exe"
InstallDir "${APPDIR}"
BrandingText "摸摸岛  ·  1.1.0"
ShowInstDetails nevershow
ShowUninstDetails nevershow
VIProductVersion "1.1.0.0"
VIAddVersionKey /LANG=2052 "ProductName" "${APP}"
VIAddVersionKey /LANG=2052 "CompanyName" "摸摸岛"
VIAddVersionKey /LANG=2052 "FileDescription" "摸摸岛桌宠与互动壁纸安装程序"
VIAddVersionKey /LANG=2052 "LegalCopyright" "摸摸岛"
VIAddVersionKey /LANG=2052 "FileVersion" "${RELEASE}"
VIAddVersionKey /LANG=2052 "ProductVersion" "${RELEASE}"

!define MUI_ICON "..\build\paw.ico"
!define MUI_UNICON "..\build\paw.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "..\build\sidebar.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "..\build\sidebar.bmp"
!define MUI_WELCOMEPAGE_TITLE "把摸摸岛带到桌面"
!define MUI_WELCOMEPAGE_TEXT "三只猫、一只小金毛和一只垂耳兔，等你来摸摸。$\r$\n$\r$\n桌宠和互动壁纸同时开启，退出即可恢复原壁纸。只给当前 Windows 用户安装，会在桌面和开始菜单创建快捷方式。$\r$\n$\r$\n不会开机自启，也不会上传抚摸记录。"
!define MUI_WELCOMEPAGE_TITLE_3LINES
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_TITLE "桌宠准备好啦"
!define MUI_FINISHPAGE_TEXT "在壁纸上移动鼠标就能摸。右键点桌宠可开关壁纸。点宠物名字可以换一只。$\r$\n$\r$\n收起后，点任务栏托盘里的橙色爪印就能把它叫回来。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\MomoIsland.exe"
!define MUI_FINISHPAGE_RUN_TEXT "打开摸摸岛桌宠"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Var LocalOnly
Function .onInit
    SetShellVarContext current
    ${IfNot} ${RunningX64}
    ${OrIfNot} ${AtLeastWin10}
        MessageBox MB_ICONSTOP "此版本适用于 64 位的 Windows 10 或 Windows 11。" /SD IDOK
        SetErrorLevel 1
        Abort
    ${EndIf}
    SetRegView 64
    StrCpy $LocalOnly 0
    ${GetParameters} $0
    ClearErrors
    ${GetOptions} $0 "/LOCALONLY" $1
    ${IfNot} ${Errors}
        StrCpy $LocalOnly 1
    ${EndIf}
    ClearErrors
FunctionEnd
Function un.onInit
    SetShellVarContext current
    SetRegView 64
FunctionEnd

!macro CheckClosed
    retry:
        FindWindow $0 "MomoIsland.Desktop.Pet.v1"
        StrCmp $0 0 finished
        MessageBox MB_ICONINFORMATION|MB_RETRYCANCEL "桌宠正在陪你。请右键点宠物或托盘爪印，选择「退出摸摸岛」，再点重试。" /SD IDCANCEL IDRETRY retry
        SetErrorLevel 2
        Abort
    finished:
!macroend

Section "摸摸岛" Main
    ${If} $LocalOnly == 0
        !insertmacro CheckClosed
    ${EndIf}
    SetOutPath "$INSTDIR"
    File "..\build\MomoIsland.exe"
    File "/oname=使用说明.txt" "..\setup\guide.txt"
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    ${If} $LocalOnly == 0
        CreateShortcut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\MomoIsland.exe" "" "$INSTDIR\MomoIsland.exe" 0
        CreateShortcut "$DESKTOP\${APP}.lnk" "$INSTDIR\MomoIsland.exe" "" "$INSTDIR\MomoIsland.exe" 0
        WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APP}"
        WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${RELEASE}"
        WriteRegStr HKCU "${UNKEY}" "Publisher" "摸摸岛"
        WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
        WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\MomoIsland.exe,0"
        WriteRegStr HKCU "${UNKEY}" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
        WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '$\"$INSTDIR\Uninstall.exe$\" /S'
        WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
        WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
        ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
        IntFmt $0 "0x%08X" $0
        WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" $0
    ${EndIf}
SectionEnd

Section "Uninstall"
    ReadRegStr $1 HKCU "${UNKEY}" "InstallLocation"
    ${If} $1 == $INSTDIR
        FindWindow $0 "MomoIsland.Desktop.Pet.v1"
        ${If} $0 != 0
            SendMessage $0 0x0010 0 0 /TIMEOUT=3000
            Sleep 750
        ${EndIf}
        !insertmacro CheckClosed
        DeleteRegValue HKCU "Software\MomoIslandPet" "Wallpaper"
        Delete "$SMPROGRAMS\${APP}.lnk"
        Delete "$DESKTOP\${APP}.lnk"
        DeleteRegKey HKCU "${UNKEY}"
        DeleteRegValue HKCU "Software\MomoIslandPet" "Settings"
        DeleteRegKey /ifempty HKCU "Software\MomoIslandPet"
    ${EndIf}
    Delete "$INSTDIR\MomoIsland.exe"
    Delete "$INSTDIR\使用说明.txt"
    Delete "$INSTDIR\Uninstall.exe"
    RMDir "$INSTDIR"
SectionEnd

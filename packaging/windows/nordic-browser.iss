; Inno Setup script for the Nordic Browser Windows installer (Obscura engine).
; Built by .github/workflows/release.yml:
;   iscc /DAppVersion=0.1.0 /DSourceDir=dist\default /DOutputDir=. /DOutputName=nordic-browser-x86_64-windows-setup packaging\windows\nordic-browser.iss
; Installs per user by default (no administrator prompt), like a browser.

#ifndef AppVersion
  #define AppVersion "0.0.0"
#endif
#ifndef SourceDir
  #define SourceDir "..\..\dist\default"
#endif
#ifndef OutputDir
  #define OutputDir "..\..\dist"
#endif
#ifndef OutputName
  #define OutputName "nordic-browser-setup"
#endif

#define AppName "Nordic Browser"
#define AppExe "NordicBrowser.exe"

[Setup]
AppId={{0BDB85C6-AF8C-402D-B380-B2C7DF80D2DE}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Nordic Byte Ltd
AppPublisherURL=https://nordicbyte.co.uk
AppSupportURL=mailto:info@nordicbyte.co.uk
AppContact=info@nordicbyte.co.uk
DefaultDirName={autopf}\Nordic Browser
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename={#OutputName}
SetupIconFile=nordic-browser.ico
UninstallDisplayIcon={app}\nordic-browser.ico
UninstallDisplayName={#AppName}
WizardStyle=modern
WizardImageFile=wizard.bmp
WizardSmallImageFile=wizard-small.bmp,wizard-small-2x.bmp
Compression=lzma2/max
SolidCompression=yes
CloseApplications=yes
LicenseFile=..\..\LICENSE

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "spanish"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#SourceDir}\obscura.exe"; DestDir: "{app}"; DestName: "{#AppExe}"; Flags: ignoreversion
Source: "{#SourceDir}\obscura-worker.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\*.dll"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "nordic-browser.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\NOTICE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; "app" opens the control panel in its own window; the console starts
; minimized and closes once the window is open.
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"; Parameters: "app --no-console"; WorkingDir: "{app}"; IconFilename: "{app}\nordic-browser.ico"; Flags: runminimized
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Parameters: "app --no-console"; WorkingDir: "{app}"; IconFilename: "{app}\nordic-browser.ico"; Flags: runminimized; Tasks: desktopicon

[Run]
Filename: "{app}\{#AppExe}"; Parameters: "app --no-console"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent runminimized

; Inno Setup script for the Obscura by Nordic Byte Windows installer.
; Built by .github/workflows/release.yml:
;   iscc /DAppVersion=0.1.0 /DSourceDir=dist\default /DOutputDir=. /DOutputName=obscura-x86_64-windows-setup packaging\windows\obscura.iss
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
  #define OutputName "obscura-setup"
#endif

#define AppName "Obscura by Nordic Byte"

[Setup]
AppId={{3E0E2073-8FE0-4CF6-BB23-6D0CD0D5FB49}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher=Nordic Byte Ltd
AppPublisherURL=https://nordicbyte.co.uk
AppSupportURL=mailto:info@nordicbyte.co.uk
AppContact=info@nordicbyte.co.uk
DefaultDirName={autopf}\Obscura by Nordic Byte
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir={#OutputDir}
OutputBaseFilename={#OutputName}
SetupIconFile=obscura.ico
UninstallDisplayIcon={app}\obscura.ico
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
Source: "{#SourceDir}\obscura.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\obscura-worker.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "{#SourceDir}\*.dll"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "{#SourceDir}\Obscura-Panel.cmd"; DestDir: "{app}"; Flags: ignoreversion skipifsourcedoesntexist
Source: "obscura.ico"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\..\NOTICE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
; "app" opens the control panel in its own window; the console starts
; minimized and closes once the window is open.
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\obscura.exe"; Parameters: "app --no-console"; WorkingDir: "{app}"; IconFilename: "{app}\obscura.ico"; Flags: runminimized
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\obscura.exe"; Parameters: "app --no-console"; WorkingDir: "{app}"; IconFilename: "{app}\obscura.ico"; Flags: runminimized; Tasks: desktopicon

[Run]
Filename: "{app}\obscura.exe"; Parameters: "app --no-console"; WorkingDir: "{app}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent runminimized

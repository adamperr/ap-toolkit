# Asks Windows Terminal to read its settings again, so it picks up AP Toolkit's menu file and gives a project's new
# color to the tabs already open. Terminal watches only its own settings file, so this sets that file's "last changed"
# time to now. The file's contents aren't read or changed, and nothing is installed.

# The Store app, its Preview, and an install outside the Store.
$files = @(
  "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json",
  "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe\LocalState\settings.json",
  "$env:LOCALAPPDATA\Microsoft\Windows Terminal\settings.json"
)
foreach ($file in $files) {
  if (Test-Path -LiteralPath $file) {
    try { (Get-Item -LiteralPath $file).LastWriteTime = Get-Date } catch {}
  }
}

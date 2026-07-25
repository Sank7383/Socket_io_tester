' Double-click this file to start the Socket.IO Tester UI completely in the
' background, with no console window, and open it in your browser.
'
' There is no window to close afterwards - use stop-ui.bat to stop the server.

Set objShell = CreateObject("WScript.Shell")
scriptDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
objShell.CurrentDirectory = scriptDir

' 0 = hidden window, False = don't wait for it to exit
objShell.Run "cmd /c npm run ui", 0, False

WScript.Sleep 1500

' 1 = normal window (this is the browser, which should be visible)
objShell.Run "http://localhost:5173", 1, False

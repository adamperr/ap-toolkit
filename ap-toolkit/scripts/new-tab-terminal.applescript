-- Opens a window in Apple's Terminal for AP Toolkit's New window button. Installs and changes nothing.
-- Arguments: the command to type, the window's title, and the project's background as red, green, and blue (0 to
-- 65535), left out where the project has no color.
-- A window, not a tab: Terminal has no command for a new tab, and pressing Command-T for the person takes the Mac's
-- Accessibility permission, which covers every app.
on run argv
	set theLine to item 1 of argv
	set theName to item 2 of argv
	set theColor to {}
	if (count of argv) > 4 then set theColor to {(item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer}
	tell application id "com.apple.Terminal"
		set theTab to (do script theLine)
		-- The title and background are extras: the window stays if either fails. They're set on this one tab, never on
		-- its settings, which would change the person's saved profile.
		try
			set custom title of theTab to theName
			set title displays custom title of theTab to true
		end try
		-- Only a background that's already dark changes, so dark text never lands on a dark color.
		try
			set theLook to background color of theTab
			if (count of theColor) is 3 and (item 1 of theLook) + (item 2 of theLook) + (item 3 of theLook) < 98304 then
				repeat with i from 1 to 3
					set item i of theLook to item i of theColor
				end repeat
				set background color of theTab to theLook
			end if
		end try
	end tell
end run

-- Opens a tab in iTerm2's current window for AP Toolkit's New tab button. Installs and changes nothing.
-- Arguments: the command to type, the tab's name, and the project's background as red, green, and blue (0 to 65535),
-- left out where the project has no color.
-- A file of its own, apart from Terminal's: a script that names iTerm2 can't run on a Mac without it.
on run argv
	set theLine to item 1 of argv
	set theName to item 2 of argv
	set theColor to {}
	if (count of argv) > 4 then set theColor to {(item 3 of argv) as integer, (item 4 of argv) as integer, (item 5 of argv) as integer}
	tell application id "com.googlecode.iterm2"
		tell current window
			set theTab to (create tab with default profile)
		end tell
		set theSession to current session of theTab
		-- The name and background are extras: the tab still starts Claude if either fails.
		try
			set name of theSession to theName
		end try
		-- Only a background that's already dark changes, so dark text never lands on a dark color. iTerm2's colors have a
		-- fourth number, which stays as it is.
		try
			set theLook to background color of theSession
			if (count of theColor) is 3 and (item 1 of theLook) + (item 2 of theLook) + (item 3 of theLook) < 98304 then
				repeat with i from 1 to 3
					set item i of theLook to item i of theColor
				end repeat
				set background color of theSession to theLook
			end if
		end try
		tell theSession to write text theLine
	end tell
end run

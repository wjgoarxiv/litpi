-- The half beside the shells, with work only in Tern for Windows. Tern gives every shell the number of its pane, but WSL hands
-- on only the variables that WSLENV names, and a session that does not know its pane writes no file.
local tern = require("tern")
local place = require("./place")

if place.wsl then
	tern.on("spawn", function(spec)
		local names = spec.env.WSLENV or tern.getenv("WSLENV") or ""
		if not place.isWsl(spec.program) or string.find(":" .. names .. ":", ":TERN_PANE[:/]") then
			return nil
		end
		spec.env.WSLENV = "TERN_PANE/u" .. (if names == "" then "" else ":" .. names)
		return spec
	end)
end

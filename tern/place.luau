-- Where the sessions keep their files. LitPi in WSL puts this plugin into Tern for Windows with a config.json that names the
-- folder there (lib/tern-windows.mjs); everywhere else there is none, and it is the same folder as `HOME` in lib/state.mjs.
local tern = require("tern")

local config: any = nil
pcall(function()
	config = tern.json.decode(tern.fs.read("config.json", 4096))
end)
local given = if type(config) == "table" and type(config.folder) == "string" then config.folder else nil

local function home(): string
	local named = tern.getenv("LITPI_HOME")
	if named and named ~= "" then
		return named
	end
	return (tern.getenv(if tern.runtime.os == "windows" then "USERPROFILE" else "HOME") or "") .. "/.litpi"
end

local place = { folder = given or home() .. "/tern", wsl = given ~= nil and config.wsl == true }

function place.isWsl(program: string?): boolean
	return string.find(string.lower(program or ""), "wsl", 1, true) ~= nil
end

--- Whether the files can tell of this pane. A look at them from Windows starts a WSL that sleeps, so the pane must run in it.
function place.covers(info): boolean
	return not place.wsl or (not info.exited and (place.isWsl(info.program) or string.sub(info.cwd or "", 1, 1) == "/"))
end

function place.coversAny(panes): boolean
	for _, info in panes do
		if place.covers(info) then
			return true
		end
	end
	return not place.wsl
end

return place

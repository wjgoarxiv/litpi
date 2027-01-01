-- The list of the pi and oh-my-pi chats of this window. In each chat LitPi writes a small file about it (lib/pane.mjs);
-- once a second this half reads those of its own panes and works out the rows, and list.luau draws them.
local tern = require("tern")

local HOUR = 3600 * 1000
local LEFT_BEHIND = 24 * HOUR -- of a file that nobody has written since
local LONGEST_HELP = 2 * HOUR -- the end of a helper that seems to run longer was never heard
local FULL = 80 -- percent of the context
local SLACK = 2000 -- between the start of a command and what its program takes for its own start
local RETRY = 60 * 1000 -- after a drawing that failed
local STATES = { waiting = true, working = true, failed = true, idle = true }
local ORDER = { waiting = 1, failed = 2, finished = 3, working = 4, resting = 5 }
local WORDS = { waiting = "waits for you", failed = "stopped with an error", finished = "finished", working = "works", resting = "rests" }
local BY_TERN = { working = "working", waiting_input = "waiting", idle = "idle" }

local function text(value): string?
	return if type(value) == "string" and value ~= "" then value else nil
end

-- The same folder as `HOME` in lib/state.mjs.
local user = tern.getenv(if tern.runtime.os == "windows" then "USERPROFILE" else "HOME") or ""
local folder = (text(tern.getenv("LITPI_HOME")) or user .. "/.litpi") .. "/tern"
local kept: { [string]: any } = {} -- what Tern's store did not take
local shown: string? = nil -- the rows on the screen, as text
local failures = 0
local off = false -- the user closed the list, or it cannot be drawn
local noticed: { [number]: number } = {} -- since when a chat waits, where only Tern knows that it does
local cleaned = 0

local function now(): number
	return os.time() * 1000
end

local function count(value): number?
	return if type(value) == "number" then value else nil
end

local function fileOf(pane: number): string
	return string.format("%s/%d.json", folder, pane)
end

local function read(path: string): any
	local ok, told = pcall(function()
		return tern.json.decode(tern.fs.read(path, 16384))
	end)
	return if ok and type(told) == "table" then told else nil
end

local function remove(path: string)
	pcall(tern.fs.remove, path)
end

--- `tern.kv`, with a value to set or without one to get it. A value that its file does not take lasts until a reload.
local function store(key: string, value: any?): any
	if value ~= nil then
		kept[key] = if pcall(tern.kv.set, key, value) then nil else value
	elseif kept[key] == nil then
		local ok, told = pcall(tern.kv.get, key)
		return if ok then told else nil
	end
	return kept[key]
end

--- Finished and failed chats that the user has seen, by pane, each with the time it ended.
local function seenBefore(): { [string]: number }
	local seen = store("seen")
	return if type(seen) == "table" then seen else {}
end

local function forget(pane: number)
	local seen = seenBefore()
	if seen[tostring(pane)] then
		seen[tostring(pane)] = nil
		store("seen", seen)
	end
	noticed[pane] = nil
end

--- What stands in the folder although no session writes it any more.
local function clean()
	local ok, names = pcall(tern.fs.list, folder)
	for _, name in if ok then names else {} do
		if string.match(name, "^%d+%.json$") then
			local told = read(folder .. "/" .. name)
			if not told or now() - (count(told.at) or 0) > LEFT_BEHIND then
				remove(folder .. "/" .. name)
			end
		end
	end
	local seen, gone = seenBefore(), false
	for pane, at in seen do
		if now() - at > LEFT_BEHIND then
			seen[pane] = nil
			gone = true
		end
	end
	if gone then
		store("seen", seen)
	end
end

local function base(path: string?): string?
	return string.match(path or "", "([^/\\]+)[/\\]*$")
end

local function isPi(command: string?): boolean
	local program = base(string.match(command or "", "^%s*(%S+)"))
	return program == "pi" or program == "omp"
end

--- The facts of the session in a pane, or nil when the file is not about what runs there now.
local function told(info, agent): any
	local facts = read(fileOf(info.pane))
	if not facts or facts.version ~= 1 or not STATES[facts.state] or info.exited then
		return nil
	end
	-- The input of an agent is a prompt to Tern too, so there its state counts. Elsewhere pi's own input can look like the
	-- shell's prompt, and after a kill the shell's prompt like none: the chat is gone when a command ended and none runs.
	if if agent then agent.state == "exited" else info.running == nil and (info.at_prompt or info.last) then
		return nil
	end
	if now() - (count(facts.at) or 0) > LEFT_BEHIND then
		return nil
	end
	local running = info.running
	-- After `fg` the command is younger than its program, and after a sleep of the computer Tern's clock is behind.
	local again = running and (string.match(running.line or "", "^%s*fg") or string.match(running.line or "", "^%s*%%"))
	if running and running.ms and not again and not isPi(running.line) and now() - running.ms > (count(facts.began) or 0) + SLACK then
		return nil -- the program that wrote it is gone, and this is a later one
	end
	return facts
end

--- The title of the pane, unless it is only what was typed there.
local function nameOf(info, command: string?, other: string?): string
	local title = string.match(info.title or "", "^%s*(.-)%s*$")
	local named = title ~= "" and title ~= info.program
	for _, line in { command or "", if info.running then info.running.line or "" else "" } do
		named = named and title ~= line and title ~= string.match(line, "^%s*(%S+)")
	end
	return if named then title else other or base(info.cwd) or "chat"
end

local function ago(since: number): string
	local minutes = math.max(0, (now() - since) // 60000)
	if minutes < 1 then
		return "now"
	elseif minutes < 60 then
		return string.format("%dm", minutes)
	elseif minutes < 24 * 60 then
		return string.format("%dh", minutes // 60)
	end
	return string.format("%dd", minutes // (24 * 60))
end

local function lineOf(state: string, facts): string?
	if state == "waiting" then
		return text(facts.question) or "waits for your answer"
	elseif state == "failed" then
		return "stopped with an error"
	end
	local parts = {}
	if state == "finished" then
		table.insert(parts, "finished")
	elseif state == "working" then
		table.insert(parts, text(facts.stage) or text(facts.work) or "works")
	end
	local done, total, blocked = count(facts.done), count(facts.total), count(facts.blocked)
	if done and total and total > 0 then
		table.insert(parts, string.format("%d/%d done", done, total))
		if blocked and blocked > 0 then
			table.insert(parts, string.format("%d blocked", blocked))
		end
	end
	return if #parts > 0 then table.concat(parts, ", ") else nil
end

local function helpersOf(facts): { string }
	local names = {}
	for _, one in if type(facts.helpers) == "table" then facts.helpers else {} do
		if type(one) == "table" and text(one.name) and now() - (count(one.at) or now()) < LONGEST_HELP then
			table.insert(names, one.name)
		end
	end
	return names
end

--- The rows: those that need the user first, and of those the one that has waited longest.
local function rowsOf(cx): { any }
	local agents = {}
	for _, one in cx.agents:list() do
		agents[one.pane] = one
	end
	local seen, news = seenBefore(), false
	local focused = cx.session:focused()
	local front = focused and cx.session:tab_of(focused)
	local rows = {}
	for _, info in cx.session:panes() do
		local agent = agents[info.pane]
		local facts = told(info, agent)
		if not facts and agent and BY_TERN[agent.state] and (agent.omp_session_file or isPi(agent.command)) then
			facts = { state = BY_TERN[agent.state] } -- a chat without LitPi in it
		end
		if facts then
			local state, since = facts.state, count(facts.since)
			if state == "working" and agent and agent.state == "waiting_input" then
				state, since, facts.question = "waiting", nil, nil
			end
			if state == "waiting" and not since then
				noticed[info.pane] = noticed[info.pane] or now()
				since = noticed[info.pane]
			else
				noticed[info.pane] = nil
			end
			if state == "idle" or state == "failed" then
				local key = tostring(info.pane)
				if since and since > (seen[key] or 0) and front and cx.session:tab_of(info.pane) == front then
					seen[key] = since
					news = true
				end
				if not since or since <= (seen[key] or 0) then
					state = "resting"
				elseif state == "idle" then
					state = "finished"
				end
			end
			local name = nameOf(info, agent and agent.command, text(facts.folder))
			local line = lineOf(state, facts)
			local time = if since and (state == "waiting" or state == "failed" or state == "finished") then ago(since) else nil
			local about = name .. ", " .. WORDS[state] .. (if time then ", " .. time else "")
			if line and state ~= "failed" and state ~= "finished" then
				about ..= ": " .. line
			end
			local percent = count(facts.percent)
			table.insert(rows, {
				pane = info.pane,
				state = state,
				since = since or 0,
				name = name,
				line = line,
				time = time,
				about = about,
				helpers = helpersOf(facts),
				full = if percent and percent >= FULL then string.format("%d%%", percent) else nil,
				here = info.pane == focused,
			})
		end
	end
	if news then
		store("seen", seen)
	end
	table.sort(rows, function(a, b)
		if a.state ~= b.state then
			return ORDER[a.state] < ORDER[b.state]
		elseif a.state == "waiting" and a.since ~= b.since then
			return a.since < b.since
		end
		return a.pane < b.pane
	end)
	return rows
end

local show

local function press(ev, cx)
	if ev.ev == "fold" then
		store("folded", not store("folded"))
	elseif ev.ev == "go" then
		local pane = tonumber(ev.value)
		if pane and cx.session:pane(pane) then
			cx.layout:focus(pane)
		end
	end
	show(cx)
end

function show(cx)
	if off then
		return
	end
	local rows = rowsOf(cx)
	if #rows == 0 then
		if shown then
			shown = nil
			tern.ui.unmount("list")
		end
		return
	end
	local waiting = 0
	for _, row in rows do
		waiting += if row.state == "waiting" then 1 else 0
	end
	local model = { rows = rows, waiting = waiting, folded = store("folded") == true }
	local before = shown
	shown = tern.json.encode(model)
	if shown == before then
		return
	elseif before then
		tern.ui.update("list", model)
		return
	end
	tern.ui.mount("list", {
		ui = "list",
		slot = "sidebar.panel",
		model = model,
		event = press,
		closed = function(why)
			shown = nil
			off = true
			if why == "failed" then
				failures += 1
				if failures == 1 then
					tern.timer(RETRY, function(later)
						off = false
						show(later)
					end)
				end
			end
		end,
	})
end

local function tick(cx)
	tern.timer(1000, tick)
	if now() - cleaned >= 60000 then
		cleaned = now()
		clean()
	end
	show(cx)
end
tern.timer(200, tick)

tern.on("pane_closed", function(ev)
	remove(fileOf(ev.pane))
	forget(ev.pane)
end)

tern.command({
	id = "next",
	title = "Next chat that needs me",
	description = "Goes to the next pi or oh-my-pi chat that waits for you, stopped or finished",
	run = function(cx)
		local rows = rowsOf(cx)
		local at = 0
		for index, row in rows do
			at = if row.here then index else at
		end
		for step = 1, #rows do
			local row = rows[(at + step - 1) % #rows + 1]
			if not row.here and (row.state == "waiting" or row.state == "failed" or row.state == "finished") then
				cx.layout:focus(row.pane)
				return
			end
		end
		cx:toast("info", "No other chat needs you")
	end,
})

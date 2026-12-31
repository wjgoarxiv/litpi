-- Draws the rows that window.luau worked out. Tern runs this file apart: `tern` is a global here.
local MARK = { waiting = "?", failed = "!", finished = "✓", working = "", resting = "" }
local RETRY = 60 * 1000 -- after a drawing that failed
local QUIET = 10 * 60 * 1000 -- until that one is forgotten

local kit = tern.kit
local view, place, stages = nil, "", 0

--- A view that failed in the middle draws nothing any more. So each try has its own, in a place of its own.
local function stage(ui)
	stages += 1
	view, place = kit.view(), "try" .. stages
	ui.el(place, "", "div")
end

local function chat(parent, row)
	local box = kit.el(parent, "c" .. tostring(row.pane), "button", {
		class = "chat " .. row.state .. (if row.here then " here" else ""),
		title = row.about,
		["aria-label"] = row.about,
		on = { click = function(ui)
			ui.send("list", "go", tostring(row.pane))
		end },
	})
	kit.el(box, "mark", "span", { class = "mark", text = MARK[row.state] })
	kit.el(box, "name", "span", { class = "name", text = row.name })
	if row.full then
		kit.el(box, "full", "span", { class = "full", text = "ctx " .. row.full, title = row.full .. " of the context is used" })
	end
	if row.time then
		kit.el(box, "time", "span", { class = "time", text = row.time })
	end
	if row.line then
		kit.el(box, "line", "span", { class = "line", text = row.line })
	end
	if #row.helpers > 0 then
		local names = table.concat(row.helpers, ", ")
		local many = string.format("%d helper%s: ", #row.helpers, if #row.helpers == 1 then "" else "s")
		kit.el(box, "crew", "span", { class = "crew", text = many .. names, title = names })
	end
end

local function draw(ui, model)
	view.render(ui, place, nil, function(root)
		local head = kit.el(root, "head", "button", {
			class = "head",
			["aria-expanded"] = if model.folded then "false" else "true",
			on = { click = function(ui)
				ui.send("head", "fold", "")
			end },
		})
		kit.el(head, "fold", "span", { class = "fold", icon = "chev-r" })
		kit.el(head, "of", "span", { class = "of", text = "LitPi" })
		kit.el(head, "sum", "span", {
			class = if model.waiting > 0 then "sum waits" else "sum",
			text = if model.waiting > 0 then string.format("%d waiting", model.waiting) else tostring(#model.rows),
		})
		if not model.folded then
			local list = kit.el(root, "chats", "div", { class = "chats" })
			for _, row in model.rows do
				chat(list, row)
			end
		end
	end)
end

local latest = nil
local failures = 0
local waits = false

--- One drawing that fails may have met an odd moment. After a second one soon after it Tern shows the error and a button to reload.
local function try(ui, model)
	latest = model
	if waits then
		return
	end
	local ok, why = pcall(draw, ui, model)
	if ok then
		return
	end
	failures += 1
	if failures > 1 then
		error(why)
	end
	ui.after(QUIET, function()
		failures = 0
	end)
	waits = true
	ui.remove(place)
	stage(ui)
	ui.after(RETRY, function(later)
		waits = false
		try(later, latest)
	end)
end

return {
	mount = function(ui, model)
		stage(ui)
		try(ui, model)
	end,
	update = try,
	event = function(ui, ev)
		view.event(ui, ev)
	end,
}

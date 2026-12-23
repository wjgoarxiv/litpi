---
name: litpi-extras
description: Decks, Word and Excel files, figures, films and web pages, by skills that are added on request.
disable-model-invocation: true
---

# Extras

LitPi does not make these things itself. A separate skill does, and the user can have it with one yes.

| The user wants | Skill |
| --- | --- |
| a PowerPoint deck | `lit-pptx` |
| a Word document | `lit-docx` |
| an Excel workbook | `lit-xlsx` |
| a diagram of a system, a flow, a sequence | `lit-diagram-drawer` |
| a drawing of equipment, a P&ID, an apparatus | `lit-schematic` |
| a plot of measured data | `lit-scientific-visualization` |
| a short film, a moving cover | `lit-typographic-motion` |
| a README with a cover | `readme-studio` |
| a web page or a screen | `frontend-ui-ux` |
| a check of a page that is built | `visual-qa` |

1. **Is it there?** Look for the skill in your list, or for `~/.agents/skills/<skill>/SKILL.md`. If it is there, read it and
   follow it for the whole request.
2. **If not, look at the plan:** `node <folder of this file>/scripts/extras.mjs <skill>`. It installs nothing.
3. **Ask one question,** in the user's language, with No as the default: what the skill makes, that it comes from the public
   repository in the plan, and the folder it goes to. For several skills ask once, with all names.
4. **After a clear yes** run the same command with `--yes` yourself. Then read the installed `SKILL.md` and go on with what
   the user wanted in the first place. The user types no command.
5. **After a no, or no clear answer,** install nothing and do not ask again in this session. Say what you can do without it,
   such as an outline in Markdown, and call it that. Do not present a stand-in as the finished deck, document or figure.

If the install fails, show the real message and say that nothing was installed. These skills were written for more than one
program: when a step names a tool you do not have, use your nearest one and tell the user if a check could not run.

---
name: litpi-extras
description: Decks, Word and Excel files, figures, films and web pages, by skills that are added on request.
disable-model-invocation: true
---

# Extras

LitPi does not make these things itself. A separate collection of skills does, and the user can have one with a single
yes. The skills come from `https://github.com/wjgoarxiv/wjgoarxiv-skills`, one folder at a time.

| The user wants | Skill | If they say no, offer |
| --- | --- | --- |
| a PowerPoint deck | `lit-pptx` | an outline in Markdown, slide by slide |
| a Word document | `lit-docx` | the text in Markdown |
| an Excel workbook | `lit-xlsx` | a CSV, with the formulas written out in words |
| a diagram of a system or flow | `lit-diagram-drawer` | the diagram as text (Mermaid), called source |
| equipment, a P&ID, an apparatus | `lit-schematic` | a list of the parts and how they connect |
| a plot of measured data | `lit-scientific-visualization` | the data table and a plotting script |
| a short film, a moving cover | `lit-typographic-motion` | a treatment: idea, beats, copy |
| a README with a cover | `readme-studio` | the README text, without a cover |
| a web page or a screen | `frontend-ui-ux` | a plain page by hand, called plain |
| a check of a page that is built | `visual-qa` | `../litpi-browser/SKILL.md` |

**Which one, when two fit.**
- A chart inside a deck: the figure first (`lit-scientific-visualization`), then the deck (`lit-pptx`). Ask once for
  both.
- Boxes and arrows of software or a process: `lit-diagram-drawer`. Real equipment, piping or lab apparatus:
  `lit-schematic`.
- Building or restyling a page: `frontend-ui-ux`. Looking at a page that exists: `visual-qa`. Clicking through it to see
  whether it works needs no extra: `../litpi-browser/SKILL.md`.
- A Markdown file, a CSV, or plain text the user asked for needs no extra. Make it.

## Steps

1. **Is it there?** Look for the skill in your list, or read `~/.agents/skills/<skill>/SKILL.md`. If it is there, read
   it and follow it for the whole request. A folder of the user's own with that name stays as it is, and you use it.
2. **If not, look at the plan:** `node <folder of this file>/scripts/extras.mjs <skill>`. It installs nothing. It prints
   what the skill makes, the repository, and the folder it would go to. If it says that the folder exists, nothing is
   missing: read the `SKILL.md` there. With no name it lists the ten skills. If the script cannot load `lib/extras.mjs`,
   this copy of the skill was moved out of the LitPi package. Say so and do not write another installer.
3. **Ask one question,** in the user's language, with No as the default. Say what the skill makes, that it comes from
   that repository, and the folder from the plan's `to` line. For several skills ask once, with all names.

   > Making a PowerPoint deck needs the `lit-pptx` skill, which LitPi does not include. It would be copied from
   > github.com/wjgoarxiv/wjgoarxiv-skills into `<the folder from the plan>`. Install it now? (y/N)

   > 발표자료(.pptx)를 만들려면 LitPi에 들어 있지 않은 `lit-pptx` 스킬이 필요합니다. github.com/wjgoarxiv/wjgoarxiv-skills 에서
   > 받아 `<계획에 나온 폴더>`에 넣습니다. 지금 설치할까요? (y/N)

4. **After a clear yes** run the same command with `--yes` yourself. It needs `git` and a network: it clones the
   repository shallowly into a temporary folder, copies that one skill folder, and deletes the clone. It prints
   `Installed: <path>/SKILL.md`. Read that file and go on with what the user wanted in the first place. The session's
   skill list may not show the new skill yet, and reading the file is enough. The user types no command, and your
   program's own permission prompt still applies.
5. **After a no, or no clear answer,** install nothing and do not ask again in this session. Say what you can do without
   it (the last column) and call it that. Do not present a stand-in as the finished deck, document or figure.

If the install fails, show the real message (`Not installed: ...`) and say that nothing was installed. The usual causes
are no `git`, no network, or a repository that lacks the folder. Then offer the stand-in.

These skills were written for more than one program. When a step names a tool you do not have, use your nearest one, and
tell the user when a check could not run.

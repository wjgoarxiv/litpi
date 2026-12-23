# A packet for `lit plan`

Read this when there is a brief or an idea and no plan yet. The result is a short packet that
`../../litpi-plan/SKILL.md` can start from, with the weak points already found. It holds no code and no plan.
Change nothing in the project.

## 1. Say the brief in four fields

- **Goal**: what is true afterwards, from the user's side.
- **Scope**: the files, areas or workflows that are in.
- **Not in scope**: what the user excluded, and what would be unsafe to guess.
- **Evidence the doer must collect**: tests, a real run, a screenshot, the commands to clean up.

Ask one question before you look around, and only when the brief cannot be read safely. A fact the project holds is
read; the user is asked about the rest.

## 2. Ground it

Read `HANDOFF.md`, the README, the manifest and the nearest example of what the user wants. Run `git status --short`
and list the files that are changed already: they are protected. Find the narrowest command that would prove a
finished change, and run it once to see that it works today. Write the facts as short bullets with paths.

## 3. Look for the risk from several sides

For a task of normal size or larger, ask four questions apart from each other, each with its own helper if you have a
`task` tool, else one after another, and say so:

- **Intent**: which different things could the brief mean, and where would the results differ?
- **Surface**: what does a user or another part of the project touch that the change must keep?
- **Risk**: what could lose data, break compatibility, expose a secret, or be hard to undo?
- **Proof**: what is the cheapest failing check, and what real run would show it works?

Ask for findings, and leave the favourite design to the plan. A helper that returns "looks fine" or only repeats the
question gave you nothing: ask once more, or check it yourself.

## 4. Cross-examine and defend

For each constraint ask where it comes from: the user, the project, a limit of a tool, or only a guess. Keep the
first three. Mark the last `UNPROVEN` and leave it out of the packet. Keep a warning that names a concrete failure
even when only one side raised it.

Then defend what is left: why each constraint must be in the packet, why each open question needs the user or can
take a default, why the proof is enough. Drop what you cannot defend. The packet should make the problem smaller.

## 5. Write the packet

```
Goal:
Scope:
Not in scope:
Files changed already (do not touch):
Constraints that survived, each with its source:
What must finish before what, and what shares a file or a host:
What only the user can do or give:
Questions, each with the answer to assume:
Proof to collect, and the real run:
Cleanup to expect:
Risks to look at again while planning:
```

End with one verdict. `READY FOR lit plan` and the packet. Or `BLOCKED BEFORE lit plan`, the one question that blocks
it, and why no safe default exists. Tell the user to type `lit plan` with the packet as its input. Start no work from
here.

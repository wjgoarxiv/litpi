import { RUN } from './hosts.mjs';

/** What `install --agent` prints. The READMEs name the same commands; a test compares them. */
export const GUIDE = `How to install LitPi for your user

LitPi is an add-on for pi and oh-my-pi. You need Node.js 22.19 or newer, git, bash, and one of the two programs.

1. Look. This changes nothing:
   ${RUN} install --dry-run
   If neither pi nor omp is found, show your user the two pages it names and stop.

2. Show your user the commands it printed, and ask in one message:
   - Add LitPi to every program that was found? For one only, put --pi or --omp behind each install command.
   - Should the agent write a handoff note by itself when much of the context is used? The usual answer is off.
     For yes, add --auto-handoff 40 to the install command.
   - Add the 17 skills for decks, documents, figures, films, web pages and 3D scenes too? They come from
     github.com/wjgoarxiv/wjgoarxiv-skills, take about 40 MB in ~/.agents/skills, and other agent programs that read
     that folder see them. The usual answer is no.

3. Wait for the answer. No answer is a no.

4. After a yes to LitPi:
   ${RUN} install --yes
   Only after a separate yes to the skills:
   ${RUN} extensions install --all --yes

5. Check:
   ${RUN} doctor
   A line that starts with "fail" is a problem. Show your user that line and stop.

6. Tell your user to quit pi or oh-my-pi if it is open, to start it again and to type: lit doctor

Later: "${RUN} update" brings the newest version, and "${RUN} uninstall" takes LitPi out.`;

// Every `lit` word and the skill it opens. The skills stay out of the model's own skill list (their front matter says
// disable-model-invocation), so an ordinary session pays nothing for them: a word or a suggestion names the file.
import { fileURLToPath } from 'node:url';
import { asksNow } from './now.mjs';

/** core: the names of the family's core skills that this one covers. words: what may follow `lit`. */
export const ROUTES = [
  { skill: 'litpi-now', core: ['lit-adhd'], words: ['now', 'adhd', '지금', '현황', '어디까지', 'rewind'], what: 'where this session stands and what you have to do; lit adhd is the same, and "lit now detail" shows every open plan' },
  { skill: 'litpi-start-work', core: ['start-work'], words: ['start work', 'start-work'], what: 'run a plan row by row' },
  { skill: 'litpi-plan', core: ['lit-plan'], words: ['plan', '계획'], what: 'write a plan, change nothing else' },
  { skill: 'litpi-handoff', core: ['lit-handoff', 'handoff'], words: ['handoff'], what: 'leave a note for the next session' },
  { skill: 'litpi-review', core: ['review-work'], words: ['review', 'plan review', '리뷰', '계획 리뷰'], what: 'review a change or a plan' },
  { skill: 'litpi-goal', core: ['litgoal'], words: ['goal', '목표'], what: 'set a finish line with checks' },
  { skill: 'litpi-humanizer', core: ['lit-humanizer'], words: ['humanize', 'humanizer', '자연스럽게'], what: 'make a text sound natural' },
  { skill: 'litpi-lsp', core: ['lsp', 'lsp-setup'], words: ['lsp'], what: 'type and lint errors while editing' },
  { skill: 'litpi-rules', core: ['rules'], words: ['rules'], what: 'which project rules apply' },
  { skill: 'litpi-code', core: ['lit-code'], words: ['code', 'tdd'], what: 'new code, test first' },
  { skill: 'litpi-hijack', core: ['lit-hijack'], words: ['hijack', '하이재킹'], what: 'turn published know-how into your own skill' },
  { skill: 'litpi-interview', core: ['deep-interview'], words: ['interview', 'deep interview', '인터뷰'], what: 'clear up a vague request with questions' },
  { skill: 'litpi-brainstorm', core: ['lit-brainstorm'], words: ['brainstorm', 'ideas', '브레인스토밍', '아이디어'], what: 'many ideas, then a scored few' },
  { skill: 'litpi-crucible', core: ['lit-crucible'], words: ['crucible', 'red team', '압박 테스트'], what: 'find how a plan will fail' },
  { skill: 'litpi-research', core: ['litresearch'], words: ['research', '조사'], what: 'an answer from several sources' },
  { skill: 'litpi-commit', core: ['lit-commit'], words: ['commit', '커밋'], what: 'clean commits' },
  { skill: 'litpi-init', core: ['lit-init'], words: ['init'], what: 'write a short AGENTS.md for this project' },
  { skill: 'litpi-comments', core: ['comment-checker'], words: ['comments', '주석'], what: 'remove comments that say nothing' },
  { skill: 'litpi-debug', core: ['debugging'], words: ['debug', '디버깅', '디버그'], what: 'find the cause of a failure and fix it' },
  { skill: 'litpi-refactor', core: ['refactor'], words: ['refactor', '리팩터링', '리팩토링'], what: 'new shape, same behaviour' },
  { skill: 'litpi-burnoff', core: ['lit-burnoff', 'lit-burnoff-file'], words: ['burnoff', 'burnoff-file'], what: 'cut bloated code in files or one file' },
  { skill: 'litpi-structural-search', core: ['structural-search'], words: ['structural search', 'ast-grep'], what: 'find and change code by its shape' },
  { skill: 'litpi-team', core: ['lit-team'], words: ['team', '팀'], what: 'split a goal into separate parts' },
  { skill: 'litpi-comprehend', core: ['lit-comprehend'], words: ['comprehend', 'explain', '설명'], what: 'understand what was built, with a quiz' },
  { skill: 'litpi-browser', core: ['browser-drive'], words: ['browser', '브라우저'], what: 'use a real web page' },
  { skill: 'litpi-autoresearch', core: ['autoresearch'], words: ['autoresearch'], what: 'improve one number, one change at a time' },
  { skill: 'litpi-autoconference', core: ['autoconference'], words: ['autoconference', 'conference'], what: 'several views on one question' },
  { skill: 'litpi-wiki', core: ['wikify', 'llm-wikify'], words: ['wikify', 'wiki', '위키'], what: 'keep and look up project knowledge' },
  { skill: 'litpi-fetch', core: ['lit-fetch'], words: ['fetch'], what: 'read a page or paper that is hard to get' },
  { skill: 'litpi-extras', core: [], words: ['extras', 'pptx', 'docx', 'xlsx', 'diagram', 'schematic', 'plot', 'motion', 'readme', 'ui', 'visual-qa', '3d'], what: 'decks, documents, figures, films, 3D: add a skill for them' },
  { skill: 'litpi-loop', core: ['lit-loop', 'litwork'], words: ['loop', 'work'], what: 'build or fix something, with proof' },
];

export const pathOf = (skill) => fileURLToPath(new URL(`../skills/${skill}/SKILL.md`, import.meta.url));
const plain = (word) => word.toLowerCase().replace(/\s+/gu, ' ');
const [NOW] = ROUTES; // now.mjs decides which prompts are this question; with anything else behind it, it is a task
const BY_LENGTH = ROUTES.slice(1).flatMap((route) => route.words.map((word) => [word, route])).sort((a, b) => b[0].length - a[0].length);
const LOOP = ROUTES.at(-1);
const ENDING = '(?:해(?:줘|줘요|주세요|줄래|봐|봐줘)?|하자)'; // "lit 리뷰해줘" is "lit 리뷰"
const opens = (text, word) => text === word || text.startsWith(`${word} `)
  || (/[가-힣]$/u.test(word) && text.startsWith(word) && new RegExp(`^${ENDING}(?: |$)`, 'u').test(text.slice(word.length)));

/** The route of a prompt that starts with `lit`, or null. `lit <a task>` without a known word is the build loop. */
export function findRoute(prompt) {
  if (asksNow(prompt) === 'word') return { ...NOW, word: 'now' };
  const [, joined, rest] = /^\s*lit(research|work|goal)?(?:\s+(\S[\s\S]*))?\s*$/iu.exec(prompt) ?? [];
  const text = plain([joined, rest].filter(Boolean).join(' '));
  if (!text) return null;
  const [word, route] = BY_LENGTH.find(([one]) => opens(text, one)) ?? [null, LOOP];
  return { ...route, word };
}
export const openSkill = ({ skill, word }) => `LitPi: the user asked for this with "lit${word ? ` ${word}` : ''}". Read ${pathOf(skill)} and follow it. Answer in the language the user wrote in, also when the rest of the request is a path or code.`;

/** `lit help` */
export const listRoutes = () => ['LitPi words:', ...ROUTES.map(({ words, what }) => `  lit ${words[0]}: ${what}`),
  '  lit approve, approve x, deny, skip-row, pause, resume, cancel: answer a running plan',
  '  lit undo: put the files back as they were before the last plan; it shows the list first',
  '  lit handoff auto on 40: write that note by itself at 40% of the context; auto off stops it',
  '  lit style eli5: say things simply and shortly; also lit style asd-ste100 (plain technical language) and lit style off',
  '  lit spinner off: no fire words while the agent works; on brings them back',
  '  lit doctor: check that LitPi has what it needs', '  lit <a task>: the same as lit loop'].join('\n');

// "Where do things stand?" and "What do I have to do?": asked with `lit now` or a word that means the same, or as a plain
// question without `lit`.
// A plain one counts only when the whole prompt is built from the pieces below. One word more ("put the current status
// in the README") makes it a task, and quotes, code marks and tags are no piece either.
const LONGEST = 160;

const TIME = '(?:지금|현재|이제)(?:은|는)?';
const LEAD = `(?:(?:${TIME}|(?:그 ?)?다음(?:은|에|엔|에는)?|내가|나는|난|제가|저는|전|그럼|그러면) ?)*`;
const EXISTS = '(?: ?(?:뭐야|뭐지|뭐니|뭐예요|뭔가요|무엇인가요|(?:있|없)(?:어|지|나요?)))?';
const MUST = '(?:하면 ?(?:돼|되|될|됩|됨)|해야 ?(?:돼|되|될|됩|됨|해|하|할|함|합))';
const HOW = '(?:요|니까|니|나요?|냐|닝|지|죠|까요?|는 ?지|는 ?(?:거야|거니|건가요?)|는가|려나)?';

/** Questions by their words alone. */
const CLEAR = [
  `(?:${TIME} ?|현 ?)?(?:전체(?:적인)? ?)?(?:진행 ?중인 ?)?(?:(?:진행|작업|진척) ?)?(?:상황|현황|상태)(?:은|는|이|을|를)?(?: ?(?:어때|어떤가요?|어떻게 ?(?:돼|되나요?|됐어)|뭐야))?`,
  `(?:${TIME} ?)?(?:전체 ?)?(?:진행 ?(?:률|율|도)|진척도)(?:은|는|이|을|를)?`,
  `(?:${TIME} ?)?(?:어떤|무슨) ?(?:상황|상태)(?:이야|이지|이에요|인가요?|이니)?`,
  `${LEAD}(?:뭐를?|머|뭘|무엇을|무얼) ?${MUST}${HOW}(?: ?${LEAD})?`,
  "(?:(?:how|what)(?:'s| is) |(?:show|give|tell|check) (?:me )?)?(?:(?:the|our) )?(?:(?:current|overall|latest) )?(?:progress status|status|progress)(?: (?:update|now|so far))?",
  "how(?:'s| is) it (?:going|now|looking)(?: now)?",
  'where (?:are we|do we stand)(?: now)?',
  'eta',
  'what (?:should|can|must) i do(?: (?:now|next))?',
  'what do i (?:need|have) to do(?: (?:now|next))?',
  "what(?:'s| is) (?:next|left|remaining)(?: (?:now|to do))?",
];
/** The same words can be a statement or an order ("기다려", "지금은"), so these need a question mark or a "tell me". */
const UNCLEAR = [
  '지금은|현재는',
  `(?:${TIME} ?)?어디까지 ?(?:진행 ?)?(?:됐|되었|왔)(?:어요?|나요?|니|지|습니까)`,
  '아직(?:도)? ?(?:작업|진행|실행) ?중(?:이야|인가요?|이에요|이니)?',
  '(?:앞으로 ?)?얼마나 ?(?:더 ?)?(?:남았|걸려|걸릴까|걸리)(?:어요?|나요?|니|지|요|죠)?',
  '언제 ?(?:쯤 ?)?(?:다 ?)?끝(?:나|날까)(?:요|나요|니)?',
  `${LEAD}(?:해야 ?(?:할|하는|될|되는)|할) ?(?:것|거|게|일)(?:은|이|는)?${EXISTS}`,
  `${LEAD}(?:그냥 ?)?(?:기다리면 ?(?:돼|되|될|됩)${HOW}|기다려(?:야 ?(?:해|돼|하나|되나)요?)?|기다릴까요?)`,
  `${LEAD}남은 ?(?:작업|할 ?일|일|것|거|건|게|단계)(?:은|이|는)?${EXISTS}`,
  'how (?:much|long) (?:more|longer|(?:more )?time (?:is )?left|is left)',
  'when (?:will|does) (?:it|this) (?:be (?:done|finished)|finish|end)',
  '(?:should|do) i (?:just )?(?:(?:need|have) to )?wait',
];
const TELL = '(?:좀 ?)?(?:알려|보여|말해|설명해|요약해|정리해) ?(?:줘요?|주세요|줄래요?|봐)|(?:inform|tell|show) me';
const DETAIL = '(?:(?:좀 ?)?더 ?)?자세(?:히|하게)|(?:(?:in|with) )?(?:more )?details?';
/** What may stand around a question: the language, the form, a polite word. */
const FORM = [
  TELL,
  '(?:(?:아주|더|좀) ?)?(?:(?:(?:알기|이해하기|보기) ?)?쉽게|간단(?:히|하게)|간략(?:히|하게)|짧게|한눈에)',
  DETAIL,
  '(?:한국말|한국어|한글|영어|우리말)(?:로)?',
  '(?:in )?(?:ko-kr|en-us|korean|english)(?: ?(?:로|으로))?',
  'eli5(?: ?(?:로|으로))?',
  '(?:in )?(?:an? )?ascii(?: ?(?:형태|형식|그림|도표|format|art|chart))?(?: ?(?:로|으로))?',
  '(?:표|그림|도표)로',
  '(?:with )?(?:progress|gauge) ?bar(?: ?(?:로|으로|expression))?',
  'please|plz|briefly|simply|좀|그럼|혹시|다시',
];

const whole = (...parts) => new RegExp(`^(?:${parts.flat().join('|')})$`, 'u');
const [clear, either, form, tell, detail] = [whole(CLEAR), whole(CLEAR, UNCLEAR), whole(FORM), new RegExp(TELL, 'u'), new RegExp(DETAIL, 'u')];
/** The words after `lit`. `어디까지` may come with its verb. */
const WORD = /^\s*lit\s+(?:(?:now|지금|현황)(?:은|는)?|adhd|rewind|어디까지(?: ?(?:진행 ?)?(?:했|됐|되었|왔)(?:었?어요?|었?나요?|었?니|었?지|었?더라|습니까|는지))?)(?![a-z0-9_-])([\s\S]*)$/iu;
const cutsWord = (text, at) => /[a-z0-9]/u.test(text[at - 1] ?? '') && /[a-z0-9]/u.test(text[at] ?? '');

/**
 * Reads one sentence as a row of pieces: null when something is left over, else whether a question is among them.
 * Every way to cut it is tried, so the order of the endings above does not matter.
 */
function read(text, question) {
  const reached = [false]; // by place: missing when no row of pieces ends there
  for (let from = 0; from < text.length; from += 1) {
    if (reached[from] === undefined) continue;
    if (text[from] === ' ') reached[from + 1] ||= reached[from];
    else {
      for (let to = from + 1; to <= text.length; to += 1) {
        if (cutsWord(text, to)) continue;
        const piece = text.slice(from, to);
        if (question.test(piece)) reached[to] = true;
        else if (form.test(piece)) reached[to] ||= reached[from];
      }
    }
  }
  return reached[text.length] ?? null;
}

const sentences = (text) => [...text.toLowerCase().normalize('NFC').replaceAll('’', "'").replace(/[ \t,]+/gu, ' ').matchAll(/([^?？!.…~\r\n]+)([?？!.…~\r\n ]*)/gu)]
  .map(([, words, end]) => [words.trim(), /[?？]/u.test(end)]).filter(([words]) => words);

/** 'word' for `lit now` and the words like it, 'plain' for the question without `lit`, null for any other prompt. */
export function asksNow(prompt) {
  if (prompt.length > LONGEST) return null;
  const [, rest] = WORD.exec(prompt) ?? [];
  if (rest !== undefined) return sentences(rest).every(([words]) => read(words, either) !== null) ? 'word' : null;
  const found = sentences(prompt).map(([words, asked]) => read(words, asked || tell.test(words) ? either : clear));
  return found.includes(true) && !found.includes(null) ? 'plain' : null;
}
/** Whether a prompt that asksNow knows wants every open plan too. */
export const wantsDetail = (prompt) => detail.test(prompt.toLowerCase().normalize('NFC'));

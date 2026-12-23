// Names one skill that may fit a prompt without `lit`, or nothing. The model decides; this only points at the file.
const any = (...parts) => new RegExp(parts.map((part) => part.source ?? part).join('|'), 'iu');

// Text in quotes is what the user talks about, so it is taken out first.
const QUOTED = /(?<![\p{L}\p{N}])(['"`‘“])[^'"`’”\n]+['"`’”](?![a-z])/giu;

// Small edits that only mention a skill's word: a review column, a commit button, a typo in plan.md.
const IDENTIFIER = /\b[a-z]+[A-Z][a-z]\w*|\b[a-zA-Z]+(?:_[a-zA-Z]+)+\b(?!\.)|\b\w+\.\w+\(/u;
const TINY = any(
  /^(?:please |can you |could you |just )?(?:add|rename|bump|move|delete|change|set|fix the (?:typo|indent)|fix indentation)\b(?!.{0,30} up\b)|^(?:return|parse|make the \w+ \w+ (?:run|use|return|show))\b/,
  /한 줄(?!씩)|one-liner|\bconstant\b|\boptional\b|indentation|상수|컬럼|파라미터|기본 ?값|(?:케이스|조건) 추가/,
);
const SMALL = any(
  TINY,
  /^(?:please |can you |could you |just )?(?:add|rename|bump|move|delete|change|upgrade|update|increase|decrease|lower|raise|init|import|swap|set|sort|fix the (?:typo|indent)|strip|use|type)\b(?! up\b)/,
  /\b(?:typo|indentation|gitignore|mime|enum|columns?|field|prop|endpoint|button|label|flag|variable|env var|import path|constructor|helper|stub|component's|heading|icon|default|config|called|constant)\b/,
  /(?<!메시지 )오타|들여쓰기|컬럼|필드|변수|상수|확장자|라벨|버튼|문구|타입 정의|기본 ?값|파라미터|인자|옵션|메서드|엔드포인트|파일 ?이름|파일명|테이블에|컴포넌트의|자료구조|파일이면|아이콘|게시판|제한해|에서 .*로 ?(?:바꿔|변경)|조건 추가|케이스 추가/,
  /(?:함수|훅|클래스) ?(?:에|하나|만들|추가|호출)|인덱스|호출|이름[을 ]?.*(?:변경|바꿔|바꾸)|\d+(?:으로|로)(?: |$)|[을를] .*로 ?(?:바꿔|변경|바꾸|옮겨)|(?:한 줄|하나) (?:추가|넣)/,
);

// A deck, a document or a workbook that the program itself handles is not one to make.
const NOT_CODE = /^(?!.*(?:애니메이션|전환|transition|pars(?:er|ing)|파싱|업로드|upload|내보내기|export(?! (?:this|these|my|the|it)))).*/.source;

// [skill, whether only a tiny edit rules it out (null: nothing does), words]. When two fit, the first one wins.
const RULES = [
  ['pptx', null, /[\w가-힣]\.pptx\b|(?:피피티|덱|ppt|슬라이드|파워\s?포인트)(?:으로|로) ?(?:바꿔|변환|만들|뽑)/iu],
  ['docx', null, /[\w가-힣]\.docx\b|(?:워드|docx)(?:으로|로) ?(?:바꿔|변환|만들|뽑)/iu],
  ['xlsx', null, /[\w가-힣]\.xlsx\b|(?:엑셀|워크북|xlsx)(?:으로|로) ?(?:바꿔|변환|만들|뽑)/iu],
  ['diagram', false, /(?:다이어그램|흐름도|순서도|구조도|구성도).*그려|\b(?:diagram|flow ?chart) (?:of|for|showing)\b/iu],
  ['plan', false, /단계별로|계획(?:을|부터)? ?(?:좀|세|짜)|before (?:touching|coding|writing|changing|you (?:touch|code|write|change|start))|(?:no|any) (?:code|edits) yet|don't (?:code|build|implement) (?:it |anything )?yet/iu],
  ['pptx', false, any(`${NOT_CODE}(?:${/\.pptx|\bpptx?\b|파워\s?포인트|\bpower ?point\b|피피티|발표\s?(?:자료|용|파일|할)|슬라이드|장표|\b(?:deck|slides|slideshow|keynote|presentation)\b/.source})`, /(?<![가-힣])덱(?:으로|을|좀| )|발표해야|발표.*자료/)],
  ['docx', false, any(`${NOT_CODE}(?:${/\bdocx\b|(?<![가-힣])워드|\bword (?:doc|document|file|format|report|version|template)|(?:in|as|to|into) (?:a )?(?:ms )?word\b|\bword(?:로| ?보고서| ?문서| ?파일)/.source})`, /\b(?:ms|microsoft|opens?|only) word\b|워드/)],
  ['xlsx', false, any(`${NOT_CODE}(?:${/엑셀|스프레드\s?시트|\bxlsx\b|\bexcel\b|spreadsheet|\bworkbook\b|수식.*(?:시트|표)|(?:시트|표).*수식|재무 ?모델|예산표|pivot table/.source})`, /워크북|구글 ?시트|(?:in|into) (?:a |one )?sheet\b/)],
  ['burnoff', true, any(
    /슬롭|\bslop(?:py)?\b(?!.*(?:sound|read|section|essay|writ|text))|\bdeslop|\bbloat|군살|거품|잡코드|떡칠|덕지덕지|과잉|오버 ?엔지니어링|코드.*장황|장황한? ?코드/,
    /(?:쓸데\s?없|필요\s?없|불필요|과한|의미\s?없|뻔한|군더더기).*(?:코드|래퍼|주석|체크|추상화|함수|클래스|로깅|예외|방어|try|except|걷어|덜어|빼|쳐)/,
    /(?:ai|llm|gpt|모델|에이전트)[가이]? ?(?:짠|생성한|만든|써 ?놓은).*(?:제거|정리|걷어|빼|줄여|덜어|쳐내)/,
    /\bfluff\b|\bcruft\b|\bfiller\b|\bjunk\b|\bboilerplate\b|over-?engineer|over-?complicated|\bpointless\b|\bpadded\b|\bneedless|\b(?:useless|unnecessary|redundant) (?:comment|wrapper|check|abstraction|helper|code|layer|try|logging)/,
    /way too (?:much code|verbose|many (?:layers|wrappers|comments))|(?:make|keep) it lean|slim (?:it|this|the)|trim (?:it|this|the|down)|\bverbose\b.*\bcode|\bcode\b.*\bverbose/,
    /찌꺼기|다이어트|(?:필요도|쓸모도?|쓸데도) ?없.*(?:헬퍼|래퍼|코드|함수|주석)|과하게|장황해/,
    /부풀|덜어 ?내|방어 ?코드|확 줄여/,
  )],
  ['humanizer', true, any(
    /자연스럽게|자연스러운|매끄럽|윤문|말투|어투|문체|번역 ?투|번역기|사람이 (?:쓴|말하|직접)|사람 ?(?:냄새|같)|어색|(?:문장|글|문단|초안|메일|소개|블로그|공지).*(?:딱딱|다듬|고쳐|손봐|풀어 ?써|부드럽)/,
    /(?:ai|gpt|챗봇|기계|로봇).{0,8}(?:같|티|냄새|스러|느낌|말투|쓴)|\brobot(?:ic)?\b|de-?ai\b|humani[sz]e (?:this|the|my|it)/,
    /(?:sounds?|reads?|feels?|sounding|reading) (?:\w+ ){0,2}(?:like|stiff|natural|human|corporate|generic|fake|canned|awkward|naturally)|(?:more|less) (?:human|natural|ai|stiff|formal|corporate|conversational|like (?:me|a))|like (?:a |an )?(?:real |actual )?(?:person|human|chatgpt|ai\b|gpt|bot|press release)/,
    /em dashes|polish (?:the |this |my )?(?:wording|prose|text|writing|paragraph|copy|draft)|in my (?:own )?voice|(?:essay|email|paragraph|blog ?post|bio|cover letter|draft).*(?:stiff|awkward|tone|loosen|warmer)/,
    /기계적|사람 말|(?:nobody|no one) .*(?:chatgpt|ai)\b|(?:chatgpt|an? (?:ai|bot|llm)) (?:did|wrote|made)|(?:by|from) (?:chatgpt|an? (?:ai|bot))/,
    /상투|담백/,
  )],
  ['comprehend', true, any(
    /이해.*(?:안|못|잘|하고|할|시켜|되게|돼|했는지|싶|가게|도와|되도록)|(?:못|안) 알아|모르겠(?:어|는데|음|네).*(?:설명|알려|이해|왜)|납득|퀴즈|설명(?:해| 좀| 부탁)|가르쳐|강의|원리|(?:알기|이해하기) 쉽게|어떻게 (?:돌아|동작|작동|굴러)|머리에 안|감이 안/,
    /walk me through|\bteach\b|help me (?:understand|get|grasp|follow|wrap)|\bunderstand(?:ing)?\b|(?<!the )\bexplain\b|\bquiz\b|(?:don't|can't|cannot|couldn't|didn't) (?:really |quite |actually )?(?:get|follow|grasp)\b|\bclick for me|make sense of|\beli5\b/,
    /how (?:does|do|did) (?:the|your|this|that|it|you)\b.*\b(?:work|do)|break (?:it |this )?down for me|no idea (?:what|how) (?:this|the|your|you)|wrap my head|test (?:me|my understanding)|in plain (?:words|terms|english)/,
    /차근차근|(?:뭔|무슨) ?(?:소리|말)|쉽게 (?:다시|좀)|under the hood|\bhuh\b|what (?:is|does) this .*(?:doing|do\b)/,
    /나도 알아야|왜 이렇게 (?:했|짰|만들)/,
  )],
  ['init', false, any(
    /agents\.md|agents ?(?:파일|문서)|\(agents\)|claude\.md|에이전트.*(?:읽을|볼|안내|지침|설명|온보딩|가이드|규칙|문서)/,
    /agent (?:instructions|guide|onboarding|docs?|rules)|(?:instructions?|guide|guidance|context|rules)\b.*\b(?:for|by|to)\b.*\bagents?\b|(?:future|new|coding|ai) (?:agents|assistants)|(?:bootstrap|onboard) (?:this |the )?(?:repo|project|codebase)/,
    /\bagents? file|for agent work|(?:규칙|명령|구조).*(?:ai|에이전트)|(?:ai|에이전트)(?:가|용|한테|에게) .*(?:파일|문서|정리)|document .*agents|(?:every|each) (?:new )?session/,
  )],
  ['research', false, any(
    /조사(?:해| ?좀| 부탁|하고)|(?<!원인 |원인을 |버그 )(?:찾아 ?보고|찾아 ?봐|찾아서)|검색해|(?<!리)서치|리서치|출처|근거|레퍼런스|웹에서|인터넷|구글링|최신 (?:동향|자료|정보|현황|트렌드)|동향|업계|(?:자료|논문|사례|문헌).*(?:모아|찾|비교|확인|정리)|(?:다른 (?:회사|프로젝트|팀)|남들).*(?:어떻게|뭐|뭘)|(?<!지 )알아 ?봐/,
    /\bresearch (?:this|the|how|what|which|whether|options|on|best|a|current)|\bcit(?:e|es|ed|ing|ations?)\b|with (?:references|links|sources|refs)|\bsources\b|\bonline\b|search (?:the web|issues|around)|what (?:are )?(?:people|others|other (?:teams|projects|companies))|(?:how|which) (?:do|are|have) (?:other|most|big) /,
    /\blinks? (?:it|them|to (?:the )?(?:sources?|docs|papers?|evidence))|look up (?:what|how|the|whether|if|which)|\bsurvey (?:the|of|what|options)|\bstudies\b|\bpapers\b|\bevidence\b|state of the art|(?:current|latest) (?:consensus|state of|best practice|thinking|research|benchmarks)|has anyone|dig (?:up|through|around)|\bliterature\b/,
    /웹 ?(?:을 )?뒤져|대세|뒤져서/,
    /여러 (?:소스|자료|사이트|글)|인용|several (?:sites|sources|places)|(?:need|want|give me|include) (?:the )?(?:references|sources|citations|links)/,
  )],
  ['review', true, any(
    /리뷰(?! ?(?:별점|평점|테이블|컬럼|목록|점수|페이지|개수|api|작성|필드))|검토|머지 ?해도|승인해도|올리기 전|푸시 ?(?:하기 )?전|허점|빈틈|피드백|지적(?:해|할)|냉정하게|깐깐|꼼꼼(?:히|하게) (?:봐|확인|살펴)|놓친 거/,
    /(?:\bpr\b|풀리퀘|\bmr\b|diff|디프|브랜치|변경 ?(?:사항|분|한|내용)|고친|바꾼|수정한|짠|계획|기획|설계|플랜|코드).*(?:봐 ?줘|봐 ?줄|봐봐|봐주|훑|짚어|문제|이상한|구멍|빠진|놓친|평가|괜찮|위험)/,
    /(?<!'s )\breview\b(?!-| (?:size|column|table|score|list|field|page|count|id|model|checklist|form|status|queue|api|date|card|section|widget))|look over|(?:look|glance) (?:at|through) (?:my|this|the|these) (?:diff|pr|changes|branch|patch|code|commit|plan)|poke (?:some )?holes|critical read|before (?:i|we) (?:push|merge|ship|submit|land|send)/,
    /\bcritique|second (?:pair|opinion|set of eyes)|feedback on|anything (?:wrong|risky|off|sketchy|missing|i missed)|sanity.?check|(?:safe|ready|ok|okay|good) to (?:merge|ship|land|go)|would you (?:approve|merge)|\baudit\b|\blgtm\b|nitpick|tear (?:it|this) apart|(?:did|what did) (?:i|we) (?:miss|break|forget)/,
    /\bpr\b ?#?\d+|pull request|(?:problems|issues|bugs|risks|holes|flaws|gaps) (?:in|with) (?:my|this|the|that) (?:diff|pr|changes|branch|patch|commit|plan|design|proposal|code)|by severity|eyes on (?:my|this)/,
    /변경분|푸시해도|스테이징된(?!.*커밋)|red flags?|commits? for (?:problems|issues|bugs|mistakes)|this diff|be harsh/,
  )],
  ['commit', false, any(
    /커밋(?! ?(?:해시|날짜|버튼|수|로그|작성자|id|sha|목록|훅))|스쿼시|깃.*(?:기록|히스토리|이력|정리)|git.*(?:기록|나눠|남겨|히스토리)|히스토리.*(?:지저분|깔끔|정리)|리베이스/,
    /\bsquash\b|\brebase\b|\bfixup\b|\bcommits\b(?! (?:count|list|table|page|api))|\bcommit (?:this|these|that|my|all|the (?:changes|rest|work|fix)|it|what|msg|messages?|everything|with|w\/|in |only|now|please|pls)|\bcommit$/,
    /\bstaged\b|\bamend\b|history (?:is|clean|tidy|look)|(?:clean|tidy) (?:up )?(?:the |my )?(?:git )?(?:history|log)\b|(?:save|put|check) .*\b(?:to|into|in) git\b|working tree/,
    /(?:저장|기록|올려|남겨|나눠|쪼개).*(?:깃|git)|(?:깃|git)에 .*(?:저장|기록|올려|남겨)|따로따로 (?:기록|저장|올)|\breword\b|\batomic\b|\bcheck (?:these|this|it|them|everything) in\b|\b(?:in)?to git\b/,
    /커밋 ?부탁/,
  )],
  ['plot', false, /에러 ?바|error ?bars?/iu],
  ['debug', true, any(
    /죽어|죽는|죽음|죽었|터져|터지|터짐|터졌|뻗|크래시|실패(?!율|하면 )|왜 ?(?:이러|이래|안|자꾸|계속|느|그러|이런|갑자기)|이유가? ?(?:뭐|뭔|모르)|(?<!면 )안 ?(?:돼|되네|되는|됨|되지|되고|됐|떠|뜨|뜸|나와|나옴|먹|열려|보여|바뀌|넘어가)|멈춰|멈추|멈춤|원인|범인|디버깅|디버그(?! ?(?:로그|모드|레벨|플래그))/,
    /(?<!디)버그|(?:에러|오류)(?! ?(?:내|던|메시지|코드|문구|페이지|처리))|예외가|느려|느린|깨져|깨짐|깨지|깨졌|먹통|이상해|이상하게|반응이? ?없|데드락|메모리 ?(?:누수|부족)|무한 ?(?:루프|로딩)|들쭉날쭉|간헐|가끔/,
    /\bcrash|segfault|\bhang(?:s|ing)?\b|\bfreez|\bfroze|\bflak[ye]|stack ?trace|traceback|\bpanics?\b|blows? up|\boom\b|out of memory|deadlock|race condition|\bleak|\bfail(?:s|ed|ing|ures?)?\b(?! (?:count|rate))|\w+error\b|\berrors?\b(?! (?:message|handling|code|page|type|class|text))|econn\w+|enoent/,
    /(?:figure|find) out (?:why|what'?s|where)|(?:track|chase|hunt) (?:it|this|that) down|root cause|does nothing|nothing happens|stop(?:ped|s) working|(?:doesn't|doesnt|isn't|not|won't|never) (?:work|load|start|connect|respond|open|render|update|build|compile|run|fire|save|show)|(?:keeps?|kept) (?!it|the|them)\w+ing|what(?:'?s| is) (?:going on|wrong with|causing)/,
    /\bno idea why|\bwhy (?:is|does|do|are|did|am|would|the|my|this|it)\b|\bbroken?\b|\bbroke\b|\bbug(?:gy)?\b|\bdebug (?:this|the|why|my|it)|used to work|worked (?:yesterday|before|fine)|regression|(?:is|are|went|gets?|getting) (?:so |really |super |very )?(?:slow|stuck|weird)|intermittent|randomly|out of nowhere/,
    /\w+exception\b|어디서 새|worked (?:on|last)|never (?:ends|finishes|stops|returns)|infinite/,
    /cannot read|off by|where (?:it|this|that) (?:comes|goes|went|breaks)|makes? no sense/,
  )],
  ['browser', true, any(
    /스크린 ?샷|스샷|캡처|캡쳐|브라우저(?:로|에서| ?(?:열|켜|띄|창))|크롬|(?:사이트|페이지|화면|주소|링크|localhost\S*|url)(?:에|로|를|를? 직접| 좀| 하나)? ?(?:접속|들어가|열고|열어|방문|띄워)|직접 (?:눌러|클릭|들어가|입력|확인해)|눌러 ?(?:봐|보|서)|클릭해|입력해서|채워서|제출해 ?봐|로그인(?:해서| 해 ?보| ?해 ?봐)/,
    /screenshot|\bchrome\b|\bbrowser\b(?!\.| 타입| 감지| (?:flag|type|support|compat|cache|list))|playwright|\bclick (?:through|on|the|around|every|each|all|submit|into)|\bopen (?:up )?.*\b(?:site|page|url|localhost|website)|\b(?:go to|visit|navigate to|head to|load|pull up)\b.*(?:page|site|localhost|http|url|\.com|dashboard|preview)/,
    /(?:log|sign) ?in(?:to)? .*\b(?:and|with|then)\b|\bfill (?:in|out)\b|(?:submit|press|hit|scroll|tap|hover) .*(?:page|form|site|bottom|see)|localhost:\d+.*(?:check|see|try|tell)|(?:actual|real|live) (?:site|page|browser)/,
    /눌러 ?줘|(?:사이트|페이지) ?(?:에)? ?가서|실제로 .*(?:타고|들어가|써 ?보|눌러)|뭐 뜨는지|쳐 ?보고|press the|poke around/,
  )],
  ['brainstorm', false, any(
    /아이디어|브레인 ?스토밍|후보|발상|(?:(?<!브랜치 )이름|네이밍|코드네임|제목|슬로건|태그라인).*(?:뭐|추천|지어|짓|골라|여러|던져|좀|뽑)|작명|네이밍|방법.*(?:뭐가 있|최대한|다양|여러 ?개|많이)|(?:기능|컨셉|주제|이벤트|방안).*(?:\d+ ?(?:개|가지)|뭐가 (?:있|좋)|던져|쏟아|다양|많이)|떠올려|떠오르는|뭐 만들지|뭐(?:가|로|를)? (?:하면 )?좋을까/,
    /\bbrainstorm(?:ing)?\b(?!\.)|\bideas\b(?!\.)|\bideate|spitball|\bnames? for\b|\bname (?:this|my|our|the) (?:project|app|tool|library|product|cli|repo|thing|startup)|(?:suggest|need|want|think of|come up with|give me|some) (?:\w+ ){0,3}(?:names|titles|taglines?|slogans?|angles|options|concepts|alternatives)/,
    /tagline|slogan|what (?:should|could|can) (?:we|i) (?:call|name|build|make|do to)|(?:rank|rate|score) (?:them|each)|throw .* (?:at me|out)|hit me with|(?:some|different|creative|all the|fun) ways (?:to|we)|as many .* as (?:you|possible)|out of the box/,
    /순위 매겨|기발|(?:컨셉|이름|주제|기능) ?(?:열|스무|서른|몇|여러) ?개|codename|go wild|catchy|what could we/,
  )],
  ['recap', false, any(
    /어디까지|어디쯤|남은 (?:거|것|일|게|작업|건)|뭐 ?(?:가 )?(?:남았|하던|하고 있었|하려던|할 차례|하다)|뭐(?:부터|를|만)? ?해야 ?(?:하|되|돼|했)|(?:다음|이제)(?:은|엔|에|으로)? ?(?:뭐|할 일|할 거|차례|작업이)|까먹|기억이? ?(?:안|가물)|지금까지|여태|진행 ?(?:상황|률|도|상태)|(?:현재|지금) (?:상황|상태|어디)|상황 (?:요약|정리|브리핑)/,
    /이어서 ?하|하던 (?:거|일|작업)|끝난 (?:거|것|일)|뭐가 끝|아까.*(?:뭐|했)|어제.*(?:뭐|어디|했더|하던)|(?:갔다|쉬고|자고|먹고|다녀) ?왔/,
    /(?:leave|left|leaving) off|where (?:were|was|are|did) (?:we|i|things)|catch me up|up to speed|what(?:'?s| is| was) (?:done|next|left|still|remaining|the (?:status|next|state|plan again)|finished|pending|outstanding)|^status\b|(?:lost|losing) (?:the thread|track|my place)|remind me|recap\b(?! (?:component|field|table|page|column))/,
    /\brundown\b|pick(?:ing)? (?:this |it |things )?(?:back )?up where|what (?:were|was|have|did) (?:we|i)\b|(?:i'm|just got|got|been|was) (?:back|away|gone|out)\b|how far (?:along|did|are|have)|next (?:thing|step|item|up)|progress (?:so far|report|update|check)|so far\b/,
    /tl;?dr|our progress/,
    /^quick status|in progress,/,
  )],
  ['diagram', false, any(
    /다이어그램|순서도|플로우 ?차트|구조도|흐름도|구성도|관계도|상태도|개념도|도식|시퀀스|(?:흐름|구조|연결|관계|과정|파이프라인|아키텍처).*(?:그림|그려|시각화)|박스.*화살표/,
    /\bdiagram(?:s|med)?\b(?!\.)|flow ?chart|\barrows\b|\bdraw (?:me |up |out )?(?:how|the|a|an|our|what)\b|\bsketch(?: out)?\b|\bmermaid\b|architecture (?:picture|drawing|visual|map)|\berd\b|dependency graph|\bswimlane/,
    /(?:state machine|states|flow|architecture|pipeline|relationships?|dependenc\w+|schema|services|components).*(?:visuali[sz]e|visual|picture|chart|map)|(?:visuali[sz]e|picture of|illustrate) .*(?:state machine|flow|architecture|pipeline|relationships?|dependenc|schema|services|components|modules|connect|talk)/,
    /전이도|\bpicture (?:the|how)|whiteboard|overview of .*(?:image|picture|visual)/,
    /visuali[sz]e .*\bpath\b/,
  )],
  ['plot', false, any(
    /(?:그래프|플롯|차트|산점도|히스토그램|히트맵|박스플롯|곡선)(?!\s?(?:탐색|노드|db|ql|이론))|(?:데이터|결과|측정|실험|정확도|수치|지표|csv).*(?:그림|시각화|그려)|에러 ?바|[xy]축|추세|분포.*(?:보여|그려|보고)/,
    /\bplot(?:s|ted|ting)?\b|\bscatter|histogram|\bcharts?\b(?! (?:component|library|type|color))|\bgraph(?:s|ed|ing)?\b(?! (?:node|class|ql|traversal|algorithm|db|edge|library|struct|component))|\bfigure (?:comparing|showing|of|with|for|from)|heat ?map|error ?bars?|log(?:arithmic)? (?:scale|axis|y|x)|[xy].?axis|trend ?line|\bcurves?\b|matplotlib/,
    /visuali[sz]e (?:the |these |this |my )?(?:data|results?|numbers|metrics|timings|measurements|distribution|csv|benchmark)/,
    /\bfigures?\b(?! out)|로그 ?스케일|대비.*(?:찍어|그려)/,
  )],
  ['plan', false, any(
    /계획|플랜(?! ?(?:이름|명|타입))|로드맵|(?:작업|진행|개발|구현|마이그레이션|전환) ?(?:순서|단계|절차|일정|방향)|순서(?:랑|부터|를? 먼저)|단계별|단계(?:로|를) (?:나눠|쪼개|정리)|(?:건드리|수정하|고치|코딩하?|시작하|짜|구현하|손대|들어가|만들|바꾸)기? 전에?/,
    /(?:아직|바로|당장).*(?:수정|코드|코딩|건드리|짜|구현|손대|시작|실행).*(?:말|ㄴ|마)|코드는? (?:나중|아직|말고)|설계(?:부터| ?먼저|랑|안)|어떻게 (?:갈지|접근|진행|나눠|쪼개|할지|바꿀지)|뭐부터|먼저 (?:정리|합의|적어|써)|접근 ?(?:방법|방식)/,
    /\bplan (?:for|to|out|how|this|it|before|the|first|of)\b(?! enum)|\b(?:a|an|some|write|migration|rollout|step|work|action|implementation|detailed|game|rough) plan\b(?!\.)|\bplanning\b|\bphases?\b|\bmilestones?\b|step.by.step|\broad ?map\b|map (?:it |this )?out|(?:lay|spell) (?:it |this )?out|outline/,
    /\bbefore (?:you |we |i |any )?(?:touch|chang|cod|writ|edit|start|build|implement|do anything)|(?:no|any|don'?t|not|without) (?:\w+ ){0,2}(?:edits?|cod(?:e|ing)|changes|implement(?:ing)?|build(?:ing)?|touch(?:ing)?|start) ?(?:yet|just yet|until)|how (?:should|would|do|could) (?:we|you|i) (?:approach|tackle|go about|do|structure|stage|sequence|roll)|what would it take/,
    /(?:break|split|divide) (?:it|this|that) (?:down )?into (?:tasks|steps|phases|chunks|stages|tickets)|(?:what|which) order\b|give me the steps|through (?:first|before)|strategy (?:for|to)/,
    /(?:어떤|무슨) 순서|순서로|(?:착수|시작|구현|작업|수정) ?전/,
  )],
  ['refactor', true, any(
    /리팩터|리팩토|(?:동작|기능|결과|로직)(?:은|는|이|을|도)? ?(?:변화|변경|그대로|똑같|유지|같|안 바뀌)|구조(?:를|만|가|좀|도| 좀)?.*(?:바꿔|바꾸|정리|개선|잡아|갈아)|(?:파일|모듈|함수|클래스|컴포넌트|코드|서비스|책임)[^.]*(?:쪼개|분리|나눠|재배치|재구성|합치|합쳐|추출|뽑아|빼내|통합)/,
    /중복.*(?:합치|합쳐|제거|정리|하나로|없애|줄여|묶)|공통.*(?:빼|묶|추출|모아|뽑)|스파게티|(?:if문|중첩|분기).*(?:정리|줄|풀|지옥|펴)|의존성.*(?:주입|끊|분리)|결합도/,
    /\brefactor(?:ing|ed)?\b(?! in)|restructur|reorgani[sz]e|\bdecouple|\buntangle|\bdisentangle|\bconsolidate|\bextract\b.*\b(?:into|to|out|from)\b|\bbreak(?:ing)?\b.*\b(?:apart|up|into)\b|\bsplit(?:ting)?\b.*\b(?:into|up|out|by)\b|\bpull\b.*\b(?:out|into)\b|without (?:chang|alter|break|touch)ing/,
    /no (?:behaviou?r|functional) change|same (?:behaviou?r|inputs?|outputs?|results?)|(?:behaviou?r|output|api|tests?) (?:should |must |has to |needs to )?(?:stay|stays|remain|the same|still pass|identical|unchanged)|\bde-?dup|duplicated? (?:code|logic|across|in|function|between)|copy.?pasted?|into its own|\bto async|callbacks?\b.*\b(?:async|promises?)/,
    /replace .* with (?:a |an )?(?:lookup|strategy|map|dispatch|polymorph|composition|hook|class|interface)|spaghetti|god (?:class|object)|clean up the (?:architecture|structure|layers|module)|nested (?:ifs?|conditionals|callbacks)|does (?:way )?too much|dependency injection|circular/,
    /계층으로|\bdry (?:up|this|these)\b|(?:로직|코드).*(?:옮겨|이동)/,
  )],
  ['ui', false, any(
    /(?:페이지|화면|대시보드|스타일|디자인|랜딩|\bui\b|사이트|폼|레이아웃|모달|메뉴|헤더|네비|카드).*(?:만들|만드|다시|입혀|예쁘|이쁘|예뻐|이뻐|꾸며|개편|못생|구려|구린|촌스|세련|뚝딱|갈아|손봐|깔끔|모던|디자인|짜 ?줘|그려|반응형|별로)|디자인(?:해|좀| 좀)|못생|촌스|반응형|퍼블리싱/,
    /restyl|redesign|re-?skin|landing ?page|home ?page|\bportfolio\b|\b(?:build|make|design|create|want|need|mock(?: ?up)?|put together|give me)\b.*\b(?:page|screen|nav ?bar|hero|dashboard|ui|website|web ?site|site|sidebar|layout|modal|front ?end|web ?app|form|footer|interface|settings panel)\b(?!.*(?:endpoint|route|size))/,
    /look(?:s|ing)? (?:\w+ )?(?:modern|like (?:20|19|it|a)|ugly|dated|nicer|better|outdated|sad|boring|bland|plain|amateur|clean(?:er)?|awful|terrible|cramped|prettier)|\bugly\b|(?:style|spruce up|beautify|freshen up|overhaul) (?:the|this|my|up)|\bresponsive\b|visual (?:refresh|overhaul)|tailwind/,
    /리스타일|(?:홈페이지|화면|페이지).*뽑|\b(?:spin up|pretty)\b.*\bpage\b/,
  )],
];

/** The id of the skill that may fit, or null. */
export function suggest(prompt) {
  if (prompt.length > 600) return null; // a long prompt says what it wants
  const text = prompt.replace(QUOTED, ' ').trim();
  const tiny = TINY.test(text);
  const small = SMALL.test(text) || IDENTIFIER.test(text);
  return RULES.find(([, evenSmall, words]) => (evenSmall === null || !(evenSmall ? tiny : small)) && words.test(text))?.[0] ?? null;
}

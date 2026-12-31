<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="노을 분위기의 LitFamily 표지. 터미널 테두리 안에 2/3까지 온 계획, 기다리는 git push, 줄무늬 해가 있고 제품 이름 줄에서 PI가 빛납니다." /></picture></p>

<h1 align="center">LitPi</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitPi는 <a href="https://www.npmjs.com/package/@earendil-works/pi-coding-agent">pi</a>와 <a href="https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent">oh-my-pi</a>에 붙이는 추가 기능입니다. 에이전트가 계획서를 보고 끝까지 일하게 하고, push나 배포는 허락할 때까지 붙잡아 둡니다.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/v/@litfamily/litpi?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/dm/@litfamily/litpi?color=D7F75B" alt="npm 월간 다운로드 수" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litpi/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litpi?style=flat" alt="GitHub 스타 수" /></a>
</p>

열 단계쯤 걸리는 일을 에이전트에게 맡겼다고 해 봅시다. 세 단계를 하고는 계속할지 묻습니다. 그러라고 하고 잠시 자리를 비웠더니,
이번에는 덜 끝난 브랜치를 push까지 해 놓았습니다.

LitPi를 쓰면 `lit plan` 뒤에 할 일을 적습니다. 에이전트가 단계를 파일에 적고, 단계마다 됐는지 안 됐는지 가릴 확인 방법을
붙입니다. 읽어 보고 `yes`라고 답하면 그때부터 한 단계씩 하고, 확인을 통과한 단계에 표시를 합니다. push를 할 차례가 오면 그
명령은 목록에서 기다리고 나머지 단계는 계속됩니다.

<p align="center"><a href="#pi만-쓸-때와-litpi를-붙였을-때">pi와 LitPi</a> &nbsp; <a href="#설치">설치</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#볼-수-있는-것">볼 수 있는 것</a> &nbsp; <a href="#litpi가-하지-않는-일">한계</a> &nbsp; <a href="#점검-업데이트-제거">업데이트·제거</a> &nbsp; <a href="./docs/reference_ko-KR.md">자세한 설명서</a> &nbsp; <a href="./README.md">English</a></p>

## pi만 쓸 때와 LitPi를 붙였을 때

pi는 일부러 작게 만든 프로그램입니다. pi의 README에는 도우미 에이전트와 계획 모드 같은 기능을 넣지 않았다고 적혀 있고, 안전
안내에는 도구를 쓸 때마다 허락을 묻지는 않는다고 적혀 있습니다. 아쉬운 기능은 패키지로 더하라고 권합니다. LitPi는 긴 일을
맡기려는 사람을 위한 그런 패키지입니다.

아래는 같은 프로젝트에서 에이전트가 똑같은 명령을 부른 모습입니다. 계획의 마지막 줄이 push입니다.

<table>
<tr><td valign="top"><img src="./docs/assets/pi-alone.webp" width="860" alt="pi만 쓴 화면. git push가 바로 실행되어 새 브랜치가 서버에 올라갔고, 3번 줄에 표시가 됐습니다." /><br /><b>pi만 쓸 때</b> · 에이전트가 부르자마자 push가 실행됩니다</td></tr>
<tr><td valign="top"><img src="./docs/assets/pi-with-litpi.webp" width="860" alt="LitPi를 붙인 pi 화면. git push는 실행되지 않고 1번 단계로 기다립니다. 카드에 YOUR TURN, 2/3 단계, lit approve x와 lit deny가 보입니다." /><br /><b>LitPi를 붙였을 때</b> · push가 <code>lit approve x</code>를 기다립니다</td></tr>
</table>

<p align="center"><sub>둘 다 pi 1.11.0의 진짜 화면입니다. 명령이 똑같도록 모델 대신 정해진 답을 넣었습니다.</sub></p>

| 이럴 때 | pi만 쓸 때 | LitPi를 붙였을 때 |
| --- | --- | --- |
| 단계가 남았는데 에이전트가 멈춤 | 다음 메시지를 기다립니다 | LitPi가 남은 다음 줄로 이어서 보냅니다 |
| push, 배포, 프로젝트 밖의 파일 삭제를 부름 | 명령이 실행됩니다 | 계획이 도는 동안 허락을 기다립니다 |
| `.env`나 비밀 키 같은 파일을 엶 | 파일을 읽습니다 | 계획이 도는 동안 막습니다 |
| "다 됐어요"라고 말함 | 직접 확인해야 합니다 | 줄마다 확인 방법이 있고, 통과한 뒤에 표시합니다 |
| 결과가 마음에 들지 않음 | git이나 손으로 되돌립니다 | `lit undo`가 목록을 보여 주고 `lit undo yes`가 되돌립니다 |
| 긴 대화가 줄어듦 | 어디까지 했는지 다시 설명합니다 | 지금 할 줄이 다시 들어오고, `lit handoff`가 메모를 남깁니다 |
| 돌아왔는데 흐름을 놓침 | 화면을 위로 올려 찾습니다 | `lit now`가 어디까지 왔고 내가 할 일이 무엇인지 말해 줍니다 |
| 다시 한번 검토받고 싶음 | 직접 말로 부탁합니다 | `lit review`가 다섯 방향에서 봅니다 |

oh-my-pi에는 도우미 기능이 원래 있습니다. 거기서는 LitPi가 계획, 대기 목록, 되돌리기, 카드를 더합니다.

## 설치

Node.js 22.19 이상, git, bash, 그리고 모델에 로그인된 pi나 oh-my-pi가 필요합니다. macOS에서 pi 1.12.0과 oh-my-pi 19.8.16으로
확인했습니다. 윈도우에서는 Git for Windows의 bash가 필요하고, 아직 전체를 확인하지는 못했습니다.

```bash
npx @litfamily/litpi@latest install
```

pi와 oh-my-pi가 있는지 찾아보고 몇 가지를 묻습니다. 어느 쪽에 넣을지, 인수인계 메모를 언제 스스로 쓰게 할지, 답을 어떤 말투로 할지,
리뷰를 돕는 도우미가 연결된 provider의 어떤 모델을 쓸지, 발표 자료와 문서, 영상을 만드는 스킬도 넣을지입니다. 엔터를 치면 기본값으로 넘어갑니다.
대화하는 모델은 pi나 oh-my-pi에서 고른 그대로입니다. 그다음 실행할 명령을 보여 줍니다. 모두 두 프로그램에 원래 있는
명령(`pi install`, `omp plugin install`)입니다. `npx @litfamily/litpi@latest install --dry-run`은 명령만 보여 줍니다.
지금 pi가 폴더에 있는 LitPi를 쓰고 있다면 npm 패키지로 바꿔 줍니다.

카드의 이름표가 네모로 나오면 `npx @litfamily/litpi@latest install --yes --round-ends round`로 둥글게 바꿀 수 있습니다. 바꾼 뒤 네모 상자가
보이면 `round` 대신 `square`를 쓰세요. 터미널에 무엇이 필요한지는 [둥근 끝](./docs/reference_ko-KR.md#둥근-끝)에 있습니다.

프로그램을 다시 켜고 `lit doctor`를 쳐 보세요. LitPi에 필요한 것을 하나씩 살피고, 없는 것을 알려 줍니다.

**에이전트에게 맡겨도 됩니다.** 코딩 에이전트에 이렇게 붙여 넣으세요.

```text
"npx @litfamily/litpi@latest install --agent"를 실행하고 거기 나온 안내를 따라 줘. 설치하기 전에 계획을 보여 주고 나에게 물어봐.
```

에이전트는 `--dry-run`으로 먼저 살펴보고 물어본 뒤, 그러라고 하면 `npx @litfamily/litpi@latest install --yes`를 실행합니다. 추가 스킬은
따로 허락해야 넣습니다.

## 빠른 시작

프로젝트 폴더에서 pi나 oh-my-pi를 열고 이렇게 칩니다.

```text
lit plan export 명령에 --json 옵션을 넣고 테스트도 써 줘
```

`plans/`에 계획서가 생깁니다. 읽어 보고 마음대로 고친 다음 `yes`라고 답하거나 `lit start work`를 칩니다. 작은 일이면 계획 없이
`lit src/dates.js의 날짜 버그를 고쳐줘`라고 하세요. 실패하는 테스트를 쓰고, 버그를 고치고, 테스트가 통과한 것을 보여 줍니다.

하루를 마칠 때 `lit handoff`를 치면 다음 세션을 위한 메모를 남깁니다. 흐름을 놓쳤을 때는 `lit now`를 치세요. `lit` 없이 쓴 말은
평소처럼 처리됩니다. "현재 상황은?"이나 "내가 뭐하면 돼?"처럼 상황만 묻는 메시지에는 `lit now`와 같은 답이 나옵니다.

## 이렇게 입력합니다

| 하고 싶은 일 | 입력 | 얻는 것 |
| --- | --- | --- |
| 한 가지를 끝내고 확인까지 받기 | `lit <할 일>` | 실패하는 테스트, 바뀐 코드, 됐다는 증거 |
| 만들기 전에 생각하기 | `lit plan <할 일>` | `plans/`의 계획서와 시작할지 묻는 질문 |
| 계획을 돌리기 | `yes` 또는 `lit start work` | 한 줄씩 진행하고, 끝에 기다리는 단계의 목록 |
| 계획이 어디서 틀어질지 찾기 | `lit crucible plans/<이름>.md` | 시작하기 전에 보는, 실패하기 쉬운 곳 |
| 흐릿한 생각을 또렷하게 하기 | `lit interview <생각>` | 목표가 분명해질 때까지 이어지는 질문 |
| 바뀐 코드를 검토받기 | `lit review` | 다섯 방향에서 본 검토 |
| 고장의 원인 찾기 | `lit debug <증상>` | 원인, 그다음 고친 코드 |
| 출처가 달린 답 얻기 | `lit research <질문>` | 링크가 달린 답 |
| 오늘은 여기까지 하기 | `lit handoff` | 결정한 것과 다음 할 일을 적은 메모 |
| 지금 어디인지 보기 | `lit now` | 끝난 일, 도는 일, 내가 할 일 |
| 답을 더 쉽게 받기 | `lit style eli5` | 쉬운 말로 짧게, `lit style off`를 칠 때까지 |

전체 목록은 `lit help`에 있습니다. [말마다 자세히](./docs/reference_ko-KR.md#쓸-수-있는-말)

## 볼 수 있는 것

입력 칸 위에 카드가 있고, 에이전트가 일하는 동안 움직입니다. 지금 단계, 돌아가는 도구, 다음 줄, 쓴 컨텍스트, 브랜치가 나옵니다.
나를 기다리는 일이 있으면 테두리가 호박색으로 바뀝니다.

Tern 터미널에서 oh-my-pi를 쓰면 카드와 입력 칸 아래 줄을 Tern의 자체 요소로, Tern에서 고른 글꼴로 그립니다.
모양은 다른 터미널에서와 같습니다. 그 컴퓨터에 연결한 휴대전화에서도 그렇게 보이고,
따로 설치할 것은 없습니다. pi의 카드는 Tern에서도 다른 터미널과 똑같이 나옵니다.

Tern의 사이드바에는 대화 목록도 띄울 수 있습니다. 그 창에 있는 pi와 oh-my-pi 대화마다 지금 단계나 나에게 묻는 질문, 기다린 시간이
나옵니다. `install`이 넣을지 묻고, 나중에 넣으려면 `npx @litfamily/litpi@latest tern install`을 치면 됩니다.
[목록 자세히](./docs/reference_ko-KR.md#tern-사이드바의-목록)

<p align="center"><img src="./docs/assets/card-states.webp" width="860" alt="같은 계획의 카드 세 장. WORK는 다음이 2번 줄이고 에이전트가 생각하는 중입니다. YOUR TURN은 한 단계가 lit approve x나 lit deny를 기다립니다. DONE은 세 줄이 모두 끝났습니다." /></p>

입력 칸 아래 상태 줄에는 모델, 컨텍스트, git, 그리고 Claude 구독의 5시간 한도와 1주 한도가 나옵니다.
[카드와 상태 줄 읽는 법](./docs/reference_ko-KR.md#카드와-상태-줄)

## 자리를 비워도 일하게 하기

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/lit-route.ko.dark.webp" /><img src="./docs/assets/lit-route.ko.light.webp" width="900" alt="lit plan과 lit start work를 치면 에이전트가 한 단계씩 하고, 보호 장치가 명령마다 먼저 읽습니다. git push는 대기 목록으로 가고 lit approve x가 실행합니다." /></picture></p>

계획을 시작할 때 LitPi는 먼저 프로젝트 파일을 따로 복사해 둡니다. 그다음부터 명령을 실행하기 전에 하나씩 읽습니다. 파일 고치기,
테스트 실행, git 기록 보기는 그대로 지나갑니다. push, 배포, 태그, 계획서에 미리 적지 않은 커밋, 프로젝트 밖의 파일 삭제는 허락을
기다립니다. `.env`처럼 비밀번호나 키가 든 것으로 이름을 보고 알 수 있는 파일은
막습니다.

| 치는 말 | 일어나는 일 |
| --- | --- |
| `lit approve` | 기다리는 단계를 실행합니다. `[x]` 표시가 붙은 것은 남겨 둡니다 |
| `lit approve x` | push처럼 `[x]` 표시가 붙은 것까지 모두 실행합니다 |
| `lit deny` | 기다리는 단계를 버리고, 에이전트는 그것 없이 계속합니다 |
| `lit pause`, `lit resume` | 잠시 멈추고, 다시 이어서 합니다 |
| `lit undo` | 어떤 파일이 되돌아가는지 보여 줍니다. `lit undo yes`를 치면 되돌리고, 지우는 파일은 없습니다 |

할 수 없는 단계에는 까닭을 적어 두고 다음 단계로 넘어갑니다. 한 차례가 다 지나도록 계획서에 바뀐 것이 없으면 LitPi가 일을
멈춥니다. 같은 자리를 맴돌지 않게 하려는 것입니다. [계획이 도는 동안의 모든 것](./docs/reference_ko-KR.md#돌아가는-계획)

## LitPi가 하지 않는 일

- **모델을 바꾸지 않습니다.** 답의 수준은 고른 모델의 수준입니다. LitPi가 바꾸는 것은 일을 진행하는 방식과, 내가 없을 때 해도 되는
  일의 범위입니다.
- **보호 장치는 안전망입니다.** 좋은 뜻으로 일하는 에이전트의 실수를 막으려고 만들었습니다. 하는 일을 일부러 숨긴 프로그램은
  빠져나갈 수 있고, 도는 계획이 없으면 아무 일도 하지 않습니다. [무엇을 읽는지](./docs/reference_ko-KR.md#보호-장치가-읽는-것)
  · [빠져나가는 길을 찾았다면](./SECURITY.md)
- **되돌리기는 이 컴퓨터까지입니다.** 파일은 되돌아가지만 커밋은 남고, 이미 나간 push도 그대로입니다.
- **토큰을 씁니다.** 에이전트가 계획서와 안내서를 읽고, 큰 변경을 검토하는 도우미는 저마다 세션 하나씩을 씁니다.

## 확장

발표 자료, 워드와 엑셀 파일, 그림, 웹페이지, 영상, 3D 장면은 따로 모아 둔
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에서 가져옵니다. 이런 것을 부탁하면 에이전트가 무엇을 어디에
넣을지 먼저 말하고, 그러라고 답한 뒤에만 넣습니다. 직접 넣어도 됩니다.

```bash
npx @litfamily/litpi@latest extensions list                   # 스킬 17개와 지금 있는 것
npx @litfamily/litpi@latest extensions install lit-docx       # 하나만
npx @litfamily/litpi@latest extensions install --all --yes    # 전부, 약 40 MB
```

`~/.agents/skills`에 들어가고, 이 폴더를 읽는 다른 에이전트 프로그램에서도 보입니다. `extensions update`와 `extensions remove`는 LitPi가
넣은 것만 건드립니다. 그중 직접 고친 것은 `~/.litpi/put-aside`로 옮겨 두고, 원래 있던 폴더는 그대로 둡니다.

## 점검, 업데이트, 제거

```bash
npx @litfamily/litpi@latest doctor      # 모두 제자리에 있나?
npx @litfamily/litpi@latest update      # 새 버전으로 바꾸기
npx @litfamily/litpi@latest uninstall   # pi와 oh-my-pi에서 빼기
```

업데이트한 뒤에는 프로그램을 끝내고 다시 켜세요. `uninstall`은 Tern에 넣은 목록도 뺍니다. 계획서, `~/.litpi`, 추가한 스킬은 남고, 무엇이
남았는지 알려 줍니다. 딸려 오는 패키지와 설치 스크립트가 없고, LitPi가 스스로 어딘가로 보내는 것도 없습니다. `install`과 `update`는
패키지를 npm에서 받고, 아이콘 글꼴이 없는 리눅스에서는 [글꼴 하나를 GitHub에서](./docs/reference_ko-KR.md#둥근-끝) 받습니다.
[무엇을 어디에 쓰는지](./docs/reference_ko-KR.md#litpi가-쓰는-곳)

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [쓸 수 있는 말](./docs/reference_ko-KR.md#쓸-수-있는-말) | `lit` 뒤에 쓰는 말마다 하는 일, 두 프로그램의 차이 |
| [돌아가는 계획](./docs/reference_ko-KR.md#돌아가는-계획) | 무엇이 기다리는지, 보호 장치가 무엇을 읽는지, `lit undo` |
| [카드와 상태 줄](./docs/reference_ko-KR.md#카드와-상태-줄) | 칸마다 뜻하는 것과 설정 |
| [바뀐 내역](./CHANGELOG.md) | 버전마다 달라진 점 |

## LitFamily

LitPi는 LitFamily에 속합니다. 코딩 에이전트를 위한 추가 기능 모음이고, 저마다 따로 쓸 수 있습니다.
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 다른 제품을 나란히 볼 수 있습니다.

LitPi는 [MIT 라이선스](./LICENSE)로 배포합니다. 이름과 로고는 [상표 안내](./TRADEMARK.md)를 따릅니다.

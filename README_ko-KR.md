<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="노을 분위기의 LitFamily 표지. 터미널 테두리 안에 2/3까지 온 계획, 기다리는 git push, 줄무늬 해가 있고 제품 이름 줄에서 PI가 빛납니다." /></picture></p>

<h1 align="center">LitPi</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitPi는 코딩 에이전트 <a href="https://www.npmjs.com/package/@earendil-works/pi-coding-agent">pi</a>와 <a href="https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent">oh-my-pi</a>에 붙이는 추가 기능입니다. 에이전트는 내가 읽어 본 계획대로 끝까지 일하고, 그 안에 있는 push나 배포는 내가 허락할 때까지 기다립니다.</p>

## 설치

```bash
npx @litfamily/litpi@latest install
```

아무 터미널에서나 한 번만 실행하세요. 모델에 로그인된 pi나 oh-my-pi, Node.js 22.19 이상, git, bash가 있어야 합니다.

- **먼저 살펴보기:** `npx @litfamily/litpi@latest install --dry-run`은 실행할 명령만 보여 주고 아무것도 바꾸지 않습니다.
- **다시 빼기:** `npx @litfamily/litpi@latest uninstall`은 pi와 oh-my-pi에서 LitPi를 뺍니다. 계획서는 남습니다.

**그다음 할 일:**

1. 설치 프로그램이 묻는 말에 답합니다. 두 프로그램 중 어디에 넣을지, 인계 메모를 언제 쓰게 할지, 답을 어떤 말투로 받을지, 도우미가 어떤
   모델을 쓸지입니다. Enter를 치면 표시된 답으로 넘어갑니다. 따로 더하는 두 가지는 Enter가 **아니요**입니다. 하나는 발표 자료와 문서,
   영상을 만드는 스킬 묶음입니다. 다른 하나는 사이드바가 있는 터미널 앱 Tern에 띄우는 대화 목록이고, 컴퓨터에 Tern이 있을 때만 묻습니다.
   그다음 실행할 명령이 나오고, Enter를 한 번 더 쳐야 실행됩니다.
2. pi나 oh-my-pi를 끝내고 다시 켭니다. 두 프로그램 모두 따로 승인할 것은 없습니다.
3. 거기서 `lit doctor`를 칩니다. 빠진 것이 있으면 알려 줍니다.

[설치할 때 묻는 질문 전부](./docs/reference_ko-KR.md#설치) · [LitPi가 무엇을 어디에 쓰는지](./docs/reference_ko-KR.md#litpi가-쓰는-곳)

코딩 에이전트에게 맡겨도 됩니다. 이렇게 붙여 넣으세요.

```text
"npx @litfamily/litpi@latest install --agent"를 실행하고
거기 나온 안내를 따라 줘.
설치하기 전에 계획을 보여 주고 나에게 물어봐.
```

좋다고 답하면 에이전트가 `npx @litfamily/litpi@latest install --yes`를 실행합니다. 추가 스킬과 Tern의 목록은 저마다 따로 허락해야 넣습니다.

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/v/@litfamily/litpi?color=FF6337&amp;label=npm" alt="npm 버전" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litpi"><img src="https://img.shields.io/npm/dm/@litfamily/litpi?color=D7F75B" alt="npm 월간 다운로드 수" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT 라이선스" /></a>
<a href="https://github.com/wjgoarxiv/litpi/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litpi?style=flat" alt="GitHub 스타 수" /></a>
</p>

<p align="center"><a href="#설치">설치</a> &nbsp; <a href="#pi만-쓸-때와-litpi를-붙였을-때">pi와 LitPi</a> &nbsp; <a href="#빠른-시작">빠른 시작</a> &nbsp; <a href="#알아-둘-한계">한계</a> &nbsp; <a href="./docs/reference_ko-KR.md">자세한 설명서</a> &nbsp; <a href="./README.md">English</a></p>

## pi만 쓸 때와 LitPi를 붙였을 때

`--json` 옵션을 하나 만들려고 합니다. 계획은 세 줄이고 마지막 줄이 push입니다. 두 그림에서 에이전트는 같은 프로젝트에서 똑같은 명령을
부릅니다.

**pi만 쓸 때는** 에이전트가 부르자마자 push가 실행되고, 새 브랜치가 서버에 올라갑니다.

<p align="center"><img src="./docs/assets/pi-alone.webp" width="820" alt="pi만 쓴 화면. git push가 바로 실행되어 새 브랜치가 서버에 올라갔고, 3번 줄에 표시가 됐습니다." /></p>

**LitPi를 붙이면** 이렇게 달라집니다. LitPi로 시작한 계획이라 push가 실행되지 않았습니다. 목록에 올라가서 내가 `lit approve x`를 칠 때까지
기다립니다. 입력 칸 위의 카드는 호박색으로 바뀌고 `YOUR TURN`이라고 알려 줍니다.

<p align="center"><img src="./docs/assets/pi-with-litpi.webp" width="820" alt="LitPi를 붙인 pi 화면. git push는 실행되지 않고 1번 단계로 기다립니다. 카드에 YOUR TURN, 2/3 단계, lit approve x와 lit deny가 보입니다." /></p>

<p align="center"><sub>둘 다 pi 1.11.0과 예전 LitPi의 진짜 화면입니다. 명령이 똑같도록 모델 대신 정해진 답을 넣었습니다. oh-my-pi에서도 push는 똑같이 기다립니다.</sub></p>

[다른 상황도 나란히 보기](./docs/reference_ko-KR.md#pi만-쓸-때와-litpi를-붙였을-때)

## 빠른 시작

프로젝트에서 pi나 oh-my-pi를 열고, 부탁할 말 앞에 `lit plan`을 붙입니다.

```text
lit plan export 명령에 --json 옵션을 넣고 테스트도 써 줘
```

에이전트가 할 일을 단계로 나눠 `plans/`에 있는 파일에 적습니다. 단계마다 됐는지 안 됐는지 가릴 확인 방법이 붙습니다. 읽어 보고 마음대로 고친
다음 `yes`라고 답하면 일이 시작됩니다.

작은 일에는 계획이 필요 없습니다. `lit src/dates.js의 날짜 버그를 고쳐줘`라고 하면 에이전트가 실패하는 테스트를 쓰고, 버그를 고치고, 테스트가
통과한 것을 보여 줍니다. `lit`은 늘 맨 앞에 씁니다. 알아 두면 좋은 말이 몇 가지 더 있습니다.

| 입력 | 얻는 것 |
| --- | --- |
| `lit start work` | `plans/`에 있는 계획을 시작합니다. 나중에 연 세션에서도 됩니다 |
| `lit review` | 바뀐 코드나 계획을 다섯 방향에서 본 검토 |
| `lit research <질문>` | 출처가 달린 답 |
| `lit handoff` | 결정한 것과 다음 할 일을 적은 메모 |
| `lit now` | 끝난 일, 도는 일, 지금 내가 할 일 |
| `lit help` | 쓸 수 있는 말 전부 |

`lit`을 붙이지 않으면 에이전트는 평소처럼 일합니다. 예외가 두 가지 있습니다. "내가 뭐하면 돼?"처럼 상황만 묻는 메시지에는 `lit now`와 같은 답이
나옵니다. 부탁한 일이 LitPi의 스킬과 잘 맞으면 에이전트에게 짧게 알려 주는데, 스킬마다 한 세션에 한 번뿐입니다.

[말마다 자세히](./docs/reference_ko-KR.md#쓸-수-있는-말)

## 이런 점이 좋습니다

### 위험한 단계는 허락을 기다립니다

계획이 도는 동안 LitPi는 명령을 실행하기 전에 하나씩 읽습니다. 파일 고치기, 테스트 실행, git 기록 보기는 그대로 지나갑니다. push, 배포, 태그,
프로젝트 밖의 파일 삭제는 대기 목록으로 가고, 에이전트는 다음 줄로 넘어갑니다. `.env`처럼 비밀번호나 키가 든 것으로 이름을 보고 알 수 있는
파일은 막습니다.

| 치는 말 | 일어나는 일 |
| --- | --- |
| `lit approve x` | 목록에 있는 것을 모두 한 번씩 실행합니다 |
| `lit approve` | 똑같이 실행하되, push처럼 `[x]` 표시가 붙은 것은 계속 기다리게 둡니다 |
| `lit deny` | 기다리는 단계를 버리고, 에이전트는 그것 없이 계속합니다 |

커밋도 기다립니다. 계획에 `Run charter: commit on <브랜치> in <저장소>` 줄이 있을 때만 바로 합니다. 이 모든 것은 LitPi로 시작한 계획이 도는
동안에만 그렇습니다. 그 밖의 때에는 아무것도 붙잡지 않습니다.
[무엇이 기다리고 무엇을 막는지](./docs/reference_ko-KR.md#허락을-기다리는-단계)

### 마지막 줄까지 이어서 합니다

열 단계를 맡겼는데 에이전트가 세 단계만 하고 계속할지 묻는 일이 있습니다. 계획이 도는 동안에는 LitPi가 남은 다음 줄로 알아서 보냅니다. 에이전트는
확인을 통과한 줄에 표시를 합니다. 할 수 없는 줄에는 까닭을 적고 다음 줄로 넘어갑니다. 끝나면 표시된 줄과 적어 둔 까닭, 허락을 기다리는 단계의
목록이 남습니다.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/lit-route.ko.dark.webp" /><img src="./docs/assets/lit-route.ko.light.webp" width="820" alt="lit plan과 lit start work를 치면 에이전트가 한 단계씩 하고, 보호 장치가 명령마다 먼저 읽습니다. git push는 대기 목록으로 가고 lit approve x가 실행합니다." /></picture></p>

한 차례가 다 지나도록 계획서에 바뀐 것이 없으면 LitPi가 일을 멈춥니다. 같은 자리를 맴돌지 않게 하려는 것입니다. 직접 멈추려면 `lit pause`를, 이어서
하려면 `lit resume`을 치세요. 도구를 쓰기 전에 묻도록 pi나 oh-my-pi를 설정해 두었다면 그 질문은 그대로 나옵니다.
[계획이 도는 방식](./docs/reference_ko-KR.md#돌아가는-계획)

### 파일을 되돌릴 수 있습니다

계획을 시작할 때 LitPi는 먼저 프로젝트 파일을 복사해 둡니다. 결과가 마음에 들지 않으면 `lit undo`를 치세요. 어떤 파일이 되돌아가는지 보여 주기만
하고 아직 아무것도 바꾸지 않습니다. `lit undo yes`를 치면 되돌립니다. 지우는 파일은 없습니다. 자리를 비켜야 하는 파일은 따로 만든 폴더로 옮기고,
어디인지 알려 줍니다. git이 없어도 됩니다.

디스크에 자리가 모자라거나 해서 복사하지 못하면, 계획은 그대로 시작하고 되돌리기를 쓸 수 없다고 알려 줍니다.
[무엇을 복사해 두는지](./docs/reference_ko-KR.md#결과가-마음에-들지-않을-때)

### 어디까지 왔는지 보입니다

첫 세션부터 입력 칸 위에 카드가 있습니다. 지금 단계, 돌아가는 도구, 다음 줄, 컨텍스트가 얼마나 찼는지, 브랜치가 나옵니다. 나를 기다리는 일이
있으면 호박색이 되고, 계획이 끝나면 초록색이 됩니다.

<p align="center"><img src="./docs/assets/card-states.webp" width="820" alt="같은 계획의 카드 세 장. WORK는 다음이 2번 줄이고 에이전트가 생각하는 중입니다. YOUR TURN은 한 단계가 lit approve x나 lit deny를 기다립니다. DONE은 세 줄이 모두 끝났습니다." /></p>

입력 칸 아래 상태 줄에는 모델, 컨텍스트, git이 나오고, Claude 구독을 쓴다면 사용 한도도 나옵니다. 카드에 있는 LIT 표시의 양 끝이 각져 보이면 그
터미널에서 `npx @litfamily/litpi@latest install --yes --round-ends round`를 실행하세요. 그 뒤에 네모 상자가 보이면 `round` 대신 `square`를
쓰면 됩니다. [카드와 상태 줄 읽는 법](./docs/reference_ko-KR.md#카드와-상태-줄)

### 오늘 멈추고 내일 이어 갑니다

멈추기 전에 `lit handoff`를 치세요. 에이전트가 결정한 것과 다음 할 일을 `HANDOFF.md`에 적습니다. 다음 세션은 이 메모가 있다는 것을 알고 시작하고,
이어서 하자고 하면 읽습니다. 흐름을 놓쳤다면 `lit now`를 치세요.

대화가 길어졌을 때 에이전트가 이 메모를 알아서 쓰게 할 수도 있습니다. 이 자동 인계 메모는 처음에는 꺼져 있고, 설치할 때 비율을 고르거나
`lit handoff auto on 40`을 치면 켜집니다.

## pi와 oh-my-pi에서 다른 점

패키지 하나를 두 프로그램에서 같이 씁니다. 쓰는 말, 계획, 대기 목록, 되돌리기, 카드는 똑같습니다. 다른 점은 이렇습니다.

- **도우미.** 큰 변경을 검토할 때처럼 일이 많을 때 나눠 맡는 에이전트입니다. oh-my-pi에는 원래 있습니다. pi에는 없어서 LitPi가 `task` 도구를 더해 주고,
  이미 쓰는 `task` 도구가 있으면 그대로 둡니다.
- **도우미의 모델.** 설치할 때 고른 모델을 pi에서는 모든 도우미가 씁니다. oh-my-pi에서는 LitPi의 리뷰 도우미만 씁니다.
- **보호 장치가 읽는 것.** oh-my-pi에는 도구가 더 많아서 코드 셀, `commit` 도우미, 디버거, 이름 바꾸기, 웹페이지 클릭까지 읽습니다.
- **Tern 터미널.** oh-my-pi는 카드를 Tern의 자체 요소로, Tern에서 고른 글꼴로 그립니다. pi의 카드는 다른 터미널에서와 똑같이 나옵니다.

## 이런 일도 합니다

- **계획의 약한 곳 찾기.** `lit crucible plans/<이름>.md`는 계획이 어디서 틀어지기 쉬운지 시작하기 전에 알려 줍니다.
- **흐릿한 생각을 또렷하게 하기.** `lit interview <생각>`은 목표가 분명해질 때까지 질문합니다.
- **고장의 원인 찾기.** `lit debug <증상>`은 원인부터 찾고 그다음에 고칩니다.
- **더 쉬운 말로 답하기.** `lit style eli5`를 치면 `lit style off`를 칠 때까지 짧고 쉽게 답합니다.

### 확장

추가 스킬 17개가 발표 자료, 워드와 엑셀 파일, 그림, 웹페이지, 영상, 3D 장면을 만듭니다.
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에서 가져옵니다. 발표 자료를 부탁하면 에이전트가 무엇을 어디에 넣을지 먼저
말하고, 그러라고 답하면 스킬을 넣은 뒤 발표 자료를 만듭니다. 직접 넣어도 됩니다.

```bash
npx @litfamily/litpi@latest extensions list                   # 스킬 17개와 지금 있는 것
npx @litfamily/litpi@latest extensions install lit-docx       # 하나만
npx @litfamily/litpi@latest extensions install --all --yes    # 전부, 약 40 MB
```

3D 장면을 렌더링하려면 Blender가 필요하고, Blender는 직접 설치해야 합니다.
[스킬이 들어가는 곳, 업데이트, 제거](./docs/reference_ko-KR.md#추가-스킬)

### Tern 터미널을 쓴다면

[Tern](https://docs.stencil.so/tern)은 사이드바가 있는 터미널입니다. LitPi는 이 사이드바에 pi와 oh-my-pi 대화를 늘어놓고, 대화마다 지금 단계나
나에게 묻는 질문을 보여 줄 수 있습니다. 나를 기다리는 대화가 맨 위에 오고, 누르면 그 대화로 갑니다. 설치할 때 넣을지 묻고, 나중에 넣어도 됩니다.

```bash
npx @litfamily/litpi@latest tern install
```

<p align="center"><img src="./docs/assets/tern-list.webp" width="820" alt="대화 세 개가 열린 Tern 창. 사이드바의 목록에는 어느 사진을 먼저 둘지 묻는 pi 대화, 끝난 oh-my-pi 대화, 계획의 6단계 중 3단계를 마친 지금의 oh-my-pi 대화가 있습니다. 열린 대화에는 LitPi의 카드와 상태 줄이 보입니다." /><br /><sub>Tern에서 연 대화 세 개. 답은 같은 컴퓨터에서 도는 대역 모델이 냅니다.</sub></p>

`tern uninstall`로 다시 뺍니다. [목록 자세히](./docs/reference_ko-KR.md#tern-사이드바의-목록)

## 알아 둘 한계

- **에이전트는 여전히 틀릴 수 있습니다.** 모델은 내가 고른 그대로이고, 답의 수준도 그 모델의 수준입니다. 결과를 쓰기 전에 읽어 보세요.
- **보호 장치는 샌드박스가 아닙니다.** 명령과 스크립트를 읽고 판단하며, 좋은 뜻으로 일하는 에이전트의 실수를 막으려고 만들었습니다. 하는 일을 일부러
  숨긴 프로그램은 빠져나갈 수 있습니다. [무엇을 읽는지](./docs/reference_ko-KR.md#보호-장치가-읽는-것) ·
  [빠져나가는 길을 찾았다면](./SECURITY.md)
- **되돌리기는 이 컴퓨터까지입니다.** 파일은 되돌아가지만 커밋은 남고, 이미 나간 push도 그대로입니다. 비밀번호나 키가 든 파일, 50MB가 넘는 파일,
  몇몇 큰 폴더는 복사해 두지 않습니다.
- **토큰을 씁니다.** 에이전트가 계획서와 안내서를 읽고, 큰 변경을 검토하는 도우미는 저마다 세션 하나씩을 씁니다.
- **macOS에서 확인했습니다.** pi 1.12.0과 oh-my-pi 19.8.16으로 확인했습니다. 윈도우에서는 Git for Windows의 bash가 필요하고, 아직 전체를 확인하지는
  못했습니다.

## 점검, 업데이트, 제거

```bash
npx @litfamily/litpi@latest doctor      # 모두 제자리에 있나?
npx @litfamily/litpi@latest update      # 새 버전으로 바꾸기
npx @litfamily/litpi@latest uninstall   # pi와 oh-my-pi에서 빼기
```

LitPi는 스스로 업데이트하지 않습니다. 업데이트한 뒤에는 프로그램을 끝내고 다시 켜세요. `uninstall`은 Tern에 넣은 목록도 뺍니다. 계획서, `~/.litpi`
폴더, 추가한 스킬은 남고, 무엇이 남았는지 알려 줍니다.

딸려 오는 패키지와 설치 스크립트가 없고, LitPi가 스스로 어딘가로 보내는 것도 없습니다. `install`과 `update`는 패키지를 npm에서 받습니다. 아이콘
글꼴이 없는 리눅스에서는 [글꼴 하나를 GitHub에서](./docs/reference_ko-KR.md#둥근-끝) 따로 묻지 않고 받는데, 실행하기 전에 보여 주는 명령 목록에
나옵니다.

## 더 알아보기

| 문서 | 내용 |
| --- | --- |
| [설치](./docs/reference_ko-KR.md#설치) | 설치할 때 묻는 질문 전부와, 묻지 않고 정하는 옵션 |
| [쓸 수 있는 말](./docs/reference_ko-KR.md#쓸-수-있는-말) | `lit` 뒤에 쓰는 말마다 하는 일 |
| [돌아가는 계획](./docs/reference_ko-KR.md#돌아가는-계획) | 무엇이 기다리는지, 보호 장치가 무엇을 읽는지, `lit undo` |
| [카드와 상태 줄](./docs/reference_ko-KR.md#카드와-상태-줄) | 칸마다 뜻하는 것과 설정, Tern |
| [바뀐 내역](./CHANGELOG.md) | 버전마다 달라진 점 |

## LitFamily

LitPi는 코딩 에이전트를 위한 추가 기능 모음인 LitFamily에 속합니다. 저마다 따로 움직이니 쓰는 것만 설치하면 됩니다.
[LitFamily 페이지](https://github.com/wjgoarxiv/litfamily)에서 나란히 볼 수 있습니다.

원하지 않던 push를 LitPi가 붙잡아 줬다면, GitHub 스타 하나가 다른 사람이 이 프로젝트를 찾는 데 도움이 됩니다.

LitPi는 독립 프로젝트입니다. pi나 oh-my-pi를 만든 사람들이 만들거나 보증한 것이 아닙니다. [MIT 라이선스](./LICENSE)로 배포하고, 이름과 로고는
[상표 안내](./TRADEMARK.md)를 따릅니다.

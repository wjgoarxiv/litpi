# LitPi

LitPi는 [pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent)와
[oh-my-pi](https://www.npmjs.com/package/@oh-my-pi/pi-coding-agent)에 더해 쓰는 확장입니다. 에이전트가 계획서를 보고 끝까지
스스로 일하게 하고, 허락이 필요한 단계는 붙잡아 둡니다.

[English](./README.md)

열 단계쯤 걸리는 일을 에이전트에게 맡겼다고 해 봅시다. 세 단계를 하고는 계속할지 묻습니다. 그러라고 하고 잠시 자리를 비웠더니,
이번에는 덜 끝난 브랜치를 push까지 해 놓았습니다.

LitPi를 쓰면 `lit plan` 뒤에 할 일을 적습니다. 에이전트가 단계를 파일에 적고, 단계마다 됐는지 안 됐는지 가릴 확인 방법을
붙입니다. 읽어 보고 `lit start work`를 치면 그때부터 한 단계씩 하고, 확인을 통과한 단계에 표시를 합니다. push나 배포를 할
차례가 오면 그 명령은 목록에서 기다리고 나머지 단계는 계속됩니다. 목록은 마지막에 보여 줍니다.

## 설치

Node.js 22.19 이상, git, bash, 그리고 모델에 로그인된 pi나 oh-my-pi가 필요합니다. macOS에서 pi 1.11.0과 oh-my-pi 19.8.10으로
확인했습니다.

아직 npm에 올리지 않아서 폴더에서 바로 넣습니다. 이 저장소를 `/path/to/litpi`에 받아 두었다면 이렇게 합니다.

```bash
pi install /path/to/litpi
```

oh-my-pi에서는 이렇게 합니다.

```bash
omp plugin install /path/to/litpi
```

프로그램을 다시 켜고 `lit doctor`를 쳐 보세요. LitPi에 필요한 것을 하나씩 살피고, 없는 것을 알려 줍니다. 프로그램이 아예 켜지지
않으면 터미널에서 `node /path/to/litpi/bin/litpi.mjs doctor`를 실행해도 같은 답이 나옵니다.

## 첫 계획

프로젝트 폴더에서 pi나 oh-my-pi를 열고 이렇게 칩니다.

```text
lit plan export 명령에 --json 옵션을 넣고 테스트도 써 줘
```

`plans/`에 계획서가 생깁니다. 마음대로 고친 다음 시작합니다.

```text
lit start work
```

화면 맨 아래 줄에 어디까지 왔는지 나옵니다.

```text
LitPi: json-flag 2/3 | now 3. Describe the flag in the README | lit start work | context 41%
```

할 수 없는 단계에는 까닭을 적어 두고 다음 단계로 넘어갑니다. 한 차례가 다 지나도록 계획서에 바뀐 것이 없으면 LitPi가 일을
멈춥니다. 같은 자리를 맴돌지 않게 하려는 것입니다. `lit resume`을 치면 이어서 합니다.

## 허락을 기다리는 단계

계획이 도는 동안 LitPi는 명령을 실행하기 전에 먼저 읽습니다.

- 파일 고치기, 테스트 실행, git 기록 보기 같은 보통 일은 그대로 지나갑니다.
- push, 배포, 태그, 계획서에 미리 적지 않은 커밋, 프로젝트와 임시 폴더 밖의 파일 삭제, pi나 oh-my-pi를 또
  띄우는 일은 허락을 기다립니다.
- 비밀번호나 키가 든 파일, pi와 oh-my-pi의 설정은 막습니다.

| 치는 말 | 일어나는 일 |
| --- | --- |
| `lit approve` | 기다리는 단계를 실행합니다. `[x]` 표시가 붙은 것은 남겨 둡니다 |
| `lit approve x` | push처럼 `[x]` 표시가 붙은 것까지 모두 실행합니다 |
| `lit deny` | 기다리는 단계를 버리고, 에이전트는 그것 없이 계속합니다 |
| `lit approve x 2`, `lit deny 2` | 2번 단계 하나만 그렇게 합니다 |
| `lit skip-row 4` | 계획에서 한 줄을 건너뜁니다 |
| `lit pause`, `lit resume` | 잠시 멈추고, 다시 이어서 합니다 |
| `lit cancel` | 일을 끝내고 보호 장치를 끕니다 |

허락한 단계는 뒤에서 한 번만 실행하고, 끝나면 에이전트가 이어서 일합니다. 목록을 본 뒤에 그 단계가 쓰는 스크립트가
바뀌었으면 다시 허락을 기다립니다. 이 대답은 프로그램 안에서 직접 친 것만 받아들입니다.

이 보호 장치는 명령을 읽어서 판단합니다. 좋은 뜻으로 일하는 에이전트의 실수를 막는 안전망이라서, 하는 일을 일부러 숨긴
프로그램은 빠져나갈 수 있습니다. 다른 에이전트 프로그램은 띄우는 명령만 보고, 그 안에서 하는 일은 보지 못합니다.
도는 계획이 없으면 아무 일도 하지 않고, 직접 친 명령은 붙잡지 않습니다.

## 다른 말들

`lit fix the date bug in src/dates.js`처럼 `lit` 뒤에 할 일을 쓰면 한 가지를 만들거나 고칩니다. 실패하는 테스트를 먼저 쓰고,
고치고, 됐다는 증거를 보여 줍니다. 아래 말들은 저마다 맡은 일이 있습니다.

| 하고 싶은 일 | 치는 말 |
| --- | --- |
| 흐릿한 생각을 또렷하게 하기 | `lit interview <생각>` |
| 계획이 어디서 틀어질지 찾기 | `lit crucible plans/<이름>.md` |
| 바뀐 코드를 다섯 방향에서 검토받기 | `lit review` |
| 고장의 원인 찾기 | `lit debug <증상>` |
| 출처가 달린 답 얻기 | `lit research <질문>` |
| 오늘은 여기까지 하고 메모 남기기 | `lit handoff` |
| 어디까지 했는지 보기 | `lit recap` |

전체 목록은 `lit help`에 있습니다. `lit` 없이 쓴 말은 평소처럼 처리됩니다. 그 말이 위의 일 가운데 하나와 잘 맞으면 LitPi가
에이전트에게 알맞은 안내서를 한 세션에 한 번만 알려 줍니다.

두 프로그램의 가장 큰 차이는 oh-my-pi에만 있는 도우미입니다. oh-my-pi에서 `lit review`를 하면 200줄쯤 되거나 더 큰 변경은
도우미 다섯이 나란히 살핍니다. 그보다 작은 변경과 pi에서 하는 검토는 에이전트가 다섯 방향을 차례로 살핍니다.

발표 자료, 워드와 엑셀 파일, 그림, 영상은 따로 모아 둔
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)에서 가져옵니다. 이런 것을 부탁하면 에이전트가 무엇을 어디에
넣을지 먼저 말하고, 그러라고 답한 뒤에만 `~/.agents/skills`에 넣습니다.

## LitPi가 쓰는 곳

- 프로젝트 안의 `plans/`와 `HANDOFF.md`. 계획이나 메모를 부탁했을 때 씁니다.
- `~/.litpi`. 도는 계획의 상태를 프로젝트 밖에 적어 둡니다.

딸려 오는 패키지와 설치 스크립트가 없고, LitPi가 스스로 어딘가로 보내는 것도 없습니다.

## 지우기

```bash
pi remove /path/to/litpi
omp plugin uninstall @litfamily/litpi
```

열린 계획의 상태도 필요 없으면 `~/.litpi`를 지우세요.

## 라이선스

[MIT](./LICENSE)

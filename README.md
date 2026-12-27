# Selah Presenter

교회 예배용 자막·미디어 송출 프로그램입니다. ProPresenter를 쓰던 분이 따로 배우지 않고 바로 쓸 수 있도록 화면 배치, 단축키, 작업 순서를 비슷하게 만들었습니다.

> ProPresenter는 Renewed Vision의 상표입니다. 이 프로그램은 Renewed Vision과 관계가 없습니다.

## 설치

**Windows 10/11 (64비트)** — [배포 페이지](https://github.com/ArronKang/selah-presenter/releases/latest)에서 `Selah-Presenter-Setup-…exe`를 받아 실행합니다.
코드 서명 인증서가 없어 "Windows의 PC 보호" 창이 뜰 수 있습니다. **추가 정보 → 실행**을 누르면 됩니다. Windows 11의 스마트 앱 컨트롤이 켜져 있으면 설치할 수 없습니다.

**macOS** — 배포 페이지에서 `mac-arm64.dmg`(M1 이후) 또는 `mac-x64.dmg`(인텔)를 받아 앱을 응용 프로그램 폴더로 옮깁니다.
처음 열 때 막히면 **시스템 설정 → 개인정보 보호 및 보안**의 아래쪽에서 **확인 없이 열기**를 누릅니다.

## 처음 켰을 때

1. 두 번째 모니터(프로젝터)를 연결하고 **확장 모드**로 둡니다.
2. 위쪽의 **청중 화면**을 켜면 두 번째 모니터에 전체화면으로 나갑니다.
3. 다른 모니터로 나가거나 해상도를 바꾸려면 **설정 → 화면**에서 고릅니다. 모니터가 한 대뿐이면 창으로 띄울 수도 있습니다.
4. **설정 → 가져오기**에서 기존 ProPresenter 곡(.pro, .pro6, .proBundle)이나 PPTX, PDF, 텍스트 가사를 불러옵니다. 재생목록 파일은 가져오지 않습니다.

## 자주 쓰는 키

| 키 | 동작 |
|---|---|
| Space · → / ← | 다음 / 이전 슬라이드 |
| A, B, C, S … | 그 그룹으로 바로 이동 |
| F1 / F2 | 전체 지우기 / 자막만 지우기 |
| Ctrl+1 / Ctrl+2 | 청중 화면 / 스테이지 화면 켜고 끄기 |
| Ctrl+Shift+1 / 2 / 3 | 쇼 / 편집 / 리플로우 |
| Ctrl+B | 성경 |
| Ctrl+F | 검색(초성 가능) |
| Ctrl+/ | 전체 단축키 보기 |

모두 **설정 → 단축키**에서 바꿀 수 있습니다. Mac에서는 Ctrl 대신 ⌘입니다.

## 성경

개역한글, KJV, ASV 전문이 들어 있어 인터넷 없이 씁니다. `요 3:16`, `시 23`, `롬8:28-30`처럼 쓰거나 본문 낱말로 찾습니다.
개역개정·새번역은 저작권 때문에 넣지 않았습니다. 이용 허락을 받은 본문 파일이 있으면 **설정 → 성경**에서 추가할 수 있습니다.

## 저장과 백업

고칠 때마다 자동으로 저장하고, 하루에 한 번 백업을 만들어 최근 30개를 보관합니다.
위치는 Windows `%APPDATA%\Selah Presenter\library`, macOS `~/Library/Application Support/Selah Presenter/library`입니다. 프로그램을 지워도 이 폴더는 남습니다.

## 업데이트

새 버전이 나오면 프로그램이 뒤에서 받아 두고 알려 줍니다. 프로그램을 끄거나 **상태 → 다시 시작해서 바꾸기**를 누르면 바뀌며, 곡과 재생목록은 그대로 남습니다. 송출 중에는 확인하거나 알리지 않습니다. 문제가 있으면 **설정 → 업데이트**에서 이전 버전으로 되돌립니다.
macOS에서는 새 버전을 알려 주기만 하므로 직접 내려받아 바꿔야 합니다.

새 버전 내보내기: `package.json`의 `version`과 `CHANGELOG.md`를 고쳐 `main`에 올리면 GitHub Actions가 만들고 시험한 뒤 배포합니다.

## 개발

Node.js 22 이상이 필요합니다.

```bash
npm install
npm run dev:app        # 앱을 개발 모드로 실행
npm test               # 단위 테스트
npm run test:e2e       # 실제 앱을 띄우는 테스트(모니터 2대 필요)
npm run dist:win       # Windows 설치 파일 → release/
npm run dist:mac       # macOS 앱(Mac에서 실행) → release/
```

| 폴더 | 내용 |
|---|---|
| `electron/` | 창·모니터 관리, 저장, OBS와 리모컨용 서버 |
| `src/model`, `src/lib` | 문서 구조, 성경·파일 가져오기 |
| `src/store` | 편집 상태, 송출 엔진 |
| `src/render`, `src/output` | 모든 화면이 함께 쓰는 출력 렌더러 |
| `src/views`, `src/ui` | 조작 화면 |
| `src/remote` | 휴대폰 리모컨 |
| `docs/기획서.md` | 기획 문서 |

## 포함된 자료

개역한글(보호기간 만료), KJV·ASV(퍼블릭 도메인), 보호기간이 지난 찬송, 직접 만든 배경 영상과 오디오, OFL 라이선스 글꼴만 들어 있습니다.
예배에서 부르는 다른 곡의 가사는 교회가 이용 허락(CCLI, CCK 등)을 확인해야 합니다.

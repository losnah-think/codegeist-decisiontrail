# 12월 19일 제출 준비 현황

**12월 19일 Devpost 제출 완료, 마감(12월 23일 05:00) 전까지 수정 가능**

| 항목 | 상태 |
| --- | --- |
| 운영(production) 배포 | 2.0.0 배포 완료, Runs on Atlassian 대상 판정 |
| 설치 링크 | 개발자 콘솔 「Sharing with anyone」 켬, Confluence 설치 + Jira 연결 링크를 Devpost 추가 정보에 입력 |
| 공유 정보 | 소속 Independent developer, 지원 연락처 Devpost 프로필, 처리방침 `PRIVACY.md`, 개인정보 보관 Yes |
| GitHub 저장소 | 공개 전환, 기존 커밋 2건의 회사명·AI 표기 정리 후 강제 푸시 (원본: 로컬 `refs/backup/pre-public-20261219/*`) |
| Devpost 제출 | 제출 완료 https://devpost.com/software/decisiontrail-01qhwa, 카테고리 Apps for Software Teams, 보너스 Best app with Atlassian MCP |
| 시연 영상 | https://youtu.be/023z-qyELZE (공개, 2분 6초, 채널 choi Thor), 제작 스크립트 `_workspace/video/build.py`(저장소 제외) |
| 데모 사이트 | 자동 감지 시연용 합성 회의록 「Mobile release review, 18 Dec」 추가, DT-007 수락 |

- 개발 환경 설치(one-atlas-poym)는 그대로 유지, 운영 링크는 심사위원 사이트용
- 개인정보 보고: 주 1회 예약 트리거(`dt-privacy-report`)가 저장된 계정 ID를 90건씩 보고하고, 닫힌 계정은 ID를 "unknown"으로 바꾸고 본인이 쓴 메모 삭제 (`src/privacy`)
  - 권한 `report:personal-data` 필요(없으면 401), 추가로 주 버전 상승, 기존 설치는 업그레이드 승인 필요
  - 12월 19일 데모 사이트 설치 4 버전 업그레이드 후 실제 보고 성공 확인(개발 환경 저장소 `privacy:lastReportAt` 기록, 이후 오류 로그 없음)
  - 실패한 묶음이 있어도 나머지 묶음과 삭제는 진행, 호출 제한(429)은 Retry-After만큼 기다려 1회 재시도, 마지막 보고 6일 이내 실행은 건너뜀, 함수 제한 시간 900초
  - 남은 한계: 읽고 쓰는 사이 경합(다음 주 실행에서 보정), 페이지에서 가져온 결정자 이름은 계정과 연결되지 않아 보고 대상 아님

# 12월 16일 아침 인계

**기능 5개(N1–N5) 구현과 로컬 시험 완료, 12월 16일 아침 앱 등록·배포·데모 사이트 설치 완료**

- 12월 16일 진행: Developer Space 「DecisionTrail」 생성, 앱 등록(Forge 약관 동의), `forge lint` 통과, 개발 환경 2.0.0 배포, one-atlas-poym.atlassian.net Confluence·Jira 설치
- 프로젝트 위치 변경: macOS 문서 폴더 보호로 node 접근이 막혀 `~/dev/codegeist-decisiontrail`로 이동
- 배포 시 Forge 판정: Runs on Atlassian 프로그램 대상

## 01  밤사이 완료

| 노드 | 결과 | 모델·루프 |
| --- | --- | --- |
| N0 공유 계약 | 타입·저장·LLM·ADF 변환·근거 검증·권한 확인 공용 코드, manifest, 디자인 토큰, 로컬 미리보기 | 본 세션 (Opus), 1회 |
| N1 결정 추출 | Confluence 「Find decisions」 모달, 근거 문단 검증, 대체 후보 제안, 서버 재검증 후 저장 | Opus high, 1회 |
| N2 결정 대장 | 발자국 길 목록, 상세(근거·대안·대체 사슬·이력), 상태 변경 | Sonnet medium, 1회 |
| N3 충돌 감지 | Jira 생성·수정 트리거, 작업 패널 경고, Acknowledge·Propose a change | Opus high, 1회(테스트 타입 오류 1건 자체 수정) |
| N4 Rovo·MCP | Trail Guide 에이전트, 검색·조회·계획 점검 도구 3개, MCP 연결 안내, 코딩 에이전트용 SKILL.md | Opus high, 1회 |
| N5 시연 데이터 | Orbit 팀 합성 회의록 6건·Jira 작업 4건, 중복 생성 방지 스크립트 | Sonnet medium, 1회 |
| N8 제출 문서 | Devpost 소개, 시연 영상 대본, 심사위원 설치 안내 초안 (`docs/submission/`, 영어) | 본 세션 |

- 본 세션 보완: 패널 재방문 시 이전 응답 유지, 보이지 않는 결정 개수 노출 차단, 미리보기에서 Forge bridge 미로드, 대문자 라벨·색 띠 제거

## 02  검증 결과

| 명령 | 결과 |
| --- | --- |
| `npm run typecheck` | 통과 |
| `npx vitest run` | 51건 통과 |
| `npm --prefix ui test` | 15건 통과 |
| `npm --prefix ui run build` | 통과, 시험용 합성 데이터 배포 묶음 미포함 확인 |
| `node --test 'scripts/seed/*.test.mjs'` | 11건 통과 |
| 화면 점검 (로컬 미리보기) | 결정 대장·추출 모달·Jira 패널, 밝음·어두움, 420px 폭 확인 |
| 보안 검토 (N7) | 지적 11건 중 10건 조치, 1건 (안), 아래 05절 |

## 03  아침 승인·직접 할 일 (순서대로)

| 순서 | 할 일 | 수행 | 이유 |
| --- | --- | --- | --- |
| 1 | Developer Space 만들기 (developer.atlassian.com > Developer Console) | 본인 | 결제 관리자 지정·결제 동의 단계 포함 가능 |
| 2 | `scripts/forge.sh register` 실행, Forge 약관 동의 | 본인 또는 승인 시 대행 | 앱 ID 발급, 약관 동의는 본인 결정 |
| 3 | `forge lint` → 개발 환경 배포 → 데모 사이트 설치(Confluence 다음 Jira) | 승인 후 대행 | 1·2 완료 필요 |
| 4 | 시연 데이터용 일반 API 토큰 생성, 키체인 `atlassian-seed` 등록 | 본인 | Forge 전용 토큰은 사이트 REST 호출 불가 |
| 5 | 데모 사이트 관리 설정에서 DecisionTrail 외부 MCP 노출 켜기 | 승인 후 대행 | 관리 설정 변경 |
| 6 | 앱 아이콘(임시 발자국 그림) 확정 | 본인 결정 | 로고 성격 자산 |
| 7 | 커밋 승인, GitHub 저장소 공개 여부 | 본인 결정 | 아직 커밋 0건 |
| 8 | Marketplace 보너스 진행 여부 | 본인 결정 | 아래 ※ |

※ Confluence와 Jira를 함께 쓰는 다중 앱 Forge 앱은 Marketplace에 유료 앱으로만 등록 가능 (무료 등록 미지원), 유료 등록은 파트너 계정·정산 정보 필요, 보너스는 1개만 수상 가능해 Rovo·MCP 보너스 집중 (안)

## 04  실제 사이트 확인 (12월 16일, one-atlas-poym.atlassian.net)

| 시나리오 | 결과 |
| --- | --- |
| 결정 대장 전역 페이지 | 빈 상태 표시 후 결정 저장 시 목록 표시 |
| Find decisions (실제 Forge LLM) | 「Checkout architecture review, 3 Nov」에서 결정 1건, 근거 문단 17 인용, 이유·기각 대안(MongoDB)·주제·결정자 추출 |
| 저장 | 서버 원문 재검증 후 DT-001 저장 |
| Jira 충돌 경고 | ORB-1 「Move order storage to MongoDB…」에 DT-001 충돌 97%, 기각 대안 문구·근거 인용 표시 |
| 다중 앱 권한 확인 | Jira 패널에서 Confluence 페이지 권한 확인 호출 정상 |
| Trail Guide (Rovo) | 「Why did we choose PostgreSQL for order data?」에 DT-001·원문 인용·이유 답변, Rovo action의 `asUser` 정상 |
| 시연 데이터 | 스페이스 ORBIT, 프로젝트 ORB, 회의록 6건, 작업 4건 생성 (`scripts/seed`) |

- 확인 중 발견·조치: 결정보다 먼저 만든 작업의 빈 보고서 재사용 → 결정 변경 시 보고서 재생성, 기각 대안 이름 부분 일치 → 이름 첫 단어 일치 허용 (시험 53건 통과 후 재배포)
- 미확인: 외부 MCP 클라이언트(Claude Code) 연결 (사이트 관리 설정에서 외부 노출 켜기 필요, 승인 대기), 운영 환경 배포

## 05  보안 검토 결과 (Opus high, 읽기 전용 검토 후 본 세션 조치)

| ID | 등급 | 지적 | 조치 |
| --- | --- | --- | --- |
| H1 | 높음 | 추출 확정 시 볼 수 없는 결정을 대체 처리 가능 | 대체 대상 권한 확인 추가, 숨김·없음 동일 오류 문구, 회귀 시험 추가 |
| H2 | 높음 | 추출 프롬프트에 볼 수 없는 결정 포함, 모델 자유 문장으로 노출 가능 | 볼 수 있는 결정만 전달, 회귀 시험 추가 |
| M1 | 중간 | Jira 패널의 공유 보고서에 모델이 쓴 이유 문장 표시 | 모델 문장 대신 저장된 결정 문장·기각 대안 표시 |
| M2 | 중간 | 결정 번호 동시 발급 시 덮어쓰기 | 이미 있는 번호 건너뛰기 (동시 확정 경합은 남음, 코드 주석) |
| M3 | 중간 | 큰 페이지·반복 재검사·전체 작업 이벤트로 비용 증가 | 페이지 6만 자·결정 150건 상한, 1분 내 재검사는 저장 결과 재사용, 트리거 `ignoreSelf` |
| L1 | 낮음 | 상태 변경 메모 길이·이력 무제한 | 메모 1,000자, 이력 최근 100건 |
| L2 | 낮음 | 권한 확인 오류로 결정 존재 추정 가능 | 결정 대장은 "Decision not found"로 통일, Rovo 도구는 동의 안내 문구 유지 (안) |
| L3 | 낮음 | Rovo·MCP 응답에 볼 수 없는 관련 결정 ID·Jira 연결 포함 | 보이는 관련 결정만, 연결·이력 제외 |
| L4 | 낮음 | 오류 로그에 모델·작업 문장 포함 가능 | 오류 유형만 기록 |
| I1 | 참고 | 데이터 구분 태그 우회 | 반복 제거·대소문자 무시, 시험 추가 |
| I2 | 참고 | 토큰 저장 스크립트 인자 주입 | 토큰·이메일 형식 검사 |

- 남은 위험: 결정 상태 변경은 페이지를 볼 수 있는 누구나 가능 (MVP 범위, 권한 역할은 후속), 정적 분석 도구(FSRT 등) 미실행

## 06  V9 보안 재검토 (1.0 추가 코드, Opus)

**1.0 추가 코드 재검토 결과 중간 3건 조치, 높음 0건, 시험 155건 통과(기존 143건 + 12건)**

| ID | 등급 | 파일 | 지적 | 조치 | 상태 |
| --- | --- | --- | --- | --- | --- |
| V9-M1 | 중간 | `src/register/index.ts`, `src/extract/index.ts`, `src/inbox/index.ts` | 결정 상태 변경·수정·대체, 받은 편지함 확정·무시를 페이지 보기 권한만으로 허용, 공개 페이지 열람자가 Jira 경고·Rovo 답변 기준을 바꾸거나 제안을 영구 삭제 가능 | 원본 페이지 편집 권한 확인 추가(`/wiki/api/v2/pages/{id}/operations`의 `update`, 오류 시 차단), 대체는 양쪽 페이지 모두 확인 | 완료 |
| V9-M2 | 중간 | `src/register/index.ts`, `src/conflict/index.ts` | 결정 대장 응답과 `conflict.respond` 응답에 다른 Jira 작업의 메모(최대 500자) 포함, 매크로의 제외 처리는 같은 해석기의 `register.get` 호출로 우회 가능 | 결정 대장 응답에서 연결 메모 제외, 응답 기록은 현재 작업 연결만 반환 | 완료 |
| V9-M3 | 중간 | `src/conflict/index.ts`, `src/inbox/index.ts`, `src/shared/store.ts` | 작업 수정마다 모델 호출(상한 없음), 페이지 대량 생성 시 페이지마다 모델 호출, 응답 기록이 `updatedAt`을 바꿔 저장 보고서 전부 무효화 | 백그라운드 모델 호출 사이트 전체 하루 300건 상한(초과 시 건너뜀, 기존 제안 유지), 응답 기록 시 `updatedAt` 유지 | 완료 |
| V9-L1 | 낮음 | `src/shared/llm.ts` | 데이터 구분 태그 제거가 `</page >`, `< /page>` 같은 변형 미처리 | 공백·속성 포함 변형까지 제거, 시험 추가 | 완료 |
| V9-L2 | 낮음 | `src/register/index.ts`, `src/conflict/index.ts`, `src/extract/index.ts` | 결정 ID 형식 검사 없이 저장소 키 조회 | `DT-000` 형식만 조회 | 완료 |
| V9-L3 | 낮음 | `src/register/index.ts` | 결정 대장 응답의 `supersedes`·`supersededBy`·이력 메모에 볼 수 없는 결정 ID 포함 가능(ID만, 내용 없음) | 미조치, 후속 검토 | 남음 |
| V9-L4 | 낮음 | `manifest.yml` | `dt-page-trigger`에 `filter.ignoreSelf` 없음(코드에서 `selfGenerated` 확인, 앱 쓰기 권한 없음) | 조치 불필요: `ignoreSelf`는 현재 Jira 이벤트만 지원(Forge 비용 최적화 문서), 코드의 `selfGenerated` 확인 유지 | 종결 |
| V9-L5 | 낮음 | `src/register/index.ts` | 결정 대장 응답에 볼 수 없는 Jira 작업 키·결과 표시(메모는 V9-M2로 제외) | 미조치, Jira 일괄 조회(`/rest/api/3/issue/bulkfetch`) 필터 후속 검토 | 남음 |
| V9-I1 | 참고 | `src/settings/index.ts` | 관리자 확인(`moduleKey` + `administer/application`), 입력 검사, 알 수 없는 필드 거부 | 이상 없음 | 확인 |
| V9-I2 | 참고 | `src/inbox/index.ts`, `src/shared/access.ts` | 앱 권한으로 읽은 제안은 목록·개수·확정·무시 모두 사용자 보기 권한으로 거름, 확인 실패 시 차단 | 이상 없음 | 확인 |
| V9-I3 | 참고 | 전체 | 저장 값 읽기-쓰기 경합(받은 편지함, 응답 기록, 하루 상한) | 비용 상한은 소폭 초과 허용, 코드 주석 | 확인 |

- 바뀐 동작: 결정 기록·변경·무시는 원본 페이지 편집자만 가능, 열람자는 조회만 가능
- UI 후속: 편집 권한 없는 사용자에게 변경 버튼 노출 중, 오류 문구 "Only people who can edit the source page can change its decisions" 표시
- 미확인: 실제 사이트의 `operations` 응답 형식(공식 API 명세 기준 구현), 정적 분석 도구(FSRT·OpenGrep) 미실행(도구 내려받기 승인 필요)
- 실제 사이트 확인: `/wiki/api/v2/pages/{id}/operations` 응답에 `update:page` 포함, V9-M1 편집 권한 확인 형태 일치
- 화면 쪽: 변경 실패 시 대장·받은편지함·추출·수정·대체 화면 모두 오류 문구 표시, 버튼 숨김은 페이지별 추가 호출이 필요해 미적용

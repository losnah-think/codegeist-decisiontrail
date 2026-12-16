# DecisionTrail 작업 그래프 (안)

**공유 계약 1단계 뒤 기능 5개 병렬, 12월 21일 시연 녹화·12월 22일 제출**

## 01  노드

| ID | 작업 | 난이도 | 선행 | 수정 범위 | 검증 기준 |
| --- | --- | --- | --- | --- | --- |
| N0 | 공유 계약: 결정 데이터 형식, 저장 함수, 디자인 토큰, manifest 뼈대 | 상 | - | `src/shared/`, `manifest.yml`, `ui/src/theme/` | `npm test`, `npx tsc --noEmit`, `scripts/forge.sh lint` |
| N1 | 결정 추출·후보 검토 (DT-01, DT-02) | 상 | N0 | `src/extract/`, `ui/src/extract/` | 추출 단위 시험(인용 없는 출력 거부), `npm test` |
| N2 | 결정 대장·상세·수명 주기 화면 (DT-03, DT-04) | 중 | N0 | `ui/src/register/` | `npm --prefix ui test`, 접근성 검사 |
| N3 | 충돌 감지·작업 패널 (DT-05, DT-06) | 상 | N0 | `src/conflict/`, `ui/src/issue-panel/` | 충돌 판정 단위 시험, `npm test` |
| N4 | Rovo 에이전트·MCP 도구 (DT-07, DT-08) | 상 | N0 | `src/agent/`, manifest의 `rovo:*`·`action` 항목 | action 입력 검증 시험, `scripts/forge.sh lint` |
| N5 | 시연 데이터: 합성 회의록·Jira 작업 생성 스크립트 | 중 | N0 | `scripts/seed/` | 스크립트 재실행 시 중복 0건 |
| N6 | 배포·설치·전 구간 확인 | 중 | N1–N5 | 배포 설정 | `scripts/forge.sh deploy`, 시나리오 1–6 화면 확인 |
| N7 | 보안 검토 (권한 필터, 입력 검증, 프롬프트 주입) | 최상 | N6 | 지적 사항 해당 파일 | 검토 지적 0건 또는 조치 완료 |
| N8 | 제출물: 영문 설명, 설치 안내, 영상 대본, Marketplace 등록 자료 | 중 | N6 | `docs/submission/` | 공식 제출 항목 대조표 전부 충족 |

※ 같은 단계(N1–N5)는 수정 범위가 겹치지 않음, `manifest.yml` 변경은 N0에서 모듈 자리를 미리 잡고 N4만 `rovo:*`·`action` 항목 수정

## 02  일정 (KST)

| 날짜 | 노드 |
| --- | --- |
| 12월 15일–16일 | 명세, 경쟁 분석, N0 |
| 12월 17일–19일 | N1–N5 병렬 |
| 12월 20일 | N6, N7 |
| 12월 21일 | 시연 녹화, N8, Marketplace 심사 신청 |
| 12월 22일 | Devpost 제출 (마감 12월 23일 05:00 전) |

## 03  현황 (12월 15일 밤)

| ID | 상태 | 비고 |
| --- | --- | --- |
| N0 | 완료 | 타입 검사·공유 시험 8건 통과, 화면 빌드 통과, `forge lint`는 앱 등록 후 |
| N1–N5 | 완료 | 병렬 서브에이전트 (상: Opus high, 중: Sonnet medium), 각 1회 통과 |
| N6 | 진행 | 12월 16일 Developer Space 생성, 앱 등록·약관 동의, `forge lint` 통과, 개발 환경 2.0.0 배포(Runs on Atlassian 대상 판정), 데모 사이트 Confluence·Jira 설치 완료, 화면 동작 확인 대기 |
| N7 | 완료 | 보안 검토 지적 11건 중 10건 조치, 조치 후 시험 51·15·11건 통과 |
| N8 | 초안 | `docs/submission/` 영문 제출 문서 3종 |

- 데모 사이트: one-atlas-poym.atlassian.net (Forge demo site, Rovo 포함, 2027-03-15 만료)
- 개발 사이트: dev-decisiontrail.atlassian.net (무료 개발 사이트, Rovo 없음)

## 04  2단계: 0.1 → 1.0.0 (안)

**손으로 페이지마다 실행하는 시연용 도구에서, 회의록이 쌓이면 스스로 결정을 모으고 팀이 관리·공유하는 제품으로 전환**

### 1.0 완성 기준 (명령·체크리스트로 판정)

| 구분 | 기준 |
| --- | --- |
| 기능 | 명세 DT-01~DT-10 전부 구현 (현재 후속 2건 포함) + 자동 감지 받은편지함 |
| AI 품질 | 시연 회의록 6건에서 의도한 결정 전부 추출, 비결정(질문·아이디어·할 일) 오추출 0건, 대체 제안 1건(1 Dec → 10 Nov) / Jira 작업 4건 중 충돌 2건 60% 이상, 나머지 2건 60% 미만 |
| 시험 | `npm run check` 통과, 새 분기·검증 로직마다 시험, `forge lint` 0건 |
| 화면 | antislop Delivery Gate 전 항목 PASS 보고, 실제 Atlassian 밝음·어두움·200% 확대 확인 |
| 보안 | 새 기능 보안 재검토 높음·중간 0건 |
| 제출 | 운영 환경 배포, 설치 링크, 영상 5분 미만, Devpost 문서 완성 |

### 노드

| ID | 작업 | 난이도 | 선행 | 수정 범위 | 검증 기준 |
| --- | --- | --- | --- | --- | --- |
| V0 | 계약 확장: 받은편지함 후보·설정·결정 수정 타입, 저장 함수, manifest 모듈 자리(페이지 트리거, 매크로, 설정 화면) | 상 | - | `src/shared/`, `manifest.yml`, `ui/src/api.ts`·`mock/index.ts`·`main.tsx` | 타입 검사, 공유 시험, `forge lint` |
| V1 | 자동 감지 받은편지함: Confluence 페이지 생성·수정 시 감시 스페이스의 회의록만 추출, 검토 대기 목록, 페이지 버전별 1회, 비용 상한 | 상 | V0 | `src/inbox/`, `ui/src/modules/inbox/` | 중복·비감시 스페이스 무시·상한 시험 |
| V2 | 결정 대장 1.0: 결정 수정, 대체 지정 화면, 주제 필터, 정렬, 연결 작업 목록, 받은편지함 탭 진입, 첫 사용 안내 | 중 | V0 | `src/register/`, `ui/src/modules/register/` | 화면 시험(수정·대체·필터), 상태 전이 시험 |
| V3 | 결정 카드 매크로(DT-09): 페이지에 결정 카드 삽입, 대체되면 「Replaced by」 표시 | 중 | V0 | `src/macro/`, `ui/src/modules/macro/` | 설정·표시·숨김 결정 시험 |
| V4 | 설정(DT-10): 감시 스페이스·Jira 프로젝트, 경고 기준, 자동 감지 켜기 | 중 | V0 | `src/settings/`, `ui/src/modules/settings/` | 관리자만 저장 가능 시험, 트리거가 설정을 따르는지 시험 |
| V5 | Jira 1.0: 설정한 프로젝트만 검사, 「Propose a change」로 변경 제안 결정 초안 생성, 응답 이력 표시 | 중 | V0 | `src/conflict/`, `ui/src/modules/issue-panel/` | 프로젝트 필터·초안 생성 시험 |
| V6 | Rovo·MCP 1.0: Claude Code 외부 MCP 실연결(관리 설정 승인 후), 에이전트 프롬프트 실측 조정, SKILL.md 실사용 검증 | 상 | V0 | `src/agent/`, `resources/agent/`, `skills/`, `docs/mcp-setup.md` | 실제 Claude Code에서 도구 3개 호출 성공 |
| V7 | AI 품질 측정: 시연 데이터 전체에 추출·충돌 검사, 위 AI 품질 기준 미달 시 프롬프트 조정 | 상 | V1, V5 | `src/extract/`·`src/conflict/check.ts` 프롬프트, `docs/quality.md` | AI 품질 기준표 전 항목 충족 |
| V8 | 화면 마감: antislop 게이트, 실제 사이트 어두운 테마·확대·키보드 점검, 앱 아이콘 확정 | 중 | V2–V5 | `ui/src/` 스타일 | Delivery Gate PASS 보고 |
| V9 | 보안 재검토 | 최상 | V1–V6 | 지적 해당 파일 | 높음·중간 0건 |
| V10 | 출시: 운영 배포, 설치 링크, 영상, Devpost·Marketplace 자료 | 중 | V7–V9 | `docs/submission/` | 제출 항목 대조표 전부 충족 |

※ V1–V6은 수정 범위가 겹치지 않아 병렬, `manifest.yml`은 V0에서 모듈 자리를 미리 잡고 이후 노드는 수정하지 않음

### 일정 (KST)

| 날짜 | 노드 |
| --- | --- |
| 12월 16일 | V0, V1–V6 착수 |
| 12월 17일–18일 | V1–V6 완료, V7 |
| 12월 19일 | V8, V9 |
| 12월 20일–21일 | V10, 영상 녹화 |
| 12월 22일 | 제출 (마감 12월 23일 05:00 전, 하루 여유) |

### 현황 (12월 16일)

**V0–V5·V7–V9 완료, 개발 환경 3.x 배포와 데모 사이트 재설치 후 실제 사이트에서 새 기능 전부 동작 확인, 남은 노드는 V6(사용자 OAuth)·V10(출시)**

| ID | 상태 | 모델 | 루프 | 검증 결과 |
| --- | --- | --- | --- | --- |
| V0 | 완료 | 주 세션(Opus) | 1 | 타입 검사, 공유 시험, `forge lint` 통과 |
| V1 | 완료 | Opus / high | 1 | 시험 20건, 실제 사이트에서 페이지 수정 → 받은편지함 후보 2건, 수락·제안 저장 |
| V2 | 완료 | Sonnet / medium | 1 | 화면 시험, 실제 사이트에서 결정 수정·이력 기록 |
| V3 | 완료 | Sonnet / medium | 1 | 시험 6건, 실제 사이트에서 매크로 설정 창·결정 카드 표시 |
| V4 | 완료 | Opus / high (인가 로직) | 2 | 권한 범위 부족으로 1회 중단, 범위 추가 후 통과, 시험 28건, 실제 사이트에서 저장 |
| V5 | 완료 | Sonnet / medium | 1 | 시험, 실제 사이트에서 충돌 표시·「Propose a change」 입력 창 |
| V6 | 사용자 대기 | - | - | 외부 MCP 노출 켜기 완료, Claude Code에서 `/mcp` OAuth 동의 필요 |
| V7 | 완료 | 주 세션(Opus) | 2 | 추출 6/6·오탐 0·대체 제안 1건, 충돌 판정 4/4, 결함 3건 조치 (`docs/quality.md`) |
| V8 | 완료 | Sonnet / medium | 1 | Delivery Gate 전 항목 PASS(6개 화면, 밝음·어두움, 400px·1000px), 수정 10건, 화면 시험 44건 (`docs/ui-gate.md`), 실제 사이트 어두운 테마 5개 화면(Jira 패널·대장·받은편지함·설정·매크로) 이상 없음 |
| V9 | 완료 | Opus / high | 1 | 높음 0·중간 3·낮음 5건, 중간 3건·낮음 2건 조치, 백엔드 시험 155건, 실제 사이트에서 편집 권한 확인 통과 (`docs/handoff.md` 06절) |
| V10 | 대기 | - | - | 설치·시험 안내 1.0 흐름으로 갱신 |

- 통합 검사: 백엔드 시험 155건, 화면 시험 44건, 타입 검사, 빌드, `forge lint` 통과
- 데모 사이트 설정: Jira DecisionTrail 패널 「모든 업무 항목에 표시」 켬, 계정 테마는 확인 후 Jira·Confluence 모두 Light로 복구
- 통합 중 추가 조치: Rovo·MCP 충돌 검사가 관리자 설정의 경고 기준을 따르도록 변경, 설정 화면을 Confluence 설정 > 앱 메뉴로 이동(`useAsConfig` 해제, 관리 화면 링크가 보이지 않음)

## 05  사용자 할 일

- 개인 계정 API 토큰 생성·키체인 등록 (README 「자격 증명 등록」)
- Marketplace 파트너 계정 신청 (보너스용, 파트너 인증 기간 자료 필요)
- 시연 영상 녹음 목소리 결정 (본인 녹음 또는 자막만)

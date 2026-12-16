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

## 04  사용자 할 일

- 개인 계정 API 토큰 생성·키체인 등록 (README 「자격 증명 등록」)
- Marketplace 파트너 계정 신청 (보너스용, 파트너 인증 기간 자료 필요)
- 시연 영상 녹음 목소리 결정 (본인 녹음 또는 자막만)

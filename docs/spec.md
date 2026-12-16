# DecisionTrail 기능 명세서 (안)

**흩어진 팀 결정을 근거 문단과 함께 한곳에 모으고, 새 작업과 AI 코딩 에이전트가 결정을 어기기 전에 알림**

출품 부문 Apps for Software Teams, 보너스 Best Agents(Rovo), Best app with Atlassian MCP, Best Marketplace published app

- 차별점 5개: Evidence pin, 사람·AI 에이전트 공용 충돌 엔진, 대체 자동 제안, Atlassian 결정 요소 활용, Runs on Atlassian ([competitive.md](competitive.md))

## 01  문제와 대상

- 결정 근거가 Confluence 회의록, Jira 댓글, 메신저에 흩어져 있어 "왜 이렇게 정했는지" 재확인에 시간 소모
- 새 Jira 작업이 지난 결정과 충돌해도 작성 시점에 아무도 모름, 리뷰·배포 단계에서 뒤늦게 발견
- AI 코딩 에이전트(Claude Code, Cursor)는 팀 결정을 모른 채 코드 작성, 이미 기각된 방식으로 구현
- 대상: 개발팀 리드·아키텍트(결정 관리), PM(근거 추적), 개발자(작업 시 확인), AI 코딩 에이전트(도구 호출)

## 02  핵심 시나리오

| 순서 | 사용자 | 동작 | 결과 |
| --- | --- | --- | --- |
| 1 | PM | 회의록 페이지에서 「Find decisions」 실행 | 결정 후보 카드(결정, 근거, 검토한 대안, 담당자, 날짜, 근거 문단 링크) |
| 2 | 개발 리드 | 후보 검토 후 확정 | 결정 대장에 Accepted로 등록, 발자국(trail)에 추가 |
| 3 | 개발자 | 「MongoDB로 주문 저장소 전환」 Jira 작업 생성 | 이슈 패널에 충돌 경고, 「DB는 PostgreSQL로 통일」 결정과 근거 문단 표시 |
| 4 | 개발자 | Rovo 에이전트에 "왜 PostgreSQL이야?" 질문 | 결정 요약, 기각된 대안과 이유, 원문 링크 답변 |
| 5 | AI 코딩 에이전트 | MCP 도구 `check_against_decisions` 호출 | 충돌 결정 목록 반환, 에이전트가 결정에 맞춰 구현 |
| 6 | 개발 리드 | 결정 변경 필요 시 「Supersede」 | 새 결정이 이전 결정을 대체, 대체 사슬과 사유 보존 |

## 03  기능 목록

| ID | 기능 | 동작 | 위치(Forge 모듈) | 단계 |
| --- | --- | --- | --- | --- |
| DT-01 | 결정 추출 | 페이지 본문에서 결정 후보 추출, 근거 문단 인용과 위치 보존(Evidence pin), `/decision` 요소·DACI 페이지 우선 인식 | `confluence:contentAction`, `llm` | MVP |
| DT-02 | 후보 검토·확정 | 후보 편집, 확정·버리기, 중복 후보 병합 제안 | 추출 모달 | MVP |
| DT-03 | 결정 대장 | 검색, 상태·주제 필터, 결정별 상세(근거, 대안, 연결 작업) | `confluence:globalPage` | MVP |
| DT-04 | 수명 주기 | Proposed, Accepted, Superseded, Rejected, 대체 사슬과 변경 이력, 새 결정 확정 시 대체 후보 자동 제안(사람 확정) | 결정 상세 | MVP |
| DT-05 | 충돌 감지 | 작업 생성·수정 시 확정 결정과 비교, 충돌 근거·확신도 기록 | `trigger`(Jira 작업 이벤트), `llm` | MVP |
| DT-06 | 작업 패널 | 충돌 결정, 근거 문단, 「Acknowledge」·「Propose change」 | `jira:issuePanel` | MVP |
| DT-07 | Rovo 에이전트 Trail Guide | 결정 질의응답, 주제별 결정 목록, 작업 충돌 점검 | `rovo:agent`, `action` | MVP |
| DT-08 | MCP 도구 | `search_decisions`, `get_decision`, `check_against_decisions` | `rovo:mcp`, `action` | MVP |
| DT-09 | 결정 카드 매크로 | 페이지에 결정 카드 삽입, 상태 변경 시 자동 갱신 | `macro` | 후속 |
| DT-10 | 감시 범위 설정 | 대상 스페이스·프로젝트, 충돌 경고 기준 확신도 | `confluence:globalSettings` | 후속 |

## 04  결정 데이터

| 항목 | 내용 |
| --- | --- |
| 식별 | 결정 ID(DT-001 형식), 제목 |
| 본문 | 결정 문장, 근거, 검토한 대안과 기각 사유, 적용 범위(주제 태그) |
| 출처 | 원문 페이지 ID·제목·스페이스, 근거 문단 인용(원문 그대로), 추출 시각 |
| 상태 | Proposed, Accepted, Superseded, Rejected, 대체한·대체된 결정 ID |
| 책임 | 결정자, 확정자, 확정일 |
| 연결 | 충돌·준수 확인된 Jira 작업 키, 확인 결과(Acknowledged, Change proposed) |
| 이력 | 상태 변경자, 시각, 사유 |

## 05  비기능 요구

- Runs on Atlassian: 저장은 Forge 저장소, 추론은 Forge LLM, 외부 서버 전송 0건
- 권한: 원문 페이지를 볼 수 없는 사용자에게 결정 본문 미표시, 화면·Rovo·MCP 모두 호출 사용자 권한으로 확인
- 근거 보존: 결정마다 원문 인용 필수, 인용 없는 모델 출력은 후보로 저장하지 않음
- 충돌 경고 기준: 확신도와 근거 문장 함께 표시, 경고만 하고 작업 생성은 막지 않음
- 화면: WCAG AA 대비, 키보드만으로 전체 조작, 상태는 색과 아이콘·글자 함께 표시
- 언어: 제품 화면 영어(심사 기준), 내부 문서 한국어

## 06  화면

| 화면 | 구성 |
| --- | --- |
| 결정 대장 | 상단 검색, 상태 칩 필터, 결정 카드 목록, 오른쪽 발자국 타임라인 |
| 결정 상세 | 결정 문장, 근거 인용, 대안 비교, 대체 사슬, 연결 작업, 변경 이력 |
| 추출 모달 | 후보 카드 목록, 근거 문단 미리보기, 확정·버리기 |
| 작업 패널 | 충돌 결정 카드, 확신도, 근거 문단, 조치 단추 2개 |
| 빈 상태 | "No footprints yet" 안내와 첫 추출 방법 |

※ 디자인 방향: 미니멀하고 아기자기한 발자국(trail) 모티프, 둥근 카드, 파스텔 상태 칩, 회사·고객사 디자인 자산 미사용

## 07  제외 범위

- Slack·Teams 등 외부 메신저 결정 수집 (외부 전송 0건 원칙)
- Bitbucket 병합 차단 (경고 중심 설계, 후속 검토)
- 결정 승인 결재 흐름

## 08  미확정

- Forge LLM 사용 요금과 개발 사이트 한도 (자료 필요)
- 개발 사이트 Rovo 활성화 여부 (사이트 준비 후 확인)
- 충돌 경고 기준 확신도 값 (시연 데이터로 조정 후 확정)

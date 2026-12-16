# DecisionTrail 경쟁 비교와 차별점 (안)

**결정을 기록하는 도구는 많지만, 회의록에서 근거 문단째 결정을 뽑아 Jira 작업과 AI 코딩 에이전트의 충돌까지 한 엔진으로 점검하는 도구는 없음**

## 01  비교

| 구분 | 회의록에서 추출 | Jira 작업 충돌 감지 | 상태·대체 관리 | AI 코딩 에이전트(MCP) | 근거 문단 연결 | 위치 |
| --- | --- | --- | --- | --- | --- | --- |
| Confluence `/decision` 요소·Decision report 매크로 | - | - | - | - | 페이지 링크만 | Confluence |
| Decision log·DACI 템플릿 | - | - | 수동 | - | - | Confluence |
| Rovo Decision Director (기본 에이전트) | - (DACI 문서 작성·검토) | - | - | - | - | Confluence, Jira |
| Rovo Meeting Insights·Loom 회의록 | 회의록 페이지에 요약 | - | - | - | - | Confluence |
| Atlassian Rovo MCP Server | - | - | - | 일반 검색·생성 | - | Atlassian |
| Decision Log for Confluence | - | - | 수동(대체 사슬 표시) | - | - | Confluence |
| Simple Decision Log, Teamcision 등 Jira 결정 앱 | - | - | 일부 | - | - | Jira |
| Anchorr | 문서 검색 기반 일부 | 있음(설치 1건) | - | - | - | Jira, 외부 서버 |
| adr-tools, Log4brains, decision-cli | - | - | 수동 | decision-cli만 | - | git 저장소 |
| Deciorva (Codegeist 2026 출품작) | - | - | 버전 지문 | 있음 | - | Jira |
| **DecisionTrail** | **근거 문단째 추출** | **있음(작업 생성·수정 시)** | **대체 후보 자동 제안** | **충돌 점검 도구** | **모든 결정·경고·답변** | **Confluence, Jira, Runs on Atlassian** |

※ 경쟁 도구 기능은 각 도구 공개 설명 기준, 설명에 없는 기능은 「-」

## 02  차별점

| 번호 | 특색 | 내용 | 비교 대상의 한계 |
| --- | --- | --- | --- |
| 1 | Evidence pin | 결정, Jira 경고, Rovo 답변, MCP 응답 모두 원문 문단 인용과 위치 포함, 인용 없는 AI 출력은 저장 거부 | 근거 문단까지 연결하는 도구 0개 |
| 2 | 사람과 AI 에이전트가 쓰는 하나의 충돌 엔진 | Jira 작업 패널 경고와 MCP `check_against_decisions`가 같은 판정 사용 | git ADR 도구는 Confluence·회의록 미인식, Rovo MCP Server는 검색 결과만 반환 |
| 3 | 대체 자동 제안 | 새 결정이 기존 결정을 바꾸는지 판정해 「Supersedes DT-012」 제안, 사람이 확정 | 상태 관리 도구 전부 수동 연결 |
| 4 | Atlassian 기능 위에 쌓기 | `/decision` 요소, DACI 페이지, Loom 회의록을 입력으로 사용 | Decision Director는 결정 전 문서 작성, DecisionTrail은 결정 후 준수 |
| 5 | Runs on Atlassian | 저장 Forge 저장소, 추론 Forge LLM, 외부 서버 전송 0건 | Anchorr는 외부 서버로 작업 내용 전송 |

## 03  포지셔닝

- 한 줄 (영문 제출용): Decisions are made in meetings and forgotten in code. DecisionTrail keeps every decision on the trail, pinned to the paragraph it came from, and warns people and AI agents before they step off it
- 범주: 결정 이후(after the decision) 준수 도구, 결정 문서 작성·검토 도구와 경쟁하지 않음
- 시연 순서: 회의록 → 결정 추출(근거 인용) → Jira 충돌 경고 → Rovo 질의 → Claude Code MCP 점검 → 결정 대체

## 04  위험과 대응

| 위험 | 대응 |
| --- | --- |
| Deciorva가 같은 보너스(Rovo, MCP) 경쟁 | 결정 검토가 아닌 추출·충돌 감지·근거 인용으로 시연 첫 30초 구성 |
| Rovo Decision Director 기능 확장 | Decision Director 산출물(DACI 페이지)을 입력으로 받아 보완 관계로 설명 |
| AI 추출 오판 | 추출 결과는 후보로만 저장, 사람 확정 필수, 근거 인용 없으면 거부 |
| 충돌 오경보 | 확신도와 근거 문장 함께 표시, 경고만 하고 작업 생성 차단 없음 |

## 05  참고

- Confluence 요소: https://support.atlassian.com/confluence-cloud/docs/insert-elements-into-a-page/
- Decision report 매크로: https://support.atlassian.com/confluence-cloud/docs/insert-the-decision-report-macro/
- Rovo 기본 에이전트: https://support.atlassian.com/rovo/docs/atlassian-agents/
- Atlassian Rovo MCP Server: https://www.atlassian.com/blog/announcements/atlassian-rovo-mcp-ga
- Forge `rovo:mcp` 모듈: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/

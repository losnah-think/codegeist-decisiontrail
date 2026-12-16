# DecisionTrail

Codegeist 2026 출품작. 팀이 내린 결정을 기록하고, 새 작업과 AI 코딩 에이전트가 그 결정을 지키게 하는 Forge 앱.

- 개발 사이트: https://dev-decisiontrail.atlassian.net
- 시연 사이트: https://one-atlas-poym.atlassian.net (Forge demo site, Rovo 포함)
- 작업 규칙: [CLAUDE.md](CLAUDE.md), 인계: [docs/handoff.md](docs/handoff.md)

## 개발

```bash
npm install && npm --prefix ui install
```

```bash
npm run check
```

- 로컬 미리보기(합성 데이터): `npm --prefix ui run dev` 후 `/`, `/#extract`, `/#issue-panel`, `?theme=dark`

## 자격 증명 등록 (최초 1회, 본인이 직접)

1. 개인 Atlassian 계정으로 https://id.atlassian.com/manage-profile/security/api-tokens 에서 「Create API token with scopes」, 앱은 Forge 선택
2. 아래 명령 실행 후 뜨는 macOS 입력 창에 토큰 붙여넣기 (화면·로그에 남지 않음)

```bash
scripts/set-token.sh <개인 Atlassian 이메일>
```

3. 확인

```bash
scripts/forge.sh whoami
```

- 회사 계정 `forge login`은 그대로 유지됨 (환경 변수가 이 명령에만 적용)

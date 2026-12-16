# 시연 데이터 넣기

**가상의 결제팀 "Orbit" 회의록 6건과 Jira 작업 4건을 개인 개발 사이트에 만드는 스크립트 (합성 데이터만 사용)**

- 이미 있는 제목·요약은 건너뛰므로 여러 번 실행해도 중복 없음
- 개인 계정과 개인 사이트에만 사용 (회사 사이트 금지, `CLAUDE.md` 01절)

## 01  자격 증명 등록

- Forge용 토큰(`forge-codegeist`)은 사이트 REST 호출에 쓸 수 없음, 별도 토큰 필요
- [Atlassian API 토큰 관리](https://id.atlassian.com/manage-profile/security/api-tokens)에서 「Create API token」(scope 없는 일반 토큰) 생성
- 키체인에 저장, `-w`만 쓰면 터미널이 토큰을 물어봄(명령 기록에 남지 않음)

```bash
security add-generic-password -s atlassian-seed -a <개인 이메일> -w
```

## 02  실행

```bash
node scripts/seed/seed.mjs --site <name>.atlassian.net --space <스페이스 키> --project <프로젝트 키> --dry-run
node scripts/seed/seed.mjs --site <name>.atlassian.net --space <스페이스 키> --project <프로젝트 키>
```

- `--dry-run`은 읽기만 하고 만들 항목과 건너뛸 항목을 출력
- 결과는 항목마다 한 줄(`created`, `skipped`, `failed (HTTP 코드)`), 하나라도 실패하면 종료 코드 1
- 자격 증명이 없으면 아무 요청 없이 종료
- 작업 유형은 `Task`, 프로젝트에 없으면 첫 표준 유형

## 03  시험

```bash
node --test 'scripts/seed/*.test.mjs'
```

※ Node 24는 폴더 경로를 직접 받지 않아 글롭 사용

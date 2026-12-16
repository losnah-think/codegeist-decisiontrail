#!/bin/sh
# 개인 계정 자격 증명을 키체인에서 읽어 이 명령에만 넘긴다. 회사 계정 로그인 파일은 그대로 둔다.
set -eu
SERVICE=forge-codegeist
FORGE_EMAIL=$(security find-generic-password -s "$SERVICE" 2>/dev/null | sed -n 's/.*"acct"<blob>="\(.*\)"/\1/p')
FORGE_API_TOKEN=$(security find-generic-password -s "$SERVICE" -w 2>/dev/null || true)
if [ -z "$FORGE_EMAIL" ] || [ -z "$FORGE_API_TOKEN" ]; then
  echo "키체인에 $SERVICE 자격 증명이 없습니다. README의 '자격 증명 등록'을 먼저 실행하세요." >&2
  exit 1
fi
export FORGE_EMAIL FORGE_API_TOKEN
exec forge "$@"

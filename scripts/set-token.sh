#!/bin/sh
# 토큰은 macOS 입력 창으로 받아 표준 입력으로만 키체인에 넘긴다(명령 인자·화면·로그에 남기지 않음).
set -eu
EMAIL=${1:?사용법: scripts/set-token.sh <개인 Atlassian 이메일> [키체인 서비스: forge-codegeist | atlassian-seed]}
SERVICE=${2:-forge-codegeist}
case "$SERVICE" in forge-codegeist|atlassian-seed) ;; *) echo "서비스 이름은 forge-codegeist 또는 atlassian-seed" >&2; exit 1 ;; esac
TOKEN=$(DT_SERVICE=$SERVICE osascript -e 'text returned of (display dialog "개인 Atlassian API 토큰을 붙여넣으세요 (" & (system attribute "DT_SERVICE") & ")" default answer "" with hidden answer with title "DecisionTrail" buttons {"취소", "저장"} default button "저장" cancel button "취소")') || { echo "취소됨" >&2; exit 1; }
# 값이 security -i 명령 줄에 들어가므로 따옴표·공백이 섞인 값은 거부한다.
printf '%s' "$TOKEN" | grep -Eq '^ATATT[A-Za-z0-9_=-]+$' || { echo "Atlassian API 토큰 형식이 아닙니다. 저장하지 않았습니다." >&2; exit 1; }
printf '%s' "$EMAIL" | grep -Eq '^[^[:space:]"@]+@[^[:space:]"@]+$' || { echo "이메일 형식이 아닙니다." >&2; exit 1; }
printf 'add-generic-password -U -s %s -a "%s" -w "%s"\n' "$SERVICE" "$EMAIL" "$TOKEN" | security -i >/dev/null
unset TOKEN
echo "키체인 $SERVICE 저장 완료"

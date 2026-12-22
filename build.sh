#!/bin/sh
# build/ 의 분할 소스를 배포용 단일 파일 index.html 로 합친다.
#   part1.html  …  <head> · 본문 마크업 · 여는 <script>
#   part2.js    …  기준 데이터 · 엑셀 파싱
#   part3.js    …  검토 엔진
#   part4.js    …  보고서 생성 · UI
# 소스를 고친 뒤에는 반드시 이 스크립트를 실행해 index.html 을 다시 만들 것.
set -e
cd "$(dirname "$0")"
cat build/part1.html build/part2.js build/part3.js build/part4.js > index.html
printf '</script>\n</body>\n</html>\n' >> index.html
echo "index.html 생성 완료 ($(wc -c < index.html | tr -d ' ') bytes)"

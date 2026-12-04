# Kiro 착수 지시서

## 지급되기 전

명세와 데모 데이터만 준비한다. Kiro AI 채팅, 앱 구현·배포, 저장소 공개는 실행하지 않는다. Kiro CLI의 버전/로그인은 크레딧 잔액 증거가 아니다.

## 지급·계정 확인 뒤

1. 신청 계정으로 Kiro Usage에 들어가 크레딧이 반영됐는지 확인한다. 인증 메일/코드/링크는 대장이 직접 처리한다. CLI Google 로그인 계정이 같은지 `kiro-cli whoami`로 확인한다.
2. 메인 PC에서 `C:\Users\virgi\Desktop\suwon-byeoldang-sim`으로 이동. 공식 CLI 절대경로 `C:/Users/virgi/AppData/Local/Kiro-Cli/kiro-cli.exe`에서 대화형 `chat`을 열거나, Hermes에서 Kiro로 요청한다. 작업공간을 신뢰하기 전에 이 디렉터리에 외부 hooks/MCP/agent가 없는지 점검한다. 필요 권한만 승인한다. `--trust-all-tools`, `--cloud` 사용 금지. `fs_write` 전체 신뢰는 작업공간 밖 쓰기/삭제도 허용할 수 있어 일괄 사전신뢰하지 않는다.
3. 첫 호출은 아래 프롬프트만 사용한다. 완료 후 부모가 변경 파일과 테스트 결과를 독립 확인하고, Usage에서 사용량을 확인한다. 후속 기능은 첫 화면 검증 후 별도 요청한다.

## Discord에서 복사할 지시

```text
Kiro로 C:\Users\virgi\Desktop\suwon-byeoldang-sim 프로젝트의 KIRO-START.md에 있는 첫 구현 프롬프트를 실행해. 이 폴더 안의 명시된 파일만 수정해도 돼. 실제 매장 시스템 연동·Git 커밋/푸시·공개·배포는 하지 마.
```

## 첫 구현 프롬프트

```text
현재 작업 폴더의 README.md, .kiro/specs/lunch-rush/{requirements,design,tasks}.md, data/lunch-rush.json, docs/field-calibration.md를 읽고 tasks.md 첫 항목만 구현하라. 실제 메뉴 3종을 쓰되 수요·공정시간·인력은 데모라고 표시한다. 같은 입력으로 A/B 실행 결과를 구한 뒤 한국어 브라우저에서 비교·초기화가 되게 한다. 먼저 실패하는 테스트를 실행한 뒤 구현하고 테스트를 다시 실행한다. 허용 쓰기: package.json, index.html, src/, scripts/serve.mjs, tests/, RESULT.md, README.md의 실행 방법 섹션, tasks.md의 첫 항목 체크. 업무 데이터 및 기타 파일을 열거나 수정하지 마라. 외부 패키지 설치, 외부 전송, Git 커밋/푸시, 배포 금지. 셸/브라우저가 거절되면 우회하지 말고 RESULT.md에 미검증으로 남긴다. STATUS: DONE|PARTIAL|FAILED, 실제 실행 명령/종료 결과와 브라우저 실동작 검증 여부를 한국어로 기록한다. 작업 계획만 쓰지 말고 첫 동작을 완성하라.
```

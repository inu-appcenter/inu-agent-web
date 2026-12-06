# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

인천대학교 재학생이 주 사용자다. 수업 사이 이동 중에 휴대폰으로 열거나, 과제나 신청 업무를 하다가 PC에서 연다. 쓰는 환경은 크게 네 가지이고, 모바일과 PC를 비슷한 비중으로 쓴다.

- INTIP·유니돔 앱 안의 웹뷰
- 앱 위에 반만 띄우는 플로팅 오버레이(iframe)
- PC Chrome + INU 캠퍼스 확장
- 앱이나 확장이 없는 모바일·PC 브라우저

## Product Purpose

학식, 버스, 도서관 좌석, 학사일정, 연락처 같은 캠퍼스 정보를 말로 물으면 바로 알려 준다. 학생 계정이 필요한 조회와 신청은 학생 본인의 기기 세션(앱 브릿지 또는 PC 확장)으로 대신 처리한다. 성공은 학생이 학교 사이트 여러 곳을 돌아다니지 않고 질문 하나로 답을 얻는 것이다.

## Positioning

핵심은 빠른 캠퍼스 정보 조회다(2026-12-06 사용자 확인). 학교 시스템에서 직접 실행하는 기능은 그 위에 얹힌 부가 기능이다. 다른 학교 챗봇과의 차이는 두 가지다. 인천대 포털 서버의 실시간 데이터(학식·버스·도서관·학사일정)에 바로 연결되어 있고, 개인 정보 조회와 신청이 서버가 아니라 학생 기기에서 실행된다.

## Operating Context

- 서버는 inu-agent-core다. SSE 스트림으로 `STATUS`, `TOKEN`, `CARD`, `ACTION_REQUIRED` 이벤트를 보내고, Agent Task 런타임으로 계획·되묻기·실행 승인을 처리한다.
- 기기 실행은 세 경로다. 앱 웹뷰는 ReactNativeWebView 브릿지, 플로팅은 iframe postMessage, PC는 Chrome 확장(숨은 창 브라우저 조작)이다. 아무 경로도 없으면 개인 기능을 쓸 수 없다.
- 대화 기록은 브라우저 localStorage에만 저장한다.
- `?client=INTIP|UNIDORM`으로 어느 앱에서 열렸는지 받는다.

## Capabilities and Constraints

core 코드(`app/tools`, `app/rules/catalog.py`, `app/agent/skills`) 기준으로 확인한 범위다.

| 분야 | 근거 | 로그인 필요 | 비고 |
|---|---|---|---|
| 학식 메뉴 | 포털 `/api/cafeterias` | 아니오 | |
| 버스 도착 | 포털 `/api/buses/arrivals` | 아니오 | |
| 도서관 열람실 잔여 좌석 | `library_reading_rooms_status` | 아니오 | 좌석 **배정 신청** 도구는 없다. 내 좌석 조회와 연장(`LIB_GET_MY_SEAT`, `LIB_RENEW_SEAT`)만 기기 실행으로 된다 |
| 스터디룸 예약 | 없음 | | 안내 화면 예시에서 뺀다. 빈자리 감시만 가능 |
| 학사 규정·졸업 요건 | `inuai_knowledge_search`(INU AI) | 아니오 | |
| 교내 연락처 | 포털 `/api/directory/search` | 아니오 | |
| 학사일정·날씨 | 포털 `/api/calendar`, `/api/weather` | 아니오 | |
| 공지사항·통합 검색 | 포털 `/api/notices`, `/api/search/unified` | 아니오 | 지금 안내 화면에는 없다 |
| 이러닝 과제·수강 강좌 | `LMS_GET_UPCOMING_ASSIGNMENTS`, `LMS_GET_COURSES` | 예(기기) | 출석·미시청 영상 도구는 없다. 해당 예시는 뺀다 |
| 학적·성적·시간표·장학·등록금 | `PORTAL_GET_*` 액션 | 예(기기) | 지금 안내 화면에는 없다 |
| 기숙사 외박 신청 | `DORM_APPLY_SLEEPOVER` | 예(기기) | 엔드포인트 미검증 |
| STARinU 비교과 조회·신청 | 브라우저 도구 + `starinu.md` | 예(PC 확장) | 2026-12-06 실기기 검증 |
| 빈자리 감시·정시 알림·공지 키워드 | `campus_seat_sniper_and_watch`, `action_manage_reminder` 등 | 앱 푸시 | 웹 브라우저만으로는 알림을 받을 수 없다. 앱 환경에서만 예시로 보인다 |

제약:

- 비밀번호나 주민등록번호 같은 민감한 정보는 입력받지 않는다. 포털 로그인은 확장이나 앱이 처리한다.
- 학교 시스템을 바꾸는 작업은 실행 전에 반드시 승인을 받는다.
- 플로팅 오버레이의 상태(`closed`, `listening`, `recognized`, `thinking`, `answering`, `expanded`)와 호스트 명령 규약은 앱 쪽과 맞물려 있어서 바꿀 수 없다.

## Brand Commitments

- 이름은 "챗불이 에이전트"다. 마스코트 로고는 `src/assets/chatbot-logo.svg`이고, 인천대 상징인 횃불이에서 왔다.
- 인천대 심벌 색: INU Blue(CMYK 100·80·0·5, 웹 견본 `#01499B`), INU Yellow(CMYK 0·35·100·0, 웹 견본 `#FDAF17`). 보조색으로 Gold(`#B18B42`)와 Silver(`#939498`)가 있다. 출처는 inu.ac.kr/inu/728/subview.do이고, hex는 공식 견본 이미지에서 측정한 값이다.
- 사용자가 정한 디자인 방향(2026-12-06): Google Material 3 가이드라인, 떠 있는 알약 모양과 블러 표면 중심, 라이트·다크·시스템 테마 설정, AI 슬롭 금지, 바닥의 파란 촛불 모양 장식 제거.
- 앱센터 로고(`src/assets/텍스트O_블랙.png`, `앱센터로고가로.webp`)는 만든 곳을 밝히는 용도로 둔다.

## Evidence on Hand

- 화면 기록: `docs/images/landing-desktop.jpg`, `docs/images/answer-mobile.png`
- 사용성 감사와 플로우 설계: `docs/redesign/01-audit.md`, `docs/redesign/02-user-flows.md`
- 사용자 수, 만족도, 후기 같은 수치는 없다. 화면에 지어내서 쓰지 않는다.

## Product Principles

1. 첫 질문까지 가장 짧게. 첫 화면에서 바로 누를 수 있는 질문을 보여 준다.
2. 할 수 없는 일은 약속하지 않는다. 예시와 안내에는 실제로 동작하는 기능만 쓰고, 환경에 따라 안 되는 기능은 숨기거나 왜 안 되는지 말한다.
3. 학생 계정으로 하는 일은 학생이 본다. 무엇을 실행하는지 보여 주고, 한 번만 분명하게 승인받고, 결과를 대화에 남긴다.
4. 인천대 서비스로 읽혀야 한다. 범용 AI 채팅 앱처럼 보이면 안 된다.

## Accessibility & Inclusion

- WCAG 2.1 AA를 목표로 한다. 핀치 확대를 막지 않는다.
- 터치 영역은 최소 48×48px, 본문 글자는 14px 이상.
- 라이트·다크 모드 모두에서 대비 기준을 지킨다.

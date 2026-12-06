---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components"]
---

## Scope

챗불이 에이전트 웹의 채팅 작업 화면 전체(앱바, 대화 목록, 홈, 대화, 입력창, 설정, 승인 시트, 플로팅 오버레이). Mode: Operate. Build path: code-led.

## Audience and job

인천대 재학생. 모바일과 PC를 비슷하게 쓴다. 캠퍼스 정보를 빨리 묻고, 가끔 학교 계정 작업을 맡긴다. 플로우는 docs/redesign/02-user-flows.md.

## Direction contract

THESIS: 인천대 앱처럼 읽히는 Material 3 채팅 작업 화면. 범용 AI 채팅의 기본형(가운데 로고와 인사말, 보라 그라데이션, 빛나는 구체)을 거부한다.

OWN-WORLD: INU Blue 색상(hue)으로 아주 옅게 물든 중립 면 위에 INU Blue primary를 놓는다. INU Yellow는 횃불 불꽃처럼 마스코트와 "지금 여기" 표시에만 쓴다. 조작부는 떠 있는 알약 모양이고, surface-container를 72% 투명도로 깔고 뒤를 블러한다. 카드 모서리는 16, 글꼴은 Pretendard에 M3 글자 체계를 맞춘다.

STORY: 학생은 첫 화면에서 지금 물을 수 있는 질문을 보고 바로 누른다. 답이 만들어지는 과정을 보고, 학교 계정으로 하는 작업은 한 번만 분명하게 승인한다.

FIRST VIEWPORT: compact에서는 위에 떠 있는 알약 앱바(메뉴, 현재 대화 제목, 설정)가 있다. 화면 아래쪽 1/3에 인사 한 줄(headline-small)과 추천 질문 칩이 줄바꿈되어 놓인다. 맨 아래에 떠 있는 알약 입력창이 있고, 이것이 주요 행동이다. expanded에서는 왼쪽에 대화 목록 패널(접으면 레일)이 있고, 본문은 최대 720px이다.

FORM: 사용자가 방향을 고정했다. 시그니처 인터랙션은 입력 알약의 전송 버튼이 스트리밍 중에 중지 버튼으로 모양을 바꾸는 것, 그리고 위로 스크롤했을 때 뜨는 "새 답변" 알약이다. 모션은 M3 emphasized easing을 쓴다. seed: none (pinned) "디자인 방향성은 구글 머터리얼3 디자인 가이드라인을 따라가면 될듯 ... 플로팅 알약, 블러 스타일 중심 그러면서도 인천대학교 라는 정체성은 담겨있어야 해"

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- 앱 웹뷰 호스트가 테마 값을 넘겨주는지 여부(INTIP·유니돔 앱 확인 필요).

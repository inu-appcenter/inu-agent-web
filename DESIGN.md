---
name: 챗불이 에이전트
description: 인천대학교 학생을 위한 캠퍼스 AI 에이전트. Material 3 위에 INU Blue, 떠 있는 알약과 블러.
colors:
  inu-blue: "#01499B"
  inu-yellow: "#FDAF17"
  primary: "#01499B"
  on-primary: "#FFFFFF"
  primary-container: "#D7E2FF"
  on-primary-container: "#004492"
  secondary-container: "#DCE2F5"
  on-secondary-container: "#404756"
  tertiary: "#805600"
  tertiary-container: "#FFDDB0"
  on-tertiary-container: "#614000"
  error: "#BA1A1A"
  error-container: "#FFDAD6"
  on-error-container: "#93000A"
  surface: "#FAF9FD"
  surface-container-low: "#F5F3F7"
  surface-container: "#EFEDF1"
  surface-container-highest: "#E3E2E6"
  on-surface: "#1B1B1F"
  on-surface-variant: "#44474F"
  outline: "#74777F"
  outline-variant: "#C4C6D0"
  inverse-surface: "#2F3033"
  dark-primary: "#ACC7FF"
  dark-primary-container: "#004492"
  dark-surface: "#121316"
  dark-surface-container-low: "#1B1B1F"
  dark-surface-container: "#1F1F23"
  dark-on-surface: "#E3E2E6"
  dark-on-surface-variant: "#C4C6D0"
  dark-tertiary: "#FFBA47"
typography:
  display-sm:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: "2.75rem"
    letterSpacing: "-0.02em"
  headline-md:
    fontFamily: "Pretendard Variable, Pretendard, -apple-system, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: "2.25rem"
    letterSpacing: "-0.02em"
  headline-sm:
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: "2rem"
    letterSpacing: "-0.02em"
  title-lg:
    fontSize: "1.375rem"
    fontWeight: 700
    lineHeight: "1.875rem"
  title-md:
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: "1.5rem"
  title-sm:
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  body-lg:
    fontSize: "1rem"
    lineHeight: "1.625rem"
  body-md:
    fontSize: "0.875rem"
    lineHeight: "1.375rem"
  body-sm:
    fontSize: "0.75rem"
    lineHeight: "1.125rem"
  label-lg:
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  label-md:
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: "1rem"
rounded:
  shape-xs: "4px"
  shape-sm: "8px"
  shape-md: "12px"
  shape-lg: "16px"
  shape-xl: "28px"
  full: "9999px"
spacing:
  page-compact: "16px"
  page-medium: "24px"
  reading: "45rem"
components:
  button-filled:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 24px"
  button-tonal:
    backgroundColor: "{colors.secondary-container}"
    textColor: "{colors.on-secondary-container}"
    rounded: "{rounded.full}"
    height: "40px"
  button-text:
    textColor: "{colors.primary}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 12px"
  chip-suggestion:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.on-surface}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.full}"
    height: "40px"
  result-card:
    backgroundColor: "{colors.surface-container-low}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.shape-lg}"
  user-bubble:
    backgroundColor: "{colors.primary-container}"
    textColor: "{colors.on-primary-container}"
    typography: "{typography.body-lg}"
    rounded: "20px"
    padding: "10px 16px"
  composer-pill:
    backgroundColor: "{colors.surface-container}"
    rounded: "{rounded.shape-xl}"
    height: "56px"
  icon-button:
    textColor: "{colors.on-surface-variant}"
    rounded: "{rounded.full}"
    size: "48px"
---

# Design System: 챗불이 에이전트

## Overview

**Creative North Star: "캠퍼스 안내 데스크"**

인천대 학생이 학식, 버스, 도서관 좌석, 학사 규정을 빠르게 묻는 작업 화면이다. 화려한 AI 쇼가 아니라 잘 정돈된 학교 안내 데스크처럼 보여야 한다. 바탕은 INU Blue 색조가 아주 옅게 섞인 중립 면이고, 그 위에 INU Blue 하나가 주인공이다. 조작부(앱바, 입력창, 스낵바, "새 답변" 버튼)는 본문 위에 떠 있는 알약이고, 뒤를 흐리게 비춘다. 정보는 면 색 단계로 구분하고 선과 그림자는 아낀다.

Google Material 3를 따른다. 색은 `@material/material-color-utilities`의 Tonal Spot 변형으로 INU Blue를 시드로 만들고, 라이트 primary만 학교 공식 색(#01499B)으로 고정했다. 라이트·다크·시스템 세 가지 테마를 지원한다.

범용 AI 채팅의 기본형(화면 가운데 큰 로고와 인사, 보라색 그라데이션, 빛나는 구체, 반짝이 아이콘)은 쓰지 않는다.

**Key Characteristics:**
- INU Blue 한 가지 강조색, 노랑은 마스코트와 "주의"에만
- 떠 있는 알약 + 블러(`surface-float`)는 조작부에만, 본문 카드는 평평하게
- 모든 색은 테마 토큰. 고정 색(hex, slate-*)을 컴포넌트에 쓰지 않는다
- 엄지가 닿는 아래쪽에 인사와 추천 질문, 맨 아래 입력 알약
- 누르는 곳은 최소 40px 높이, 아이콘 버튼은 48px

## Colors

INU Blue로 물든 차분한 중립 면 위에 파랑 하나, 노랑은 불꽃처럼 드물게 쓴다.

색 토큰은 `scripts/generate-theme.mjs`가 만든 `src/styles/tokens.css`가 원본이다. 값은 `"R G B"` 형식이고 Tailwind에서 `bg-primary`, `text-on-surface-variant`, `bg-primary/12`처럼 쓴다. 직접 고치지 말고 스크립트를 다시 실행한다.

### Primary
- **INU Blue** (#01499B, 다크 #ACC7FF): 보내기 버튼, 채운 버튼, 링크, 현재 위치 표시, 진행 막대, 인사말의 "챗불이 에이전트". 학교 심벌 색 그대로.
- **Blue Container** (#D7E2FF, 다크 #004492): 사용자 질문 말풍선, 카드 머리 아이콘 원, "새 대화" 버튼.

### Secondary
- **Quiet Blue-Gray Container** (#DCE2F5): 토널 버튼, 되묻기 선택지, 선택된 대화 항목, 요구사항 안내.

### Tertiary
- **Torch Amber** (#805600 / 컨테이너 #FFDDB0, 다크 #FFBA47): INU Yellow에서 나온 색. 실행 전 승인 카드의 테두리와 아이콘, "혼잡" 배지, 확장 프로그램 오류 배너.
- **INU Yellow 원본** (#FDAF17): 테마와 상관없는 고정 색. 마스코트와 선택된 대화의 작은 점에만 쓴다.

### Error
- **Error Red** (#BA1A1A / 컨테이너 #FFDAD6): 실패, "만석", 마감 시각, 삭제.

### Neutral
- **Surface** (#FAF9FD, 다크 #121316): 페이지 바탕.
- **Surface Container Low** (#F5F3F7, 다크 #1B1B1F): 결과 카드, 안내 목록, 추천 칩.
- **Surface Container** (#EFEDF1, 다크 #1F1F23): 카드 안 보조 칸, 표 머리, 블러 알약의 바탕(78% 불투명).
- **On Surface** (#1B1B1F) / **On Surface Variant** (#44474F): 본문 / 보조 글자.
- **Outline Variant** (#C4C6D0): 구분선, 외곽선 칩. 장식용 테두리로 쓰지 않는다.

### Named Rules
**The One Blue Rule.** 강조색은 INU Blue 하나다. 화면에 다른 채도 높은 색을 더하지 않는다. 초록 "성공"도 primary로 표현한다.

**The Token-Only Rule.** 컴포넌트에 `text-slate-800`, `bg-white`, `#0061ff` 같은 고정 색을 쓰지 않는다. 다크 모드에서 글자가 사라지는 원인이었다.

## Typography

**Body Font:** Pretendard Variable (dynamic subset, -apple-system 대체)

**Character:** 한 가족(Pretendard)으로 M3 글자 체계를 맞춘다. 굵기로 위계를 만들고 제목은 자간을 조금 좁힌다. 한국어는 `word-break: keep-all`과 `text-wrap: balance`로 어절이 끊기지 않게 한다.

### Hierarchy
- **Display Small** (700, 36px/44px): 넓은 화면의 홈 인사말.
- **Headline Medium / Small** (700, 28px / 24px): 좁은 화면의 홈 인사말, 안내 화면 제목.
- **Title Large / Medium / Small** (700·600, 22 / 16 / 14px): 큰 수치, 카드 제목, 섹션 이름.
- **Body Large** (16px/26px): 답변 본문, 질문 말풍선, 목록 제목. 입력창도 16px이라 iOS가 확대하지 않는다. 본문 최대 폭 45rem.
- **Body Medium / Small** (14px / 12px): 보조 설명, 카드 안 문장 / 각주.
- **Label Large / Medium** (600, 14px / 12px): 버튼, 칩, 배지.

### Named Rules
**The 14px Floor Rule.** 읽어야 하는 문장은 14px 아래로 내리지 않는다. 12px은 각주와 배지에만.

## Layout

M3 window size class를 따른다: compact(<600px), medium(600px), expanded(840px), large(1200px).

- **compact·medium:** 위에 떠 있는 알약 앱바, 대화 목록은 모달 드로어(뒤로가기로 닫힘). 좌우 여백 16px(medium 24px).
- **expanded 이상:** 왼쪽에 대화 목록 패널(300px, 접으면 80px 레일). 본문은 최대 45rem 가운데 정렬.
- 스크롤 영역 위 여백은 앱바 높이(80px + 안전 영역), 아래 여백은 입력창 높이(`--composer-h`) + 24px. 입력창은 자기 높이를 `--composer-h`로 알려 주고, 스낵바와 "맨 아래로" 버튼이 그 위에 붙는다.
- 홈의 인사와 추천 질문은 compact에서 화면 아래쪽(엄지 영역), expanded에서 가운데보다 조금 아래에 둔다.
- 대화 사이 간격 32px, 카드 사이 12px, 카드 안 여백 16px.

## Elevation & Depth

평평한 면 단계(tonal layering)가 기본이고, 그림자는 떠 있는 조작부에만 쓴다. 결과 카드와 목록은 그림자도 테두리도 없이 surface-container-low 한 단계로 본문과 구분한다.

### Shadow Vocabulary
- **elev-1** (`0 1px 2px shadow/0.18, 0 1px 3px 1px shadow/0.08`): 거의 안 쓴다.
- **elev-2** (`0 1px 2px shadow/0.18, 0 2px 6px 2px shadow/0.08`): 입력 알약, 앱바 알약, "새 답변" 알약.
- **elev-3** (`0 4px 8px 3px shadow/0.08, 0 1px 3px shadow/0.18`): 포커스된 입력창, 스낵바, 메뉴, 플로팅 답변 시트.

### Named Rules
**The Float-Only-Controls Rule.** 블러(`surface-float`: surface-container 78% + blur 20px saturate 1.6)와 그림자는 본문 위에 떠서 움직이지 않는 조작부에만 쓴다. 카드에 블러나 그림자를 주지 않는다. 블러를 지원하지 않는 브라우저는 불투명 면으로 대신한다.

## Shapes

M3 shape scale: 4 / 8 / 12 / 16 / 28px, 그리고 완전한 알약(full).

- 버튼, 칩, 배지, 앱바, "새 답변" 버튼: 알약(full)
- 입력창: 28px (여러 줄이 되어도 알약처럼 보이게)
- 결과 카드, 안내 목록 묶음: 16px
- 카드 안 보조 칸, 표, 안내 문구: 12px
- 사용자 말풍선: 20px, 오른쪽 아래만 4px (말하는 쪽을 가리킨다)
- 스낵바: 4px (M3 기본)

## Components

### Buttons
- **Shape:** 알약, 높이 40px, 아이콘은 18px로 글자 앞에.
- **Filled:** primary 바탕, on-primary 글자. 화면(카드)마다 하나뿐인 주요 행동.
- **Tonal:** secondary-container. 덜 중요한 긍정 행동("알림 목록 관리").
- **Text:** primary 글자만. 취소, 다시 시도, 바로가기.
- **Outlined:** outline-variant 외곽선. 드물게.
- **상태:** `.state-layer`로 현재 글자색을 호버 8%, 눌림·포커스 12% 덮는다. 비활성은 투명도 40%.
- **배치:** 카드 아래 버튼 줄은 compact에서 세로로 꽉 차게 쌓고(주요 행동이 위), medium 이상에서 오른쪽 정렬.
- 코드: `src/components/m3/Button.tsx`, 아이콘만 있는 버튼은 `IconButton`(label 필수, 48px 영역).

### Chips
- **추천 질문(홈):** surface-container-low 바탕, outline-variant 외곽선, 앞에 primary 색 아이콘, 높이 40px.
- **이어서 물어보기(답변 아래):** 외곽선만, 아이콘 없음.
- **되묻기 선택지:** secondary-container 바탕. 답할 수 없는 지난 질문이면 비활성.

### Cards / Containers
- **틀:** `ResultCard` + `CardHeader`(40px 원 아이콘 + title-md + 배지) + 본문 + `CardActions` (`src/components/cards/CardParts.tsx`).
- **Background:** surface-container-low, 모서리 16px, 그림자·테두리 없음.
- **Tone:** 머리 아이콘 원의 색으로만 성격을 나타낸다. primary(정보), tertiary(실행 전 확인, 주의), error(실패), neutral(안내).
- **목록 한 줄(`CardRow`):** 최소 56px, 누를 수 있으면 줄 전체가 버튼이고 오른쪽에 화살표.
- **배지:** 높이 24px 알약, 컨테이너 색 + on-컨테이너 글자.
- **막대(`Meter`):** 6px, role="meter". 좌석은 "남은 비율"을 그려 글자와 같은 방향으로 읽히게 한다.

### Inputs / Fields
- **입력 알약:** `surface-float` 블러, 28px 모서리, 최소 56px. 왼쪽 마스코트 버튼(플로팅에서는 펼치기), 가운데 textarea(16px), 오른쪽 보내기 버튼.
- **Focus:** elev-3 그림자와 primary 50% 안쪽 외곽선.
- **보내기 ↔ 중지:** 답을 만드는 동안 화살표가 회전하며 사라지고 사각형(중지)이 나타난다. 비어 있으면 on-surface 10% 바탕의 비활성 상태.

### Navigation
- **앱바:** 떠 있는 알약. compact에서는 [메뉴][제목][확장 칩][새 대화].
- **대화 목록:** 오늘 / 지난 7일 / 이전으로 묶음. 선택된 항목은 secondary-container + INU Yellow 점. 항목마다 ⋮ 메뉴(이름 바꾸기, 삭제 → 실행 취소 스낵바).
- **뒤로가기:** 드로어, 설정, 안내 화면은 브라우저 history에 한 칸씩 쌓아 뒤로가기로 닫힌다.

### Answer (Signature)
- **사용자 질문:** 오른쪽 primary-container 말풍선, 최대 폭 85%(medium 70%).
- **답변:** 말풍선 없이 본문 폭 그대로. 마크다운은 `.chat-markdown`(index.css)이 토큰 색으로 그린다. 넓은 표는 표만 가로 스크롤.
- **작업 과정:** 기다리는 동안 횃불이 애니메이션 + "답을 찾고 있어요" + 확인 단계 목록(왼쪽 2px 선). 답이 나오면 "N곳에서 확인했어요 ⌄" 한 줄로 접힌다. 실패가 있으면 error 색으로 요약.
- **승인 카드:** tertiary 아이콘과 안쪽 테두리(ring tertiary/40). [취소] 텍스트 버튼 + [승인] 채운 버튼. 처리 후에는 버튼 대신 "승인했어요/취소했어요".

### Floating Overlay
- 앱·포털 화면 위 iframe(`?mode=floating`). 바탕은 투명, 맨 아래 입력 알약.
- 대화가 시작되면 그 위에 답변 시트(28px 모서리, surface-container-low 95% + 블러, elev-3)가 뜨고 뒤 화면을 scrim 20%로 살짝 가린다.
- 시트 머리: 손잡이(위로 끌면 전체 화면, 아래로 끌면 닫기) + "챗불이 에이전트" + [전체 화면] [닫기] 아이콘 버튼. 제스처를 몰라도 버튼으로 같은 일을 할 수 있다.

## Do's and Don'ts

### Do:
- **Do** 색은 언제나 토큰(`bg-surface-container-low`, `text-on-surface-variant`)으로 쓴다.
- **Do** 새 결과 카드는 `CardParts`의 `ResultCard`/`CardHeader`/`CardRow`/`CardActions`로 만든다.
- **Do** 카드 하나에 채운 버튼은 하나만 둔다. 나머지는 텍스트 버튼.
- **Do** 아이콘만 있는 버튼에는 `IconButton`의 `label`을 붙인다.
- **Do** 이름은 어디서나 "챗불이 에이전트"로 쓴다("챗불이에게" ×, "챗불이 에이전트에게" ○).
- **Do** 라이트·다크 둘 다, 375px과 1280px에서 확인한다.

### Don't:
- **Don't** 카드에 테두리 + 그림자 + 호버 그림자를 겹쳐 쓰지 않는다.
- **Don't** `primary-container/60` 같은 반투명 강조 면을 만들지 않는다. 컨테이너 색은 불투명하게 쓴다.
- **Don't** 반짝이(Sparkles) 아이콘, 💡 같은 이모지, 보라·그라데이션 장식을 넣지 않는다.
- **Don't** 12px 아래 글자, 40px 아래 누르는 영역을 만들지 않는다.
- **Don't** 배경에 장식 SVG(예전의 파란 촛불 모양)를 다시 넣지 않는다.
- **Don't** 기능이 없는 일(스터디룸 예약, 이러닝 출석 등)을 안내 문구나 예시에 쓰지 않는다. 범위는 PRODUCT.md의 표를 따른다.

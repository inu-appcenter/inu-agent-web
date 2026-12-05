<div align="center">

<img src="public/logo.svg" width="72" alt="챗불이 에이전트" />

# inu-agent-web

인천대학교 AI 캠퍼스 비서 **챗불이 에이전트**의 채팅 화면입니다.<br />
브라우저에서 바로 쓰거나, INTIP·유니돔 앱 안에 띄워서 씁니다.

[inu-agent.inuappcenter.kr](https://inu-agent.inuappcenter.kr)

![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

</div>

<br />

<table>
  <tr>
    <td width="70%"><img src="docs/images/landing-desktop.jpg" alt="데스크톱 첫 화면" /></td>
    <td width="30%"><img src="docs/images/answer-mobile.png" alt="모바일 답변" /></td>
  </tr>
  <tr>
    <td align="center"><sub>데스크톱: 대화 목록 사이드바, 확장 설치 안내</sub></td>
    <td align="center"><sub>모바일: 도서관 좌석 질의</sub></td>
  </tr>
</table>

## 기능

- **스트리밍 답변**: [inu-agent-core](https://github.com/inu-appcenter/inu-agent-core)가 SSE로 보내는 이벤트를 순서대로 그립니다. 도구 실행 상태(`STATUS`)는 진행 표시로, 결과 카드(`CARD`)는 카드로, 답변(`TOKEN`)은 마크다운으로 렌더링합니다.
- **결과 카드**: 지표(`MetricCard`), 진행 상태(`StatusCard`), 목록(`ListCard`), 실행 버튼(`ActionCard`), 학적·좌석·학식 같은 전용 카드(`ComponentCard`)를 서버가 정한 형태대로 그립니다.
- **기기 실행 중계**: 서버가 `ACTION_REQUIRED`로 "학생 계정으로 이 요청을 실행해 달라"고 하면, 앱 웹뷰 안에서는 앱으로, PC에서는 [Chrome 확장](https://github.com/inu-appcenter/inu-campus-extension)으로 넘깁니다. 결과를 받으면 `/api/v1/chat/action-callback`으로 서버에 돌려보내 대화를 이어 갑니다. 중계는 [`@inu-appcenter/inu-action-core/web`](https://github.com/inu-appcenter/inu-action-core)을 씁니다.
- **확장 연동 상태**: PC에서는 확장 설치 여부와 포털 연동 상태를 보여 주고, 연동이 풀리면 대화 기록을 정리합니다.
- **서비스별 테마**: `?client=INTIP`, `?client=UNIDORM`으로 어느 서비스에서 열렸는지 받아 테마와 이동 링크를 바꿉니다.
- **대화 기록**: 여러 대화를 사이드바에 두고 브라우저(localStorage)에 저장합니다.

## 프로젝트 구조

```
src
├── hooks
│   ├── useAgentStream.ts       # SSE 수신, 이벤트 처리, 기기 실행 중계, 대화 저장
│   └── useExtensionSession.ts  # Chrome 확장 설치·연동 상태
├── components
│   ├── cards                   # Metric, Status, List, Action, Component 카드
│   ├── chat                    # 메시지, 입력창, 추천 질문
│   ├── layout                  # 헤더, 대화 목록 사이드바
│   └── floating                # 앱 위에 띄우는 오버레이 화면
├── utils                       # 앱 실행 딥링크, SSO 토큰 브릿지, 화면 이동
└── types/agent.ts              # 이벤트·카드 타입
```

## 시작하기

```bash
cp .env.example .env
npm install
npm run dev
```

| 변수 | 설명 |
|---|---|
| `VITE_AGENT_CORE_URL` | inu-agent-core 주소 (로컬: `http://localhost:8000`) |
| `VITE_DEFAULT_CLIENT` | 기본 서비스 (`INTIP` 또는 `UNIDORM`) |
| `VITE_PORTAL_WEB_URL` | 브라우저 단독 실행 시 이동할 INTIP 웹 주소 |

`npm run build`로 프로덕션 빌드를 만듭니다.

## 관련 저장소

| 저장소 | 역할 |
|---|---|
| [inu-agent-core](https://github.com/inu-appcenter/inu-agent-core) | 에이전트 서버 |
| [inu-action-core](https://github.com/inu-appcenter/inu-action-core) | 기기 실행 중계·검증 코어 |
| [inu-campus-extension](https://github.com/inu-appcenter/inu-campus-extension) | PC용 포털 연동 확장 |

<br />

<div align="center">
  <sub>인천대학교 앱센터 · <a href="https://github.com/inu-appcenter">inu-appcenter</a></sub>
</div>

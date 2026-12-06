/** @type {import('tailwindcss').Config} */

// M3 색 역할을 src/styles/tokens.css의 CSS 변수에 연결한다.
// bg-primary/12 처럼 투명도를 붙일 수 있도록 <alpha-value>를 쓴다.
const role = (name) => `rgb(var(--md-${name}) / <alpha-value>)`;
const ROLES = [
  "primary", "on-primary", "primary-container", "on-primary-container",
  "secondary", "on-secondary", "secondary-container", "on-secondary-container",
  "tertiary", "on-tertiary", "tertiary-container", "on-tertiary-container",
  "error", "on-error", "error-container", "on-error-container",
  "surface", "on-surface", "surface-variant", "on-surface-variant",
  "surface-dim", "surface-bright",
  "surface-container-lowest", "surface-container-low", "surface-container",
  "surface-container-high", "surface-container-highest",
  "outline", "outline-variant",
  "inverse-surface", "inverse-on-surface", "inverse-primary",
  "scrim", "shadow",
  "primary-fixed", "primary-fixed-dim", "on-primary-fixed", "on-primary-fixed-variant",
  "tertiary-fixed", "tertiary-fixed-dim", "on-tertiary-fixed", "on-tertiary-fixed-variant",
];

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      // M3 window size class: compact < 600 ≤ medium < 840 ≤ expanded < 1200 ≤ large
      // 기존 sm/md/lg는 화면을 모두 옮길 때까지 남겨 둔다.
      screens: {
        medium: "600px",
        expanded: "840px",
        large: "1200px",
      },
      colors: {
        ...Object.fromEntries(ROLES.map((r) => [r, role(r)])),
        inu: {
          blue: "rgb(var(--inu-blue) / <alpha-value>)",
          yellow: "rgb(var(--inu-yellow) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          '"Pretendard Variable"', "Pretendard", "-apple-system", "BlinkMacSystemFont",
          "system-ui", '"Apple SD Gothic Neo"', '"Noto Sans KR"', '"Malgun Gothic"', "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      // M3 type scale. 한글은 줄 간격을 M3 기본보다 조금 넓힌다.
      fontSize: {
        "display-sm": ["2.25rem", { lineHeight: "2.75rem", letterSpacing: "-0.02em", fontWeight: "700" }],
        "headline-md": ["1.75rem", { lineHeight: "2.25rem", letterSpacing: "-0.02em", fontWeight: "700" }],
        "headline-sm": ["1.5rem", { lineHeight: "2rem", letterSpacing: "-0.02em", fontWeight: "700" }],
        "title-lg": ["1.375rem", { lineHeight: "1.875rem", letterSpacing: "-0.01em", fontWeight: "700" }],
        "title-md": ["1rem", { lineHeight: "1.5rem", fontWeight: "600" }],
        "title-sm": ["0.875rem", { lineHeight: "1.25rem", fontWeight: "600" }],
        "body-lg": ["1rem", { lineHeight: "1.625rem" }],
        "body-md": ["0.875rem", { lineHeight: "1.375rem" }],
        "body-sm": ["0.75rem", { lineHeight: "1.125rem" }],
        "label-lg": ["0.875rem", { lineHeight: "1.25rem", fontWeight: "600" }],
        "label-md": ["0.75rem", { lineHeight: "1rem", fontWeight: "600" }],
      },
      // M3 shape scale (rounded-shape-lg 등). 알약은 rounded-full.
      borderRadius: {
        "shape-xs": "4px",
        "shape-sm": "8px",
        "shape-md": "12px",
        "shape-lg": "16px",
        "shape-xl": "28px",
      },
      // M3 elevation levels 1–3. 면 색(surface-container-*)이 1차 깊이 표현이고, 그림자는 떠 있는 요소에만.
      boxShadow: {
        "elev-1": "0 1px 2px rgb(var(--md-shadow) / 0.18), 0 1px 3px 1px rgb(var(--md-shadow) / 0.08)",
        "elev-2": "0 1px 2px rgb(var(--md-shadow) / 0.18), 0 2px 6px 2px rgb(var(--md-shadow) / 0.08)",
        "elev-3": "0 4px 8px 3px rgb(var(--md-shadow) / 0.08), 0 1px 3px rgb(var(--md-shadow) / 0.18)",
      },
      // M3 motion tokens
      transitionTimingFunction: {
        standard: "cubic-bezier(0.2, 0, 0, 1)",
        "standard-decel": "cubic-bezier(0, 0, 0, 1)",
        "standard-accel": "cubic-bezier(0.3, 0, 1, 1)",
        emphasized: "cubic-bezier(0.2, 0, 0, 1)",
        "emphasized-decel": "cubic-bezier(0.05, 0.7, 0.1, 1)",
        "emphasized-accel": "cubic-bezier(0.3, 0, 0.8, 0.15)",
      },
      transitionDuration: {
        "short-2": "100ms",
        "short-4": "200ms",
        "medium-2": "300ms",
        "medium-4": "400ms",
        "long-2": "500ms",
      },
      maxWidth: {
        reading: "45rem",
      },
    },
  },
  plugins: [],
};

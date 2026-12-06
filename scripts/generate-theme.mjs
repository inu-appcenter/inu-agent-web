// 인천대 심벌 색으로 Material 3 색 체계를 만들어 src/styles/tokens.css에 쓴다.
// 실행: node scripts/generate-theme.mjs  (devDependency @material/material-color-utilities 필요)
//
// 시드 색(inu.ac.kr/inu/728/subview.do 공식 견본에서 측정)
//   INU Blue   CMYK 100·80·0·5  → #01499B  primary
//   INU Yellow CMYK 0·35·100·0  → #FDAF17  tertiary
// secondary와 neutral은 INU Blue의 색상(hue)에서 채도만 낮춰 만든다.
// 그래서 회색 면에도 아주 옅게 학교 파랑이 묻어난다.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  argbFromHex,
  DynamicScheme,
  Hct,
  MaterialDynamicColors,
  TonalPalette,
} from "@material/material-color-utilities";

// 0.3.0은 Variant enum을 최상위에서 내보내지 않는다. TONAL_SPOT = 2 (M3 기본 톤 배치)
const VARIANT_TONAL_SPOT = 2;

const INU_BLUE = "#01499B";
const INU_YELLOW = "#FDAF17";

const blue = Hct.fromInt(argbFromHex(INU_BLUE));

const palettes = {
  primaryPalette: TonalPalette.fromInt(argbFromHex(INU_BLUE)),
  secondaryPalette: TonalPalette.fromHueAndChroma(blue.hue, 14),
  tertiaryPalette: TonalPalette.fromInt(argbFromHex(INU_YELLOW)),
  neutralPalette: TonalPalette.fromHueAndChroma(blue.hue, 4),
  neutralVariantPalette: TonalPalette.fromHueAndChroma(blue.hue, 8),
};

const ROLES = [
  "primary", "onPrimary", "primaryContainer", "onPrimaryContainer",
  "secondary", "onSecondary", "secondaryContainer", "onSecondaryContainer",
  "tertiary", "onTertiary", "tertiaryContainer", "onTertiaryContainer",
  "error", "onError", "errorContainer", "onErrorContainer",
  "surface", "onSurface", "surfaceVariant", "onSurfaceVariant",
  "surfaceDim", "surfaceBright",
  "surfaceContainerLowest", "surfaceContainerLow", "surfaceContainer",
  "surfaceContainerHigh", "surfaceContainerHighest",
  "outline", "outlineVariant",
  "inverseSurface", "inverseOnSurface", "inversePrimary",
  "scrim", "shadow",
  "primaryFixed", "primaryFixedDim", "onPrimaryFixed", "onPrimaryFixedVariant",
  "tertiaryFixed", "tertiaryFixedDim", "onTertiaryFixed", "onTertiaryFixedVariant",
];

// 라이트 모드의 primary는 톤 40(#265CAF) 대신 INU Blue 원색(톤 32)을 그대로 쓴다.
// 흰 글자 대비가 9:1 이상이라 버튼에 써도 문제없고, 학교 색이 한눈에 보인다.
const LIGHT_OVERRIDES = { primary: argbFromHex(INU_BLUE) };

const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const channels = (argb) => `${(argb >> 16) & 255} ${(argb >> 8) & 255} ${argb & 255}`;

function block(isDark) {
  const scheme = new DynamicScheme({
    sourceColorArgb: argbFromHex(INU_BLUE),
    variant: VARIANT_TONAL_SPOT,
    contrastLevel: 0,
    isDark,
    ...palettes,
  });
  return ROLES.map((role) => {
    const argb = (!isDark && LIGHT_OVERRIDES[role]) || MaterialDynamicColors[role].getArgb(scheme);
    return `  --md-${kebab(role)}: ${channels(argb)};`;
  }).join("\n");
}

const css = `/* 자동 생성 파일. 직접 고치지 말고 scripts/generate-theme.mjs를 실행한다.
   값은 "R G B" 형식이라 rgb(var(--md-primary) / 0.12)처럼 투명도를 붙여 쓴다. */

:root {
  /* 학교 심벌 색 원본. 테마와 상관없이 고정. 로고·마스코트처럼 정체성을 드러내는 곳에만 쓴다. */
  --inu-blue: ${channels(argbFromHex(INU_BLUE))};
  --inu-yellow: ${channels(argbFromHex(INU_YELLOW))};
}

:root,
:root[data-theme="light"] {
  color-scheme: light;
${block(false)}
}

:root[data-theme="dark"] {
  color-scheme: dark;
${block(true)}
}
`;

const out = process.argv[2] ?? fileURLToPath(new URL("../src/styles/tokens.css", import.meta.url));
writeFileSync(out, css);
console.log(`wrote ${out}`);

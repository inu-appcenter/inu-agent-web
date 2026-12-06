import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge가 M3 글자 크기(text-body-md 등)를 색 클래스로 오인하지 않게 알려 준다.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "display-sm", "headline-md", "headline-sm", "title-lg", "title-md", "title-sm",
            "body-lg", "body-md", "body-sm", "label-lg", "label-md",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

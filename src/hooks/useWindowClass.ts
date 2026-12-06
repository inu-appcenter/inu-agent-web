import { useEffect, useState } from "react";

/** M3 window size class. tailwind.config.js의 medium/expanded 브레이크포인트와 같은 값이다. */
export type WindowClass = "compact" | "medium" | "expanded";

const MEDIUM = "(min-width: 600px)";
const EXPANDED = "(min-width: 840px)";

function read(): WindowClass {
  if (window.matchMedia(EXPANDED).matches) return "expanded";
  if (window.matchMedia(MEDIUM).matches) return "medium";
  return "compact";
}

export function useWindowClass(): WindowClass {
  const [value, setValue] = useState<WindowClass>(read);

  useEffect(() => {
    const queries = [window.matchMedia(MEDIUM), window.matchMedia(EXPANDED)];
    const update = () => setValue(read());
    queries.forEach((q) => q.addEventListener("change", update));
    return () => queries.forEach((q) => q.removeEventListener("change", update));
  }, []);

  return value;
}

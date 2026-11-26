import { cookies, headers } from "next/headers";
import type { Lang } from "./dict";

/** Language from the `lang` cookie, falling back to the browser's Accept-Language. */
export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get("lang")?.value;
  if (c === "zh" || c === "en") return c;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^zh/i.test(accept) || !/^en/i.test(accept) ? "zh" : "en";
}

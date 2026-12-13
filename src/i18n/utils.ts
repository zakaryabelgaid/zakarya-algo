import { defaultLang, ui, type Lang, type UIKey } from "./ui";

const langCodes = Object.keys(ui) as Lang[];

function toLang(value: string | undefined): Lang {
  return value && langCodes.includes(value as Lang) ? (value as Lang) : defaultLang;
}

export function getLangFromUrl(url: URL): Lang {
  const first = url.pathname.split("/").filter(Boolean)[0];
  return toLang(first);
}

export function getLangFromId(id: string): Lang {
  return toLang(id.split("/")[0]);
}

export function getLangFromEntry(entry: { id: string; filePath?: string }): Lang {
  const source = (entry.filePath ?? entry.id).replaceAll("\\", "/");
  return toLang(source.split("/").find((part) => langCodes.includes(part as Lang)));
}

export function useTranslations(lang: Lang) {
  return function t(key: UIKey): string {
    return (ui[lang] as Record<string, string>)[key] ?? ui[defaultLang][key];
  };
}

export function localizePath(path: string, lang: Lang): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (clean === "/") return `/${lang}/`;
  return `/${lang}${clean}`;
}

export function switchLangPath(pathname: string, lang: Lang): string {
  const parts = pathname.split("/").filter(Boolean);
  if (langCodes.includes(parts[0] as Lang)) {
    parts[0] = lang;
  } else {
    parts.unshift(lang);
  }
  const trailing = pathname.endsWith("/") || parts.length === 0 ? "/" : "";
  return `/${parts.join("/")}${trailing}`;
}

export function formatNumber(value: number, lang: Lang): string {
  // Western digits in both languages (Algerian usage).
  return new Intl.NumberFormat(lang === "ar" ? "en" : lang, {
    useGrouping: false,
  }).format(value);
}

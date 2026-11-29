import { isValid, parse } from "date-fns";
import { enUS, es } from "date-fns/locale";

export function parsePublishedDate(value: string): Date | null {
  const clean = value.trim();

  if (!clean) return null;

  if (/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(clean)) {
    const parsed = new Date(clean);
    return isValid(parsed) ? parsed : null;
  }

  const attempts = [
    { format: "MMM d, yyyy", locale: enUS },
    { format: "MMM d yyyy", locale: enUS },
    { format: "d MMM, yyyy", locale: es },
    { format: "d MMM yyyy", locale: es },
    { format: "d MMMM yyyy", locale: es },
    { format: "d 'de' MMMM 'de' yyyy", locale: es },
    { format: "MMMM d, yyyy", locale: es },
  ];

  for (const { format, locale } of attempts) {
    const parsed = parse(clean, format, new Date(), { locale });
    if (isValid(parsed)) {
      return new Date(
        Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()),
      );
    }
  }

  return null;
}

export function cleanText(value?: string | null): string {
  if (!value) return "";
  return value
    .replaceAll(/\u00A0/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036f]/g, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

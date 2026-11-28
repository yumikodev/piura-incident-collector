export function cleanText(value?: string | null): string {
	if (!value) return "";
	return value
		.replace(/\u00A0/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
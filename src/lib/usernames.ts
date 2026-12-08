export function normalizeUsername(value: string) {
  return value
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "-");
}

export function suggestUsernameFromCompanyName(value: string) {
  const words =
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? [];
  const [firstWord, ...remainingWords] = words;
  if (!firstWord) return "";

  return `${firstWord.slice(0, 4)}${remainingWords.join("")}`.slice(0, 64);
}

export function suggestUsernameFromFullName(value: string) {
  const words =
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .match(/[a-z0-9]+/g) ?? [];
  const [firstName, ...remainingNames] = words;
  if (!firstName) return "";
  const lastName = remainingNames.at(-1);
  return `${firstName}${lastName?.slice(0, 2) ?? ""}`.slice(0, 64);
}

export function isValidUsername(value: string) {
  return /^[a-z0-9][a-z0-9._-]{2,63}$/.test(value);
}

export function usernameToAuthEmail(username: string) {
  return `${username}@accounts.crm-ticketing.invalid`;
}

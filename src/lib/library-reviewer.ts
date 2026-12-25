export function getReviewerEmails(): string[] {
  const raw = process.env.LIBRARY_REVIEWER_EMAILS ?? '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isLibraryReviewer(email: string | undefined | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  const allowed = getReviewerEmails();

  if (allowed.length === 0 && process.env.NODE_ENV !== 'production') {
    return true;
  }

  return allowed.includes(normalized);
}
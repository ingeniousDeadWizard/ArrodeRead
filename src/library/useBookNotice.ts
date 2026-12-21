import { useCallback, useEffect, useState } from 'react';

export const libraryMessages = {
  added: 'Book added to Library.',
  removed: 'Book removed from Library. Original file unchanged.',
  addFailed: 'Couldn’t add the book to Library. Try again.',
  removeFailed: 'Couldn’t remove the book from Library. Try again.',
};

export function useBookNotice() {
  const [notice, setNotice] = useState<{ text: string }>();

  // A second book can produce the same text. Give each action a full timeout.
  const notify = useCallback((text: string) => {
    setNotice(text ? { text } : undefined);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  return { message: notice?.text, notify };
}

import registry from '../../android/app/src/main/assets/bookFormats.json';

export type Format = keyof typeof registry;
export const formats = Object.keys(registry) as Format[];
export const defaultDiscovery = formats.filter(
  format => registry[format].discover,
);
// The installed two-format APK may still be using the same Metro server.
export const legacyFormats: Format[] = ['EPUB', 'PDF'];

export function pickerTypes(supported: Format[]) {
  const types = supported.flatMap(format => registry[format].types);
  // Some providers label FB2 and ZIP files as generic binary data.
  if (supported.includes('FB2')) types.push('application/octet-stream');
  return types;
}

export function identifyBook(
  name: string | null,
  type: string | null,
  supported: Format[],
) {
  const filename = name?.trim();
  const format = supported.find(key =>
    filename?.toUpperCase().endsWith('.' + key),
  );
  if (format) {
    const generic = type === 'application/octet-stream' || type === null;
    if (!generic && !registry[format].types.includes(type)) return;
    return {
      format,
      title: filename?.slice(0, -format.length - 1).trim() || format,
    };
  }
  // Only unambiguous MIME types can stand in for a missing filename.
  if (
    !filename &&
    (type === 'application/pdf' || type === 'application/epub+zip')
  ) {
    const key = supported.find(entry => registry[entry].types.includes(type));
    if (key) return { format: key, title: key };
  }
}

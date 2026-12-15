import { studioIconUrl } from "../lib/icons";

/** Renders one of the desktop controller's bitmap icons. */
export default function StudioIcon({ name, size, className = "", alt = "" }) {
  const url = studioIconUrl(name);
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={`studio-icon ${className}`}
      src={url}
      alt={alt}
      width={size || undefined}
      height={size || undefined}
      style={size ? { width: size, height: size } : undefined}
      draggable={false}
    />
  );
}

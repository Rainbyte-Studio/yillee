import React from 'react';
import { isValidWorkspaceLogoImage } from '../lib/workspaceAvatar';

/** Workspace avatar: the uploaded image when there is one, otherwise the monogram. */
export function WorkspaceAvatar({
  logoImage,
  logoText,
  name,
  className = 'w-8 h-8 rounded-lg text-xs',
}: {
  logoImage?: string | null;
  logoText?: string | null;
  name?: string | null;
  className?: string;
}) {
  if (logoImage && isValidWorkspaceLogoImage(logoImage)) {
    return (
      <img
        src={logoImage}
        alt={name ? `${name} avatar` : 'Workspace avatar'}
        className={`${className} object-cover shrink-0 bg-[var(--surface-subtle)]`}
        draggable={false}
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className={`${className} bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-display font-semibold flex items-center justify-center shrink-0`}
    >
      {logoText || 'WS'}
    </div>
  );
}

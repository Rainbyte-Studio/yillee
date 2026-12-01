import React from 'react';

const CHUNK_RELOAD_FLAG = 'yillee:chunk-reload-at';

/**
 * After a new deploy, an open tab may request a code chunk that no longer exists.
 * Reload once (at most every 60 s) so the tab picks up the new build instead of breaking.
 */
async function loadWithDeployRecovery<M>(loader: () => Promise<M>): Promise<M> {
  try {
    return await loader();
  } catch (err) {
    try {
      const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_FLAG) || 0);
      if (Date.now() - last > 60_000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_FLAG, String(Date.now()));
        window.location.reload();
        return new Promise<M>(() => undefined);
      }
    } catch {
      // sessionStorage unavailable: fall through and surface the error.
    }
    throw err;
  }
}

function SectionLoadingFallback() {
  return (
    <div className="w-full py-16 flex items-center justify-center" role="status" aria-live="polite">
      <span className="h-5 w-5 rounded-full border-2 border-zinc-300 border-t-zinc-700 dark:border-zinc-700 dark:border-t-zinc-200 animate-spin" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/**
 * Lazily loads a named export of a module and renders it inside its own Suspense
 * boundary, so callers can use it exactly like the eagerly imported component.
 * Use `fallback: 'none'` for modals so nothing flashes while the chunk loads.
 */
export function lazyNamed<M, K extends keyof M>(
  loader: () => Promise<M>,
  key: K,
  options?: { fallback?: 'section' | 'none' }
) {
  const fallback = options?.fallback === 'none' ? null : <SectionLoadingFallback />;
  type Props = M[K] extends React.ComponentType<infer P> ? P : never;
  const Lazy = React.lazy(async () => {
    const mod = await loadWithDeployRecovery(loader);
    return { default: mod[key] as unknown as React.ComponentType<Props> };
  });
  function LazyNamedComponent(props: Props) {
    return (
      <React.Suspense fallback={fallback}>
        <Lazy {...(props as React.JSX.IntrinsicAttributes & Props)} />
      </React.Suspense>
    );
  }
  LazyNamedComponent.displayName = `Lazy(${String(key)})`;
  return LazyNamedComponent;
}

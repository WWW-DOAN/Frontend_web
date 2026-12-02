'use client';

import * as React from 'react';
import createCache from '@emotion/cache';
import { useServerInsertedHTML } from 'next/navigation';
import { CacheProvider } from '@emotion/react';
import { ThemeProvider } from '@mui/material/styles';
import { buildAppTheme, useResolvedThemeMode } from '@/src/common/theme/appTheme';
import { useThemeStore } from '@/src/common/store/useThemeStore';

export default function EmotionRegistry({ children }: { children: React.ReactNode }) {
  const cache = React.useMemo(() => createCache({ key: 'mui', prepend: true }), []);
  const isServerInsertedHTML = React.useRef(false);
  const { resolved, mounted } = useResolvedThemeMode();
  const theme = React.useMemo(() => buildAppTheme(resolved), [resolved]);

  React.useEffect(() => {
    const persistence = useThemeStore.persist;
    if (!persistence) return;
    const syncPreference = (event: StorageEvent) => {
      if (
        event.storageArea === window.localStorage &&
        (event.key === persistence.getOptions().name || event.key === null)
      ) {
        void persistence.rehydrate();
      }
    };
    window.addEventListener('storage', syncPreference);
    return () => window.removeEventListener('storage', syncPreference);
  }, []);

  // Keep the document root in sync so plain CSS (globals.css tokens) and the
  // browser's native widgets (scrollbars, form controls) follow the theme too.
  React.useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;
  }, [resolved, mounted]);

  useServerInsertedHTML(() => {
    if (isServerInsertedHTML.current) return null;
    isServerInsertedHTML.current = true;
    const names = Object.keys(cache.inserted);
    if (names.length === 0) return null;
    let styles = '';
    for (const name of names) {
      const style = (cache.inserted as any)[name];
      if (typeof style === 'string') styles += style;
    }
    return (
      <style key={cache.key} data-emotion={`${cache.key} ${names.join(' ')}`}
        dangerouslySetInnerHTML={{ __html: styles }} />
    );
  });

  return (
    <CacheProvider value={cache}>
      <ThemeProvider theme={theme}>
        {children}
      </ThemeProvider>
    </CacheProvider>
  );
}

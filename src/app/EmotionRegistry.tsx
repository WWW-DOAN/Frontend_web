'use client';

import * as React from 'react';
import createCache from '@emotion/cache';
import { useServerInsertedHTML } from 'next/navigation';
import { CacheProvider } from '@emotion/react';
import { ThemeProvider, createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    primary: {
      main: '#0068ff',
      dark: '#005ae0',
      light: '#e5f1ff',
    },
    secondary: {
      main: '#0068ff',
    },
    background: {
      default: '#f4f6f8',
      paper: '#ffffff',
    },
    text: {
      primary: '#1f1f1f',
      secondary: '#66717f',
    },
    divider: '#e4e8ed',
  },
  shape: {
    borderRadius: 10,
  },
  typography: {
    fontFamily: '"Segoe UI", "Inter", system-ui, -apple-system, sans-serif',
    button: {
      textTransform: 'none',
    },
  },
});

export default function EmotionRegistry({ children }: { children: React.ReactNode }) {
  const cache = React.useMemo(() => createCache({ key: 'mui', prepend: true }), []);
  const isServerInsertedHTML = React.useRef(false);

  useServerInsertedHTML(() => {
    if (isServerInsertedHTML.current) {
      return null;
    }
    isServerInsertedHTML.current = true;

    const names = Object.keys(cache.inserted);
    if (names.length === 0) {
      return null;
    }

    let styles = '';
    for (const name of names) {
      const style = (cache.inserted as any)[name];
      if (typeof style === 'string') {
        styles += style;
      }
    }

    return (
      <style
        key={cache.key}
        data-emotion={`${cache.key} ${names.join(' ')}`}
        dangerouslySetInnerHTML={{ __html: styles }}
      />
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

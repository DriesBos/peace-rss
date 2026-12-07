'use client';

import { useEffect } from 'react';
import { applyFontFamily, getStoredFontFamily } from '@/lib/fontFamily';
import { applyNavStyle, getStoredNavStyle } from '@/lib/navStyle';
import { applyAccentColor, getStoredAccentColor } from '@/lib/accentColor';

export function FontFamilyController() {
  useEffect(() => {
    applyFontFamily(getStoredFontFamily());
    // The menu style (Glass / Dark) is a display preference too.
    applyNavStyle(getStoredNavStyle());
    applyAccentColor(getStoredAccentColor());
  }, []);

  return null;
}

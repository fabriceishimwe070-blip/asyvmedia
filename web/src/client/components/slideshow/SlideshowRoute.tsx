'use client';

import { useState } from 'react';
import { SlideshowStudio } from './SlideshowStudio';

/** Standalone entry point; the feed renders the same component in a dialog. */
export function SlideshowRoute() {
  const [open, setOpen] = useState(true);
  return (
    <main style={{ padding: 24 }}>
      <h1>Slideshow Studio</h1>
      <button type="button" className="asyvssl-btn primary" onClick={() => setOpen(true)}>
        Open Slideshow Studio
      </button>
      <SlideshowStudio open={open} onClose={() => setOpen(false)} />
    </main>
  );
}

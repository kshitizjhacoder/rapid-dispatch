import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, vi } from 'vitest';

// Leaflet needs real layout and canvas; jsdom has neither. Map rendering is checked in the browser.
vi.mock('@/components/map/BaseMap', () => ({
  BaseMap: ({ label }: { label: string }) => createElement('div', { role: 'region', 'aria-label': label }),
}));

afterEach(() => {
  cleanup();
  localStorage.clear();
});

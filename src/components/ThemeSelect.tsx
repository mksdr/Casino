import { useSyncExternalStore } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

const root = document.documentElement;

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(root, { attributeFilter: ['data-mode'] });
  return () => observer.disconnect();
}

function choose(mode: string) {
  root.dataset.mode = mode;
  window.dispatchEvent(new Event('grand-felt:theme'));
  try {
    localStorage.setItem('grand-felt.theme', mode);
  } catch {
    // The current tab still works when storage is blocked.
  }
}

export function ThemeSelect() {
  const mode = useSyncExternalStore(subscribe, () => root.dataset.mode);
  const Icon = mode === 'dark' ? Moon : mode === 'light' ? Sun : Monitor;
  return (
    <label className="theme-select" title="화면 테마">
      <Icon size={14} aria-hidden="true" />
      <select aria-label="화면 테마" value={mode} onChange={(e) => choose(e.target.value)}>
        <option value="system">시스템</option>
        <option value="light">라이트</option>
        <option value="dark">다크</option>
      </select>
    </label>
  );
}

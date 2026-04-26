import { useEffect, useState } from 'react';

interface Tweaks {
  dark: boolean;
  accent: string;
  tickSpeedMs: number;
  density: 'compact' | 'regular' | 'comfy';
  showProximity: boolean;
}

export const ACCENT_PRESETS: { value: string; label: string }[] = [
  { value: '#5eead4', label: 'phosphor' },
  { value: '#a3e635', label: 'lime' },
  { value: '#fb923c', label: 'amber' },
  { value: '#f472b6', label: 'magenta' },
  { value: '#60a5fa', label: 'azure' },
];

interface Props {
  tweaks: Tweaks;
  onChange: (patch: Partial<Tweaks>) => void;
  authProviders: string[];
  onSetKey: (provider: string, apiKey: string) => Promise<void>;
}

export function TweaksPanel({ tweaks, onChange, authProviders, onSetKey }: Props) {
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState('anthropic');
  const [savingKey, setSavingKey] = useState(false);

  return (
    <>
      <button
        type="button"
        className="tweaks-fab"
        style={{ ['--accent' as any]: tweaks.accent }}
        onClick={() => setOpen((v) => !v)}
        title={open ? 'Close tweaks' : 'Open tweaks'}
      >⚙</button>
      {open && (
        <div className="tweaks-panel">
          <div className="tweaks-hd">
            <b>Tweaks</b>
            <button className="btn btn-x" onClick={() => setOpen(false)}>✕</button>
          </div>

          <Section label="API keys" />
          <div className="tweaks-row">
            <div className="tweaks-lbl">Configured: {authProviders.length ? authProviders.join(', ') : '—'}</div>
          </div>
          <div className="tweaks-row">
            <select
              className="tweaks-input"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
            >
              <option value="anthropic">anthropic</option>
              <option value="openai">openai</option>
              <option value="google">google</option>
              <option value="groq">groq</option>
              <option value="xai">xai</option>
              <option value="openrouter">openrouter</option>
            </select>
            <input
              type="password"
              className="tweaks-input"
              placeholder="paste API key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <button
              className="btn btn-primary"
              style={{ ['--accent' as any]: tweaks.accent }}
              disabled={!apiKey || savingKey}
              onClick={async () => {
                setSavingKey(true);
                try { await onSetKey(provider, apiKey); setApiKey(''); }
                finally { setSavingKey(false); }
              }}
            >save</button>
          </div>

          <Section label="Theme" />
          <div className="tweaks-row tweaks-row-h">
            <span className="tweaks-lbl">Dark mode</span>
            <button
              type="button"
              className="tweaks-toggle"
              data-on={tweaks.dark ? '1' : '0'}
              onClick={() => onChange({ dark: !tweaks.dark })}
            ><i /></button>
          </div>
          <div className="tweaks-row tweaks-row-h">
            <span className="tweaks-lbl">Accent</span>
            <input
              type="color"
              className="tweaks-swatch"
              value={tweaks.accent}
              onChange={(e) => onChange({ accent: e.target.value })}
            />
          </div>
          <div className="tweaks-row">
            <div className="tweaks-lbl">Accent presets</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => onChange({ accent: p.value })}
                  title={p.label}
                  style={{
                    width: 28, height: 22, borderRadius: 4, padding: 0,
                    border: tweaks.accent.toLowerCase() === p.value ? '2px solid #29261b' : '0.5px solid rgba(0,0,0,.15)',
                    background: p.value, cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>

          <Section label="Layout" />
          <div className="tweaks-row tweaks-row-h">
            <span className="tweaks-lbl">Density</span>
            <select
              className="tweaks-input"
              value={tweaks.density}
              onChange={(e) => onChange({ density: e.target.value as Tweaks['density'] })}
            >
              <option value="compact">compact</option>
              <option value="regular">regular</option>
              <option value="comfy">comfy</option>
            </select>
          </div>
        </div>
      )}
    </>
  );
}

function Section({ label }: { label: string }) {
  return <div className="tweaks-sect">{label}</div>;
}

export function useTweaks(): [Tweaks, (patch: Partial<Tweaks>) => void] {
  const [t, setT] = useState<Tweaks>({
    dark: true, accent: '#fb923c', tickSpeedMs: 1600, density: 'comfy', showProximity: true,
  });

  useEffect(() => {
    fetch('/api/config').then((r) => r.ok ? r.json() : null).then((cfg) => {
      if (cfg?.tweaks) setT((prev) => ({ ...prev, ...cfg.tweaks }));
    }).catch(() => undefined);
  }, []);

  const onChange = (patch: Partial<Tweaks>) => {
    setT((prev) => {
      const next = { ...prev, ...patch };
      fetch('/api/config', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tweaks: next }),
      }).catch(() => undefined);
      return next;
    });
  };

  return [t, onChange];
}

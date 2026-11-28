import type { Stats } from '../calc/types';

interface StatBarProps {
  stats: Stats;
  upgradeLevel: number;
  twoHanding: boolean;
  onStatsChange: (stats: Stats) => void;
  onUpgradeLevelChange: (level: number) => void;
  onTwoHandingChange: (val: boolean) => void;
}

const STAT_LABELS: { key: keyof Stats; label: string }[] = [
  { key: 'str', label: 'STR' },
  { key: 'dex', label: 'DEX' },
  { key: 'int', label: 'INT' },
  { key: 'fth', label: 'FTH' },
  { key: 'lck', label: 'LCK' },
];

export function StatBar({
  stats,
  upgradeLevel,
  twoHanding,
  onStatsChange,
  onUpgradeLevelChange,
  onTwoHandingChange,
}: StatBarProps) {
  const setStat = (key: keyof Stats, value: number) => {
    const clamped = Math.max(1, Math.min(99, value || 1));
    onStatsChange({ ...stats, [key]: clamped });
  };

  return (
    <div class="stat-bar">
      <div class="stat-inputs">
        {STAT_LABELS.map(({ key, label }) => (
          <label key={key} class="stat-field">
            <span class="stat-label">{label}</span>
            <input
              type="number"
              min={1}
              max={99}
              value={stats[key]}
              onInput={(e) => setStat(key, parseInt((e.target as HTMLInputElement).value))}
            />
          </label>
        ))}
      </div>
      <div class="stat-controls">
        <label class="stat-field">
          <span class="stat-label">+Level</span>
          <input
            type="range"
            min={0}
            max={10}
            value={upgradeLevel}
            onInput={(e) => onUpgradeLevelChange(parseInt((e.target as HTMLInputElement).value))}
          />
          <span class="upgrade-value">+{upgradeLevel}</span>
        </label>
        <label class="two-hand-toggle">
          <input
            type="checkbox"
            checked={twoHanding}
            onChange={(e) => onTwoHandingChange((e.target as HTMLInputElement).checked)}
          />
          <span>2H</span>
        </label>
      </div>
    </div>
  );
}

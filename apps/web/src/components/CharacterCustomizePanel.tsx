import {
  BACKPACK_COLOR_PRESETS,
  HAIR_COLOR_PRESETS,
  SHIRT_COLOR_PRESETS,
  SKIN_TONE_PRESETS,
  type CharacterCustomization,
  type GenderOption,
  type GraphicsQuality,
} from '../game/types.ts';

interface CharacterCustomizePanelProps {
  value: CharacterCustomization;
  onChange: (next: CharacterCustomization) => void;
  quality: GraphicsQuality;
  onChangeQuality: (next: GraphicsQuality) => void;
  compact?: boolean;
}

export function CharacterCustomizePanel({
  value,
  onChange,
  quality,
  onChangeQuality,
  compact = false,
}: CharacterCustomizePanelProps) {
  const update = <K extends keyof CharacterCustomization>(
    key: K,
    nextVal: CharacterCustomization[K],
  ) => {
    onChange({ ...value, [key]: nextVal });
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Name & Gender */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="custom-student-name" className="block text-xs font-medium text-stone-400">
            Student Name
          </label>
          <input
            id="custom-student-name"
            type="text"
            maxLength={20}
            value={value.name}
            onChange={(e) => update('name', e.target.value)}
            placeholder="Aarav"
            className="mt-1.5 w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-sm text-stone-100 placeholder-stone-500 focus:border-amber-500 focus:outline-none"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-stone-400">Adult Student Character</span>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-lg bg-stone-950 p-1">
            {(['male', 'female'] as GenderOption[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => update('gender', g)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  value.gender === g
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:bg-stone-800'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color Pickers */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <SwatchGroup
          label="Skin Tone"
          presets={SKIN_TONE_PRESETS}
          selected={value.skinColor}
          onSelect={(hex) => update('skinColor', hex)}
        />
        <SwatchGroup
          label="Uniform / Hoodie"
          presets={SHIRT_COLOR_PRESETS}
          selected={value.shirtColor}
          onSelect={(hex) => update('shirtColor', hex)}
        />
        <SwatchGroup
          label="Hair Color"
          presets={HAIR_COLOR_PRESETS}
          selected={value.hairColor}
          onSelect={(hex) => update('hairColor', hex)}
        />
        <SwatchGroup
          label="Student Backpack"
          presets={BACKPACK_COLOR_PRESETS}
          selected={value.backpackColor}
          onSelect={(hex) => update('backpackColor', hex)}
        />
      </div>

      {/* Graphics Quality */}
      <div>
        <span className="block text-xs font-medium text-stone-400">Graphics Quality</span>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-stone-950 p-1">
          {(['low', 'medium', 'high'] as GraphicsQuality[]).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeQuality(preset)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                quality === preset
                  ? 'bg-stone-100 text-stone-950'
                  : 'text-stone-400 hover:bg-stone-800 hover:text-stone-200'
              }`}
            >
              {preset}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function SwatchGroup({
  label,
  presets,
  selected,
  onSelect,
}: {
  label: string;
  presets: Array<{ label: string; hex: string }>;
  selected: string;
  onSelect: (hex: string) => void;
}) {
  return (
    <div>
      <span className="block text-xs font-medium text-stone-400">{label}</span>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {presets.map((p) => {
          const active = selected.toLowerCase() === p.hex.toLowerCase();
          return (
            <button
              key={p.hex}
              type="button"
              title={p.label}
              aria-label={`${label}: ${p.label}`}
              onClick={() => onSelect(p.hex)}
              className={`h-7 w-7 rounded-md border transition-transform ${
                active
                  ? 'scale-110 border-amber-400 ring-2 ring-amber-400/50'
                  : 'border-stone-700 hover:scale-105'
              }`}
              style={{ backgroundColor: p.hex }}
            />
          );
        })}
      </div>
    </div>
  );
}

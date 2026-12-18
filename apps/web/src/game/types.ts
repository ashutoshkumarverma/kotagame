export type GenderOption = 'male' | 'female';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type AnimationState = 'idle' | 'walk' | 'run' | 'jump' | 'land' | 'sit';

export interface CharacterCustomization {
  name: string;
  gender: GenderOption;
  skinColor: string;
  shirtColor: string;
  hairColor: string;
  backpackColor: string;
}

export const DEFAULT_CHARACTER_CUSTOMIZATION: CharacterCustomization = {
  name: 'Aarav',
  gender: 'male',
  skinColor: '#D49E7A',
  shirtColor: '#F59E0B',
  hairColor: '#1F1B18',
  backpackColor: '#1E293B',
};

export const SKIN_TONE_PRESETS = [
  { label: 'Warm Fair', hex: '#E6B89C' },
  { label: 'Wheatish', hex: '#D49E7A' },
  { label: 'Golden Tan', hex: '#B97F56' },
  { label: 'Deep Brown', hex: '#8A5638' },
];

export const SHIRT_COLOR_PRESETS = [
  { label: 'Kota Amber', hex: '#F59E0B' },
  { label: 'Sankalp Sky', hex: '#0284C7' },
  { label: 'Reso Emerald', hex: '#059669' },
  { label: 'Crimson Hoodie', hex: '#E11D48' },
  { label: 'Slate Charcoal', hex: '#475569' },
];

export const HAIR_COLOR_PRESETS = [
  { label: 'Jet Black', hex: '#1F1B18' },
  { label: 'Espresso', hex: '#3B281E' },
  { label: 'Auburn', hex: '#6B3424' },
];

export const BACKPACK_COLOR_PRESETS = [
  { label: 'Navy Slate', hex: '#1E293B' },
  { label: 'Olive Canvas', hex: '#3F6212' },
  { label: 'Rust Red', hex: '#991B1B' },
  { label: 'Mustard Pack', hex: '#B45309' },
];

export interface InteractableProp {
  id: string;
  kind: 'sit' | 'info';
  label: string;
  description: string;
  isPlaceholderProp?: boolean;
  position: { x: number; y: number; z: number };
  sitHeading?: number;
  radius: number;
}

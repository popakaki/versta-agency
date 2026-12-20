// Цветовые роли 3D-моделей. Используются и генератором, и интерактивным вьюером.
export const PALETTES = {
  electric: {
    label: 'Электрик',
    primary: '#1F4BFF',
    accent: '#D8FF3E',
    secondary: '#F5F1E8',
    base: '#0B1220',
  },
  lime: {
    label: 'Лайм',
    primary: '#D8FF3E',
    accent: '#1F4BFF',
    secondary: '#F5F1E8',
    base: '#0B1220',
  },
  graphite: {
    label: 'Графит',
    primary: '#3B465B',
    accent: '#D8FF3E',
    secondary: '#EEF1F6',
    base: '#0B1220',
  },
  coral: {
    label: 'Коралл',
    primary: '#FF6B3D',
    accent: '#FFD43B',
    secondary: '#FFF4E5',
    base: '#2A1915',
  },
};

export const DEFAULT_PALETTE = 'electric';

export const ROLE_STYLE = {
  primary: { roughness: 0.26, metalness: 0.06, clearcoat: 0.65, clearcoatRoughness: 0.2, envMapIntensity: 1.1 },
  accent: { roughness: 0.19, metalness: 0.08, clearcoat: 0.82, clearcoatRoughness: 0.14, envMapIntensity: 1.15 },
  secondary: { roughness: 0.56, metalness: 0.0, clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 0.8 },
  base: { roughness: 0.42, metalness: 0.16, clearcoat: 0.24, clearcoatRoughness: 0.4, envMapIntensity: 0.9 },
};

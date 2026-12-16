type Palette = Record<string, string>;
type Preset = { dark: Palette; light: Palette };
function palette(values: string[]): Palette {
  const keys = ['primary_color', 'secondary_color', 'background_color', 'surface_color', 'text_color', 'text_secondary', 'accent_color', 'border_color', 'code_background', 'link_color', 'link_hover', 'button_color', 'button_hover', 'button_text'];
  return Object.fromEntries(keys.map((key, index) => [key, values[index]]));
}
export const presets: Record<string, Preset> = {
  navy: {
    dark: palette(['#83adff','#b1caff','#0c1425','#142039','#e8eef9','#a8b7ce','#739cff','#293b59','#0a1120','#95baff','#c0d5ff','#244eb0','#315ec6','#ffffff']),
    light: palette(['#244eb0','#365fb9','#f4f7fc','#ffffff','#17253e','#52647e','#315ec6','#d6e0ef','#eaf0fa','#234ba6','#19377d','#244eb0','#193c91','#ffffff'])
  },
  teal: {
    dark: palette(['#40e0d0','#66e6dd','#1b1b1d','#242526','#e3e3e3','#b4b4b4','#40e0d0','#3a3a3c','#1e1e1e','#66e6dd','#8cf0eb','#08736d','#09635e','#ffffff']),
    light: palette(['#0f766e','#147d75','#f6fbfb','#ffffff','#0f2329','#43616a','#0d766e','#cfe4e2','#ecf7f6','#0f766e','#0b5f59','#0f766e','#0b5f59','#ffffff'])
  },
  violet: {
    dark: palette(['#c4b5fd','#ddd6fe','#171324','#221b35','#f1edf9','#bab0ce','#a78bfa','#3d3353','#120e1c','#c4b5fd','#e9d5ff','#6645b5','#7651cd','#ffffff']),
    light: palette(['#6d28d9','#7c3aed','#f8f6fc','#ffffff','#29213b','#615675','#6d28d9','#e2dbee','#f0eafa','#6d28d9','#5420a8','#6d28d9','#5420a8','#ffffff'])
  },
  ocean: {
    dark: palette(["#a5e5ff","#a5e5ff","#08202d","#103345","#f5f5f5","#c1dce7","#a5e5ff","#637079","#08202d","#a5e5ff","#a5e5ff","#075985","#075985","#ffffff"]),
    light: palette(["#075985","#075985","#f0f9ff","#ffffff","#202020","#16405a","#075985","#b3b8bb","#f0f9ff","#075985","#075985","#075985","#075985","#ffffff"])
  },
  emerald: {
    dark: palette(["#86efac","#86efac","#101f19","#1a3327","#f5f5f5","#badac7","#86efac","#637079","#101f19","#86efac","#86efac","#166534","#166534","#ffffff"]),
    light: palette(["#166534","#166534","#f0fdf4","#ffffff","#202020","#254b35","#166534","#b3b8bb","#f0fdf4","#166534","#166534","#166534","#166534","#ffffff"])
  },
  amber: {
    dark: palette(["#fcd34d","#fcd34d","#241b10","#3a2b17","#f5f5f5","#e5d4ae","#fcd34d","#637079","#241b10","#fcd34d","#fcd34d","#854d0e","#854d0e","#ffffff"]),
    light: palette(["#854d0e","#854d0e","#fffbeb","#ffffff","#202020","#59411b","#854d0e","#b3b8bb","#fffbeb","#854d0e","#854d0e","#854d0e","#854d0e","#ffffff"])
  },
  rose: {
    dark: palette(["#fda4af","#fda4af","#27151e","#3c2130","#f5f5f5","#e8c5d3","#fda4af","#637079","#27151e","#fda4af","#fda4af","#9f1239","#9f1239","#ffffff"]),
    light: palette(["#9f1239","#9f1239","#fff1f2","#ffffff","#202020","#642a40","#9f1239","#b3b8bb","#fff1f2","#9f1239","#9f1239","#9f1239","#9f1239","#ffffff"])
  },
  graphite: {
    dark: palette(["#e5e5e5","#e5e5e5","#151515","#252525","#f5f5f5","#cccccc","#e5e5e5","#637079","#151515","#e5e5e5","#e5e5e5","#454545","#454545","#ffffff"]),
    light: palette(["#404040","#404040","#f5f5f5","#ffffff","#202020","#404040","#404040","#b3b8bb","#f5f5f5","#404040","#404040","#404040","#404040","#ffffff"])
  },
  sepia: {
    dark: palette(["#f1d4a3","#f1d4a3","#2b2118","#3d3024","#f5f5f5","#dfcdb5","#f1d4a3","#637079","#2b2118","#f1d4a3","#f1d4a3","#78512c","#78512c","#ffffff"]),
    light: palette(["#79502a","#79502a","#f7efdc","#fff9ed","#202020","#624a35","#79502a","#b3b8bb","#f7efdc","#79502a","#79502a","#79502a","#79502a","#ffffff"])
  },
  nord: {
    dark: palette(["#a5d6e5","#a5d6e5","#242933","#343e4c","#f5f5f5","#c4d0df","#a5d6e5","#637079","#242933","#a5d6e5","#a5d6e5","#3c566d","#3c566d","#ffffff"]),
    light: palette(["#36566d","#36566d","#eceff4","#ffffff","#202020","#445268","#36566d","#b3b8bb","#eceff4","#36566d","#36566d","#36566d","#36566d","#ffffff"])
  },
  mint: {
    dark: palette(["#99f6d2","#99f6d2","#132823","#203d35","#f5f5f5","#b9e2d2","#99f6d2","#637079","#132823","#99f6d2","#99f6d2","#17634d","#17634d","#ffffff"]),
    light: palette(["#17634d","#17634d","#effcf7","#ffffff","#202020","#31594a","#17634d","#b3b8bb","#effcf7","#17634d","#17634d","#17634d","#17634d","#ffffff"])
  },
  copper: {
    dark: palette(["#ffb795","#ffb795","#281a16","#402a22","#f5f5f5","#e5c4b4","#ffb795","#687780","#281a16","#ffb795","#ffb795","#8c3821","#8c3821","#ffffff"]),
    light: palette(["#963d24","#963d24","#fff5ee","#ffffff","#202020","#69483c","#963d24","#9ca3af","#fff5ee","#963d24","#963d24","#963d24","#963d24","#ffffff"])
  },
  plum: {
    dark: palette(["#f0b5ed","#f0b5ed","#251728","#39233d","#f5f5f5","#dfc4df","#f0b5ed","#687780","#251728","#f0b5ed","#f0b5ed","#80347b","#80347b","#ffffff"]),
    light: palette(["#80347b","#80347b","#fff4ff","#ffffff","#202020","#674263","#80347b","#9ca3af","#fff4ff","#80347b","#80347b","#80347b","#80347b","#ffffff"])
  },
  olive: {
    dark: palette(["#d5e59b","#d5e59b","#23271a","#343a25","#f5f5f5","#cdd7b4","#d5e59b","#687780","#23271a","#d5e59b","#d5e59b","#4b611d","#4b611d","#ffffff"]),
    light: palette(["#4b611d","#4b611d","#f5f7e9","#ffffff","#202020","#535e37","#4b611d","#9ca3af","#f5f7e9","#4b611d","#4b611d","#4b611d","#4b611d","#ffffff"])
  },
  indigo: {
    dark: palette(["#a5b4fc","#a5b4fc","#14172c","#24294a","#f5f5f5","#c8cee9","#a5b4fc","#687780","#14172c","#a5b4fc","#a5b4fc","#4338a0","#4338a0","#ffffff"]),
    light: palette(["#4338a0","#4338a0","#f4f4ff","#ffffff","#202020","#43486e","#4338a0","#9ca3af","#f4f4ff","#4338a0","#4338a0","#4338a0","#4338a0","#ffffff"])
  },
  sand: {
    dark: palette(["#efdfc0","#efdfc0","#29251f","#3d362c","#f5f5f5","#dfd2bd","#efdfc0","#687780","#29251f","#efdfc0","#efdfc0","#765631","#765631","#ffffff"]),
    light: palette(["#765631","#765631","#f9f4e9","#fffdf7","#202020","#65543e","#765631","#9ca3af","#f9f4e9","#765631","#765631","#765631","#765631","#ffffff"])
  },
  ice: {
    dark: palette(["#b5f0f7","#b5f0f7","#18262c","#283b43","#f5f5f5","#c7dce1","#b5f0f7","#687780","#18262c","#b5f0f7","#b5f0f7","#155e75","#155e75","#ffffff"]),
    light: palette(["#155e75","#155e75","#f1fafc","#ffffff","#202020","#385761","#155e75","#9ca3af","#f1fafc","#155e75","#155e75","#155e75","#155e75","#ffffff"])
  },
  contrast: {
    dark: palette(['#ffff00','#ffffff','#000000','#101010','#ffffff','#e5e5e5','#ffff00','#aaaaaa','#080808','#ffff00','#ffffff','#ffff00','#ffffff','#000000']),
    light: palette(['#000080','#000000','#ffffff','#f7f7f7','#000000','#222222','#000080','#555555','#f0f0f0','#000080','#000000','#000080','#000000','#ffffff'])
  },
  slate: {
    dark: palette(['#bac9df','#d4e0f0','#111827','#1e293b','#edf2f7','#a8b5c8','#a5b8d2','#38465b','#0d1523','#c1d4ef','#ffffff','#475569','#56667c','#ffffff']),
    light: palette(['#475569','#52647c','#f5f7fa','#ffffff','#1e293b','#526174','#475569','#d6dee9','#eaf0f6','#334155','#1e293b','#475569','#334155','#ffffff'])
  }
};

export function resolveTheme(input: Record<string, any> = {}) {
  const name = input.preset ?? 'teal';
  if (!Object.hasOwn(presets, name)) throw new Error('Unknown theme.preset: ' + String(name) + '. Choose ' + Object.keys(presets).join(', ') + '.');
  const preset = presets[name];
  const merge = (mode: 'dark' | 'light') => {
    const result = { ...preset[mode] };
    const custom = input[mode] ?? {};
    for (const key of Object.keys(result)) {
      if (custom[key] === undefined) continue;
      if (typeof custom[key] !== 'string' || !/^#[0-9a-f]{6}$/i.test(custom[key])) throw new Error('theme.' + mode + '.' + key + ' must be a six-digit hex color');
      result[key] = custom[key];
    }
    return result;
  };
  return { ...input, preset: name, default: input.default === 'light' ? 'light' : 'dark', toggle_enabled: input.toggle_enabled === true, dark: merge('dark'), light: merge('light') };
}

export const paletteLabels: Record<string, string> = {
  "navy": "Midnight blue",
  "teal": "Teal",
  "violet": "Violet",
  "slate": "Slate",
  "contrast": "High contrast",
  "ocean": "Ocean",
  "emerald": "Emerald",
  "amber": "Amber",
  "rose": "Rose",
  "graphite": "Graphite",
  "sepia": "Sepia",
  "nord": "Nord",
  "mint": "Mint",
  "copper": "Copper",
  "plum": "Plum",
  "olive": "Olive",
  "indigo": "Indigo",
  "sand": "Sand",
  "ice": "Ice"
};

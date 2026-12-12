/**
 * COLOUR HELPERS (Requirements 3 & 4)
 * - Finish display order: Solid, Metallic, Pearl, Matte, Satin, Special
 * - Swatch fill styling (including split body+roof for dual-tone & sheen vs flat finish hints)
 * - 11 standard colour families for listing filters
 */

export const FINISH_ORDER = ['solid', 'metallic', 'pearl', 'matte', 'satin', 'special'];

export const FINISH_LABELS = {
  solid: 'Solid',
  metallic: 'Metallic',
  pearl: 'Pearl',
  matte: 'Matte',
  satin: 'Satin',
  special: 'Special',
};

export const COLOUR_FAMILIES = [
  'Red',
  'Blue',
  'Black',
  'White',
  'Grey',
  'Silver',
  'Green',
  'Brown',
  'Yellow',
  'Orange',
  'Other',
];

export function getSwatchStyle(colour) {
  const baseHex = colour?.hex || '#888888';
  const isDual = Boolean(colour?.dual_tone && colour?.roof_hex);
  const finish = colour?.finish || 'metallic';

  // Dual-tone splits the swatch cleanly 50/50 between body colour and roof colour
  if (isDual) {
    return {
      backgroundImage: `linear-gradient(135deg, ${baseHex} 50%, ${colour.roof_hex} 50%)`,
    };
  }

  // Metallic & pearl get a subtle specular highlight; special gets a soft prismatic sheen
  if (finish === 'metallic' || finish === 'pearl') {
    return {
      backgroundColor: baseHex,
      backgroundImage:
        'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.08) 42%, rgba(0,0,0,0.18) 100%)',
    };
  }

  if (finish === 'special') {
    return {
      backgroundColor: baseHex,
      backgroundImage:
        'linear-gradient(135deg, rgba(255,255,255,0.38) 0%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.22) 100%)',
    };
  }

  // Solid, matte, satin -> flat non-glossy appearance (matte & satin additionally get flat CSS class)
  return {
    backgroundColor: baseHex,
  };
}

export function formatColourLabel(colour) {
  if (colour?.dual_tone && colour?.roof_colour_name) {
    return `${colour.name} with ${colour.roof_colour_name} roof`;
  }
  return colour?.name || 'Standard Paint';
}

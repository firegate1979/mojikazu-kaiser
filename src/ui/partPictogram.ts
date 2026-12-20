import type { Category, parts } from '../game/parts';

// One distinct motif per unlocked choice within a tab. The child's real
// equipped shape appears on the large model immediately after selection.
// Colour swatches and the chosen chest glyph are already self-describing.
type Pictograms = {
  [K in Exclude<Category,'color'>]:readonly string[] & {length:typeof parts[K]['length']};
};
export const partPictogram = {
  head:     ['⚡','🚄','📯','🥽','👑','🚅','👁️','📡','🐓','🌳','🌊','🔥','🐇'],
  wing:     ['✈️','⚡','🌀','🚀','💫','🔌','⬆️','😇','⏱️','🍃','🌊','🔥','🌙'],
  weapon:   ['🗡️','🔱','🌀','🔗','🚃','⚔️','💥','✊','🌱','🌊','☀️','🌌','🔨','🪓'],
  shield:   ['🛡️','🚆','⚡','⭐','💎','🚪','🔵','💫','🌐','🌰','🐚','☀️','🌙'],
  shoulder: ['➖','🐦','⚙️','🐚','🔥','☄️'],
  aura:     ['💡','💨','🍀','🔵','🔥','🌟'],
  nose:     ['🚅','🐳','🔺','🚂','🦅','🚀'],
  livery:   ['🌈','🌼','🌊','🐾','🔥','🌠'],
} as const satisfies Pictograms;

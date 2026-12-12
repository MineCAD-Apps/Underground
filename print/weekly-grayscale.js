// Shared chronological shades for the screen, PDF and weekly legend.
export function weeklyGrayPalette(items=[]) {
  const weeks=[...new Set(items.map(item=>item.week).filter(Boolean))].sort();
  return new Map(weeks.map((week,i)=>[week,weeks.length===1?145:Math.round(220-150*i/(weeks.length-1))]));
}
export function grayHex(shade) { return '#'+Math.round(shade).toString(16).padStart(2,'0').repeat(3); }

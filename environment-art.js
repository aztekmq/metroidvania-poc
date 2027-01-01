// Pixel bounds on the two painted atlases, exclusive on the right and bottom.
// Only the horizontal surfaces have authored widths. Other props use one
// world-space dimension and derive the second from the source aspect ratio.
export const crops = {
  bridge: [0,49,1536,350],
  stone: [12,450,499,592],
  chain: [530,450,1011,586],
  cracked: [1039,455,1529,564],
  bell: [44,623,306,988],
  seal: [357,623,721,981],
  wall: [746,628,1056,966],
  thorns: [1103,821,1515,962],
  pillar: [40,0,416,887],
  lamp: [579,0,752,887],
  banner: [927,0,1276,887],
  gate: [1348,0,1758,887]
};
export function landscape(theme) {
  return 'assets/environments/' + theme + '.png';
}

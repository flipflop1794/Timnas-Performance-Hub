// V1.63 the menu's icons, drawn inline so they load with the page (the website's security policy allows no outside
// scripts). Outlines from Lucide 0.383.0, ISC License, Copyright (c) 2022 Lucide Contributors; parts Copyright (c)
// 2013-2022 Cole Bemis (Feather, MIT). They carry no text, so the buttons read the same as before.
import { extraBy } from '../core/titles.js';

const P = (d) => `<path d="${d}"/>`;
const SHAPES = {
  home: P('m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z') + '<polyline points="9 22 9 12 15 12 15 22"/>',
  today: P('M8 2v4') + P('M16 2v4') + '<rect width="18" height="18" x="3" y="4" rx="2"/>' + P('M3 10h18') + P('m9 16 2 2 4-4'),
  pelatnas: P('M3.5 21 14 3') + P('M20.5 21 10 3') + P('M15.5 21 12 15l-3.5 6') + P('M2 21h20'),
  comp: P('M19.07 4.93A10 10 0 0 0 6.99 3.34') + P('M4 6h.01') + P('M2.29 9.62A10 10 0 1 0 21.31 8.35') + P('M16.24 7.76A6 6 0 1 0 8.23 16.67') + P('M12 18h.01') + P('M17.99 11.66A6 6 0 0 1 15.77 16.67') + '<circle cx="12" cy="12" r="2"/>' + P('m13.41 10.59 5.66-5.66'),
  tour: P('M6 9H4.5a2.5 2.5 0 0 1 0-5H6') + P('M18 9h1.5a2.5 2.5 0 0 0 0-5H18') + P('M4 22h16') + P('M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22') + P('M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22') + P('M18 2H6v7a6 6 0 0 0 12 0V2Z'),
  well: P('M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z') + P('M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27'),
  guide: P('M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z') + P('M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z'),
  staff: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/>' + P('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2') + P('M12 11h4') + P('M12 16h4') + P('M8 11h.01') + P('M8 16h.01'),
  out: P('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4') + '<polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>',
};
export const icon = (name) => (SHAPES[name] ? `<svg class="ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SHAPES[name]}</svg>` : '');

// Two letters instead of a game logo (the logos belong to the publishers). Shown through CSS, so a button's text stays
// just the title's name.
export const MONO = { ...extraBy('mono'), 'Dota 2': 'D2', 'PUBG Mobile': 'PM', MLBB: 'ML', 'MLBB Women': 'MW', eFootball: 'eF', CS2: 'CS', 'CS2 Women': 'CW' };

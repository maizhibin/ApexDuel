const shapes = {
  ghost: '<path d="M4 21V10a8 8 0 0 1 16 0v11l-4-3-4 3-4-3-4 3Z"/><path d="M9 10v2m6-2v2"/>',
  pad: '<path d="M7 5h10c3 0 4 3 5 10s-4 4-6 1H8c-2 3-7 6-6-1S4 5 7 5Z"/><path d="M5.5 10.5h4m-2-2v4M15 11.5h.1M18 9h.1"/>',
  question:
    '<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9a2.8 2.8 0 1 1 4.1 2.4q-1.4.8-1.4 2.2M12 17h.01"/>',
  touch:
    '<path d="M8 14V5a1.6 1.6 0 0 1 3.2 0v5l5.8 1c2.3.4 3 1.6 2.7 4l-1 6H9L3 14.5Q3 11 8 14ZM4 7a5.8 5.8 0 1 1 11.4 0"/>',
  swap: '<path d="M3 7h17l-4-4m5 14H4l4 4"/>',
  windshield: '<path d="M2 18 5 6q7-2 14 0l3 12q-10-2-20 0Z"/><path d="m9 17 7-5M6 12l2-2m1 2 3-3"/>',
  bumper: '<path d="M2 14v-4l2-3h16l2 3v4l-2 1H4zM3 10h4l1 2H4m17-2h-4l-1 2h4M2 19h20"/>',
  rear: '<path d="M12 2v4M4 6h16q2 0 2 2l-1 6q0 2-2 2H5q-2 0-2-2L2 8q0-2 2-2ZM7 10h10m-8 6-2 5m8-5 2 5"/>',
  paint:
    '<path d="M3 12a9 9 0 1 1 18 0c0 6-9 0-9 5 0 1 2 4-1 4a9 9 0 0 1-8-9Z"/><circle cx="8" cy="9" r="1"/><circle cx="13" cy="7" r="1"/><circle cx="17" cy="10" r="1"/><circle cx="7" cy="14" r="1"/>',
  share: '<path d="M12 15V2m-4 4 4-4 4 4M7 9H4v13h16V9h-3"/>',
  presets: '<path d="M5 3h14v18l-7-4.5L5 21zM9 8h6M9 11h4"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  clear:
    '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M19 5l-1.4 1.4M5 19l1.4-1.4M19 19l-1.4-1.4"/>',
  dusk: '<path d="M2 15h20M6 19h12M7 15a5 5 0 0 1 10 0M12 3v3M4 7l2 2m14-2-2 2"/>',
  night:
    '<path d="M21 13.7A9.4 9.4 0 0 1 10.3 3 9.4 9.4 0 1 0 21 13.7Z"/><path d="M17 3v5m-2.5-2.5h5"/>',
  rain: '<path d="M5 14a4 4 0 0 1 1-8 6.2 6.2 0 0 1 11.7 1.1A3.6 3.6 0 0 1 19 14M9 13l-3 7m7-6-3 7m7-6-2 5"/>',
  snow: '<path d="M12 2v20M9 4l3 3 3-3M9 20l3-3 3 3M3.34 7l17.32 10M3.6 11l4.07-1.5-.6-4.2M16.93 18.7l-.6-4.2 4.07-1.5M3.34 17 20.66 7M3.6 13l4.07 1.5-.6 4.2M16.93 5.3l-.6 4.2 4.07 1.5"/>',
  showers:
    '<path d="M11 6a4 4 0 1 0-5 6M8 2V1m-6 7H1m2-5 1 1M16 3l-1 1M8 16a3 3 0 0 1 .5-6 5.4 5.4 0 0 1 10 .4A3 3 0 0 1 20 16m-8 0-2 5m7-5-2 5"/>',
  lamp: '<path d="M12 5a22 22 0 0 0 0 14c6 0 10-2.6 10-7s-4-7-10-7ZM2 8h5M2 12h5M2 16h5"/>',
  guide:
    '<path d="M2 21 7 3m15 18L17 3" stroke-width="1.6"/><g stroke-width="2.5"><path d="m8 19 4-3 4 3"/><path d="m9 13 3-2.5 3 2.5"/><path d="m10 7 2-2 2 2"/></g>',
  wheel:
    '<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="2.4"/><path d="m2.7 10 7 .8M21.3 10l-7 .8M12 14.4v7M3 13q6 .2 6 8m12-8q-6 .2-6 8"/>',
  chase: '<path d="M3 18v-6l2-2 2-5h10l2 5 2 2v6zM5 10h14M5 18v2m14-2v2M2 9h3m14 0h3M6 14h2m8 0h2"/>',
  solo: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',
  duel: '<circle cx="9" cy="7" r="3.6"/><path d="M2 21v-2a7 6 0 0 1 14 0v2M16 4a3.5 3.5 0 0 1 0 6.6m2 3.4a5 4 0 0 1 4 5v2"/>',
  tune: '<path d="M4 6h8m5 0h3M4 18h3m5 0h8"/><circle cx="14.5" cy="6" r="2.5"/><circle cx="9.5" cy="18" r="2.5"/>',
  rotate: '<path d="M15 7c4 .5 7 2.2 7 5s-5 5-10 5S2 15 2 12c0-2 2-4 6-5M5 4l3 3-3 4"/>',
  volume: '<path d="M11 4 5.8 8H3v8h2.8l5.2 4zM15 8.5a5 5 0 0 1 0 7M18.3 5a9.4 9.4 0 0 1 0 14"/>',
  mute: '<path d="M11 4 5.8 8H3v8h2.8l5.2 4zM16 9l6 6m0-6-6 6"/>',
  keyboard:
    '<rect x="1.5" y="5" width="21" height="14" rx="2"/><path d="M5.5 9h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1M5.5 12h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1m3.1 0h.1M8.3 15.4h7.4" />',
  expand:
    '<path d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1v-5"/>',
  shrink: '<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>',
  pause: '<path d="M7 5v14M17 5v14" stroke-width="4.5" stroke-linecap="square"/>',
  play: '<path fill="currentColor" d="M6 4l13 8-13 8z"/>',
  restart: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-6v6h6"/>',
  close: '<path d="M5 5l14 14M19 5 5 19"/>',
  more: '<path d="m6 9 6 6 6-6"/>',
  calendar:
    '<rect width="18" height="17" x="3" y="5" rx="3"/><path d="M3 10h18M8 3v4m8-4v4m-7 9 2 2 4-4"/>',
  timer:
    '<path d="M9 2h6M12 9v4l2 1M19.2 5.8l1 1M18.3 7.7l1.5-1.4"/><circle cx="12" cy="13.5" r="8.4"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7" stroke-width="2.5"/>',
  left: '<path d="M20 12H4m7-7-7 7 7 7" stroke-width="2.5"/>',
  gas: '<path d="M12 20V4m-7 7 7-7 7 7" stroke-width="2.5"/>',
  brake: '<path d="M12 4v16m7-7-7 7-7-7" stroke-width="2.5"/>',
  race: '<g fill="currentColor" stroke="none" transform="skewX(-12) translate(3 0)"><path d="M1 2h2v21H1zM4 2h18v13H4zm1 1v3.7h4V3zm8 0v3.7h4V3zm-4 3.7v3.6h4V6.7zm8 0v3.6h4V6.7zM5 10.3V14h4v-3.7zm8 0V14h4v-3.7z" fill-rule="evenodd"/></g>',
  check: '<path d="m4 13 5 5L20 6" stroke-width="2.7"/>',
  trophy:
    '<path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5m-5 3v6m-5 0h10"/>',
}
export type Icon = keyof typeof shapes
export function icon(name: Icon) {
  return `<svg viewBox="0 0 24 24" width="24" height="24" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round" focusable="false" aria-hidden="true">${shapes[name]}</svg>`
}

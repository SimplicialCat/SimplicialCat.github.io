(() => {
  'use strict';
  const symbols = {
    route:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2Z"/><path d="M9 3v16m6-14v16"/>',
    home:'<path d="M3 10 12 3l9 7v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z"/>',
    review:'<path d="M4 10a8.1 8.1 0 1 1 1.5 7M4 4v6h6"/><path d="M12 8v5l3 2"/>',
    book:'<path d="M12 6Q9 3 2.5 4.5v14Q8 17 12 20q4-3 9.5-1.5v-14Q15 3 12 6Zm0 0v14"/>',
    archive:'<path d="M3 18.5V6a2 2 0 0 1 2-2h5l2.5 3H19a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 10h18"/>',
    flag:'<path d="M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0" fill="currentColor" fill-opacity=".17"/>',
    time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check:'<path d="m4.5 12.5 5 5 10-11" stroke-width="3"/>',
    correct:'<circle cx="12" cy="12" r="9.5"/><path d="m7.7 12 3.1 3.2 5.9-6.4"/>',
    star:'<path fill="currentColor" stroke-width="2" d="M11.2 3.1Q12 1.7 12.8 3.1L15.4 8 21 9Q22.5 9.2 21.4 10.4L17.4 14.3 18.2 20Q18.4 21.5 17 20.8L12 18.3 7 20.8Q5.7 21.5 5.8 20L6.6 14.3 2.6 10.4Q1.5 9.2 3 9L8.6 8Z"/>',
    lock:'<path d="M6.8 11V8a5.2 5.2 0 0 1 10.4 0v3" stroke-width="2.9"/><rect x="3.7" y="10" width="16.6" height="12" rx="3" fill="currentColor" stroke="none"/><circle cx="12" cy="15.5" r="1.6" fill="var(--lockhole,#f4f6f9)" stroke="none"/><path d="M12 16v2" stroke="var(--lockhole,#f4f6f9)" stroke-width="1.9"/>',
    play:'<path d="M6 4Q6 2 8.1 3L21 10.9Q22.5 12 21 13.1L8.1 21Q6 22 6 20Z" fill="currentColor" stroke="none"/>',
    close:'<path d="m5 5 14 14M19 5 5 19" stroke-width="2.7"/>',
    refresh:'<path d="M4 10a8.1 8.1 0 0 1 14.7-2M20 14a8.1 8.1 0 0 1-14.7 2M19 3v5h-5M5 21v-5h5"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
    upload:'<path d="M12 15V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4"/>',
    tip:'<path d="M9 17h6c0-3 4-3 4-8A7 7 0 0 0 5 9c0 5 4 5 4 8ZM10 21h4M12 17v-6"/>',
    cards:'<rect x="8" y="5" width="12" height="16" rx="2.3" transform="rotate(9 14 13)"/><path d="m5 18-2-13c-.2-1.4.5-2 1.7-2.2l8-1.1"/><path d="M12 12h4m-2-2v4"/>',
    list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1" stroke-width="2.4"/>',
    more:'<path d="m8 5 7 7-7 7"/>',
    sound:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14"/>',
    muted:'<path d="M3 9h4l5-5v16l-5-5H3ZM16 9l6 6M22 9l-6 6"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1" stroke-width="2.5"/>',
    computer:'<rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8m-4-3v3"/>',
    alert:'<path d="M10 4q2-3 4 0l8 14q1 3-2 3H4q-3 0-2-3Z"/><path d="M12 9v4m0 4v.1"/>'
  };
  function icon(name, size=21) {
    return `<svg aria-hidden="true" class="icon i-${name}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round">${symbols[name]}</svg>`;
  }
  const art = {
    flame:`<path d="M32 3Q31 17 17 25L12 17Q2 36 11 51C21 67 50 63 55 44Q59 30 48 19L44 28Q45 14 32 3" fill="#ff6d30" stroke="#ff6d30" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 60Q9 53 22 34L27 40Q34 36 35 25C51 41 46 57 32 60" fill="#ffb222"/><path d="M32 60Q23 58 27 50L34 42 39 51Q41 58 32 60" fill="#ffe879"/>`,
    xp:`<path d="M27 8Q32 1 37 8L44 21 58 23Q66 24 60 32L49 43 51 56Q52 64 44 61L32 55 18 61Q11 63 13 55L15 43 4 32Q-2 24 6 23L20 21Z" fill="#ed9017"/><path d="M27 5Q32-2 37 5L44 18 58 20Q65 22 60 28L48 39 50 53Q51 60 45 57L32 50 18 57Q12 60 13 53L16 39 4 28Q-1 22 6 20L20 18Z" fill="#ffbf15"/><path d="M32 6 36 24 56 25 39 34 45 50 32 40 18 50 24 33 8 25 25 24Z" fill="#ffda36"/><path d="m13 25 11-2 5-10" fill="none" stroke="#fff5b0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    trophy:`<path d="M26 29H11Q5 28 6 22L5 11H21M43 11H59L58 22Q57 29 49 29H38" fill="none" stroke="#f8a721" stroke-width="5" stroke-linejoin="round"/><path d="M27 31H37V47Q38 51 46 51V58H18V51Q26 51 27 47Z" fill="#ef951b"/><path d="M12 8H52L50 24Q49 41 32 42 15 41 14 24Z" fill="#ffb30f"/><path d="M12 8H44L43 25Q41 37 30 41 15 39 14 24Z" fill="#ffd43d"/><path d="M12 7H52" stroke="#ffc122" stroke-width="8" stroke-linecap="round"/><path d="M15 7H41" stroke="#ffea67" stroke-width="7" stroke-linecap="round"/><rect x="13" y="52" width="38" height="9" rx="3" fill="#a25e36"/><rect x="13" y="51" width="38" height="6" rx="2" fill="#c77b4b"/><path d="m32 15 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z" fill="#fff9dc"/>`,
    book:`<path d="M10 11Q10 8 14 7L49 3Q54 2 54 8V52Q54 57 49 57L15 61Q10 61 10 55" fill="#3061c9"/><path d="M15 50 49 46V53L15 57Q9 54 15 50" fill="#fff"/><path d="M10 12Q10 7 16 6L47 2Q51 1 51 5V42L15 47Q10 47 10 53Z" fill="#438afa"/><path d="M20 6V46" stroke="#8ccfff" stroke-width="3"/><path d="M27 16 45 14M27 24 40 22" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M35 47V62L40 57 45 61V46Z" fill="#ff9051"/>`,
    stack:`<rect x="7" y="9" width="36" height="46" rx="6" transform="rotate(-14 25 32)" fill="#8475f7"/><rect x="16" y="10" width="36" height="46" rx="6" transform="rotate(2 34 33)" fill="#d3c9ff"/><rect x="21" y="10" width="36" height="46" rx="6" transform="rotate(12 39 33)" fill="#6b54df"/><path d="m40 19 2 10 9 6-10 1-6 9-2-11-8-6 10-1Z" fill="#faf7ff"/>`,
    target:`<circle cx="30" cy="34" r="28" fill="#ff735b"/><circle cx="30" cy="34" r="20" fill="#fff6ea"/><circle cx="30" cy="34" r="12" fill="#ff735b"/><circle cx="30" cy="34" r="5" fill="white"/><path d="M31 33 54 10" stroke="#455aca" stroke-width="5" stroke-linecap="round"/><path d="M44 19 45 10 56 0 56 9 64 8 54 20Z" fill="#477efa"/>`
  };
  function sticker(name,size=32) {
    return `<svg aria-hidden="true" class="sticker" width="${size}" height="${size}" viewBox="0 0 64 64">${art[name]}</svg>`;
  }
  function explorer() {
    return '<span class="explorer" aria-hidden="true"><img class="body" alt="" src="explorer.svg"><img class="head" alt="" src="fox.svg"></span>';
  }
  Object.assign(window.HADR,{icon,sticker,explorer});
})();


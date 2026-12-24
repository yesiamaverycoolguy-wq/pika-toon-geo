// Pika TOON Geo — 15-Question World Quiz Data (5 Capitals, 5 Flags, 5 Landmark Pictures)
// Includes a flagship 15-question set + a bonus 15-question set for fresh replays!

window.PIKA_GEO_DATA = {
  // 10 World Capitals (First 5 = Flagship Round 1, Next 5 = Fresh Replay Pool)
  capitals: [
    { id: 'c1', round: 'capitals', q: 'What is the capital city of Japan?', opts: ['Kyoto', 'Tokyo', 'Osaka', 'Sapporo'], ans: 1, exp: 'Tokyo sits on Honshu island and is the world’s largest metro area!' },
    { id: 'c2', round: 'capitals', q: 'What is the capital city of Australia?', opts: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], ans: 2, exp: 'Canberra was specially built halfway between Sydney and Melbourne!' },
    { id: 'c3', round: 'capitals', q: 'What is the capital city of Egypt?', opts: ['Alexandria', 'Cairo', 'Luxor', 'Giza'], ans: 1, exp: 'Cairo sits near the Nile Delta right next to the Great Pyramids!' },
    { id: 'c4', round: 'capitals', q: 'What is the capital city of Brazil?', opts: ['Rio de Janeiro', 'São Paulo', 'Brasília', 'Salvador'], ans: 2, exp: 'Brasília became Brazil’s planned inland capital in 1960!' },
    { id: 'c5', round: 'capitals', q: 'What is the capital city of Canada?', opts: ['Toronto', 'Vancouver', 'Montreal', 'Ottawa'], ans: 3, exp: 'Ottawa lies in Ontario along the Ottawa River right across from Quebec!' },
    { id: 'c6', round: 'capitals', q: 'What is the capital city of France?', opts: ['Lyon', 'Paris', 'Nice', 'Marseille'], ans: 1, exp: 'Paris sits on the Seine River and is home to the Eiffel Tower.' },
    { id: 'c7', round: 'capitals', q: 'What is the capital city of Switzerland?', opts: ['Zurich', 'Geneva', 'Bern', 'Basel'], ans: 2, exp: 'Bern is Switzerland’s historic Alpine capital.' },
    { id: 'c8', round: 'capitals', q: 'What is the capital city of India?', opts: ['Mumbai', 'New Delhi', 'Kolkata', 'Bengaluru'], ans: 1, exp: 'New Delhi sits in northern India along the Yamuna River.' },
    { id: 'c9', round: 'capitals', q: 'What is the capital city of Iceland — the world’s northernmost national capital?', opts: ['Oslo', 'Helsinki', 'Reykjavik', 'Stockholm'], ans: 2, exp: 'Reykjavik sits near 64° North and runs on geothermal heat!' },
    { id: 'c10', round: 'capitals', q: 'What is the capital city of New Zealand — the world’s southernmost national capital?', opts: ['Auckland', 'Wellington', 'Christchurch', 'Queenstown'], ans: 1, exp: 'Wellington overlooks the Cook Strait at the tip of New Zealand’s North Island!' }
  ],

  // 10 World Flags (First 5 = Flagship Round 2, Next 5 = Fresh Replay Pool)
  flags: [
    { id: 'f1', round: 'flags', flag: 'jp', q: 'Which country flies this bright red rising sun on a crisp white flag?', opts: ['South Korea', 'Japan', 'China', 'Thailand'], ans: 1, exp: 'Japan’s Hinomaru ("circle of the sun") stands for the Land of the Rising Sun!' },
    { id: 'f2', round: 'flags', flag: 'ca', q: 'Which country’s flag features this bold red maple leaf between two red bars?', opts: ['Switzerland', 'Canada', 'Austria', 'Peru'], ans: 1, exp: 'Canada’s iconic 11-pointed Maple Leaf flag has flown since 1965!' },
    { id: 'f3', round: 'flags', flag: 'br', q: 'A green field, golden diamond, and starry blue globe belong to which country?', opts: ['Argentina', 'Brazil', 'Portugal', 'Colombia'], ans: 1, exp: 'Brazil’s flag depicts the starry night sky over Rio de Janeiro!' },
    { id: 'f4', round: 'flags', flag: 'uk', q: 'Which country flies this famous Union Jack combining red, white, and blue crosses?', opts: ['Australia', 'United Kingdom', 'New Zealand', 'Iceland'], ans: 1, exp: 'The UK Union Jack blends the crosses of England, Scotland, and Ireland!' },
    { id: 'f5', round: 'flags', flag: 'ch', q: 'Which Alpine country has this famous SQUARE red flag with a bold white cross?', opts: ['Denmark', 'Switzerland', 'Norway', 'Austria'], ans: 1, exp: 'Switzerland (with Vatican City) is one of only TWO square national flags on Earth!' },
    { id: 'f6', round: 'flags', flag: 'in', q: 'Saffron, white, and green stripes with a navy 24-spoke wheel belong to which nation?', opts: ['Ireland', 'India', 'Italy', 'Mexico'], ans: 1, exp: 'India’s flag displays the Ashoka Chakra wheel at the center.' },
    { id: 'f7', round: 'flags', flag: 'kr', q: 'A red-and-blue yin-yang circle framed by four black trigrams belongs to which country?', opts: ['Japan', 'South Korea', 'Taiwan', 'Mongolia'], ans: 1, exp: 'South Korea’s Taegeukgi symbolizes harmony and balance.' },
    { id: 'f8', round: 'flags', flag: 'np', q: 'Which Himalayan nation flies the world’s ONLY non-rectangular flag (twin triangles)?', opts: ['Bhutan', 'Nepal', 'Switzerland', 'Sri Lanka'], ans: 1, exp: 'Nepal’s double pennants symbolize the towering Himalayas!' },
    { id: 'f9', round: 'flags', flag: 'za', q: 'Six vibrant colors meeting in a green horizontal "Y" represent which Rainbow Nation?', opts: ['Kenya', 'South Africa', 'Jamaica', 'Brazil'], ans: 1, exp: 'South Africa’s six-color flag symbolizes unity across its people.' },
    { id: 'f10', round: 'flags', flag: 'jm', q: 'This bold gold X-cross with green and black — and ZERO red, white, or blue — belongs to which island nation?', opts: ['Bahamas', 'Jamaica', 'Cuba', 'Barbados'], ans: 1, exp: 'Jamaica is the ONLY national flag on Earth with no red, white, or blue!' }
  ],

  // 10 Famous Landmark Pictures (First 5 = Flagship Round 3, Next 5 = Fresh Replay Pool)
  landmarks: [
    { id: 'l1', round: 'landmarks', pic: 'eiffel', q: 'This soaring iron lattice tower built in 1889 stands in which European capital?', opts: ['London, UK', 'Paris, France', 'Rome, Italy', 'Berlin, Germany'], ans: 1, exp: 'The Eiffel Tower rises over 1,000 feet above Paris, France!' },
    { id: 'l2', round: 'landmarks', pic: 'pyramids', q: 'These ancient golden stone pyramids rise beside the Sahara Desert in which country?', opts: ['Mexico', 'Egypt', 'Peru', 'Jordan'], ans: 1, exp: 'The Great Pyramids of Giza outside Cairo are the oldest of the Seven Ancient Wonders!' },
    { id: 'l3', round: 'landmarks', pic: 'tajmahal', q: 'This gleaming white marble mausoleum with four minarets stands in Agra, in which country?', opts: ['Turkey', 'India', 'Morocco', 'Egypt'], ans: 1, exp: 'The Taj Mahal was built in Agra, India along the Yamuna River!' },
    { id: 'l4', round: 'landmarks', pic: 'opera', q: 'These bright white billowing sail roofs overlook a sparkling harbor in which country?', opts: ['New Zealand', 'Australia', 'Singapore', 'United Kingdom'], ans: 1, exp: 'The Sydney Opera House is Australia’s most iconic waterfront landmark!' },
    { id: 'l5', round: 'landmarks', pic: 'fuji', q: 'This snow-capped volcanic cone framed by pink cherry blossoms is in which country?', opts: ['Nepal', 'Japan', 'Chile', 'Iceland'], ans: 1, exp: 'Mount Fuji (12,389 ft) is Japan’s tallest mountain and beloved symbol!' },
    { id: 'l6', round: 'landmarks', pic: 'liberty', q: 'This copper-green torch-bearing statue welcomes ships into which U.S. harbor?', opts: ['San Francisco Bay', 'New York Harbor', 'Boston Harbor', 'Seattle Sound'], ans: 1, exp: 'The Statue of Liberty was a gift from France to the United States in 1886!' },
    { id: 'l7', round: 'landmarks', pic: 'greatwall', q: 'This winding stone wall stretches over 13,000 miles across mountain ridges in which country?', opts: ['Japan', 'India', 'China', 'Mongolia'], ans: 2, exp: 'The Great Wall of China snakes across northern China’s dramatic hills!' },
    { id: 'l8', round: 'landmarks', pic: 'colosseum', q: 'This ancient arched oval amphitheater hosted Roman gladiators in which city?', opts: ['Athens', 'Rome', 'Madrid', 'Istanbul'], ans: 1, exp: 'Completed in 80 CE, the Colosseum stands right in the heart of Rome, Italy!' },
    { id: 'l9', round: 'landmarks', pic: 'machupicchu', q: 'This misty Inca mountain citadel perches high in the green Andes of which country?', opts: ['Mexico', 'Peru', 'Brazil', 'Bolivia'], ans: 1, exp: 'Machu Picchu sits nearly 8,000 feet above sea level in Peru!' },
    { id: 'l10', round: 'landmarks', pic: 'pisa', q: 'This famous white marble bell tower leans sideways in Tuscany — in which country?', opts: ['Greece', 'Italy', 'Spain', 'France'], ans: 1, exp: 'Soft sandy soil caused the Leaning Tower of Pisa in Italy to tilt during construction!' }
  ],

  renderFlagSvg: function (code) {
    const s = (body) => `<svg viewBox="0 0 180 120" xmlns="http://www.w3.org/2000/svg" class="flag-svg" role="img" aria-label="World flag">${body}</svg>`;
    const star = (cx, cy, r, fill) => {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const a = (Math.PI / 5) * i - Math.PI / 2;
        const rad = i % 2 === 0 ? r : r * 0.4;
        pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
    };
    switch (code) {
      case 'jp': return s(`<rect width="180" height="120" fill="#FFFFFF"/><circle cx="90" cy="60" r="34" fill="#BC002D"/>`);
      case 'ca': return s(`<rect width="45" height="120" fill="#D80621"/><rect x="45" width="90" height="120" fill="#FFFFFF"/><rect x="135" width="45" height="120" fill="#D80621"/><path d="M90 22 L95 40 L106 36 L101 52 L117 48 L112 58 L120 63 L103 74 L106 82 L92 79 L92 98 L88 98 L88 79 L74 82 L77 74 L60 63 L68 58 L63 48 L79 52 L74 36 L85 40 Z" fill="#D80621"/>`);
      case 'br': return s(`<rect width="180" height="120" fill="#009C3B"/><polygon points="90,14 162,60 90,106 18,60" fill="#FFDF00"/><circle cx="90" cy="60" r="26" fill="#002776"/><path d="M65 55 Q92 48 115 64" stroke="#FFFFFF" stroke-width="4.5" fill="none"/><circle cx="84" cy="68" r="1.8" fill="#FFF"/><circle cx="94" cy="70" r="1.8" fill="#FFF"/><circle cx="90" cy="75" r="1.8" fill="#FFF"/>`);
      case 'uk': return s(`<rect width="180" height="120" fill="#012169"/><path d="M0 0 L180 120 M180 0 L0 120" stroke="#FFFFFF" stroke-width="22"/><path d="M0 0 L180 120 M180 0 L0 120" stroke="#C8102E" stroke-width="10"/><path d="M90 0 V120 M0 60 H180" stroke="#FFFFFF" stroke-width="32"/><path d="M90 0 V120 M0 60 H180" stroke="#C8102E" stroke-width="18"/>`);
      case 'ch': return s(`<rect x="30" width="120" height="120" fill="#D52B1E"/><rect x="76" y="24" width="28" height="72" fill="#FFFFFF"/><rect x="54" y="46" width="72" height="28" fill="#FFFFFF"/>`);
      case 'in': return s(`<rect width="180" height="40" fill="#FF9933"/><rect y="40" width="180" height="40" fill="#FFFFFF"/><rect y="80" width="180" height="40" fill="#138808"/><circle cx="90" cy="60" r="14" fill="none" stroke="#000080" stroke-width="2.6"/><circle cx="90" cy="60" r="3" fill="#000080"/>${Array.from({length:12},(_,i)=>`<line x1="90" y1="46" x2="90" y2="74" stroke="#000080" stroke-width="1.3" transform="rotate(${i*15} 90 60)"/>`).join('')}`);
      case 'kr': return s(`<rect width="180" height="120" fill="#FFFFFF"/><circle cx="90" cy="60" r="26" fill="#CD2E3A"/><path d="M64 60 A26 26 0 0 0 116 60 A13 13 0 0 1 90 60 A13 13 0 0 0 64 60 Z" fill="#0047A0"/><g stroke="#111" stroke-width="4"><line x1="34" y1="22" x2="54" y2="42"/><line x1="28" y1="28" x2="48" y2="48"/><line x1="126" y1="42" x2="146" y2="22"/><line x1="132" y1="48" x2="152" y2="28"/><line x1="28" y1="92" x2="48" y2="72"/><line x1="34" y1="98" x2="54" y2="78"/><line x1="126" y1="78" x2="146" y2="98"/><line x1="132" y1="72" x2="152" y2="92"/></g>`);
      case 'np': return s(`<rect width="180" height="120" fill="#EBF6FF"/><polygon points="46,10 134,58 76,58 134,112 46,112" fill="#DC143C" stroke="#003893" stroke-width="6" stroke-linejoin="round"/><circle cx="72" cy="43" r="8" fill="#FFFFFF"/><circle cx="72" cy="39" r="7" fill="#DC143C"/>${star(74,88,12,'#FFFFFF')}`);
      case 'za': return s(`<rect width="180" height="60" fill="#E03C31"/><rect y="60" width="180" height="60" fill="#001489"/><path d="M0 0 L82 60 L0 120" fill="none" stroke="#FFFFFF" stroke-width="34"/><line x1="72" y1="60" x2="180" y2="60" stroke="#FFFFFF" stroke-width="34"/><path d="M0 0 L82 60 L0 120" fill="none" stroke="#007749" stroke-width="22"/><line x1="72" y1="60" x2="180" y2="60" stroke="#007749" stroke-width="22"/><polygon points="0,16 58,60 0,104" fill="#FFB81C"/><polygon points="0,26 45,60 0,94" fill="#111111"/>`);
      case 'jm': return s(`<rect width="180" height="120" fill="#009B3A"/><polygon points="0,10 74,60 0,110" fill="#111111"/><polygon points="180,10 106,60 180,110" fill="#111111"/><path d="M0 0 L180 120 M180 0 L0 120" stroke="#FED100" stroke-width="20"/>`);
      default: return s(`<rect width="180" height="120" fill="#FFF5CC"/>`);
    }
  },

  renderPictureSvg: function (key) {
    const card = (sky1, sky2, body) => `
      <svg viewBox="0 0 380 200" xmlns="http://www.w3.org/2000/svg" class="postcard-svg" role="img" aria-label="Famous world landmark illustration">
        <defs><linearGradient id="pika_sky_${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${sky1}"/><stop offset="100%" stop-color="${sky2}"/></linearGradient></defs>
        <rect width="380" height="200" rx="14" fill="url(#pika_sky_${key})"/>
        ${body}
      </svg>`;

    switch (key) {
      case 'eiffel': return card('#9FD7F7', '#FFF0D6', `
        <circle cx="315" cy="44" r="22" fill="#FFD166"/>
        <rect y="162" width="380" height="38" fill="#6BBF8A"/>
        <path d="M185 18 L195 18 L202 80 L236 164 L214 164 A24 22 0 0 0 166 164 L144 164 L178 80 Z" fill="#5C4D42" stroke="#2C2520" stroke-width="2.5"/>
        <rect x="166" y="106" width="48" height="8" rx="2" fill="#3D332B"/><rect x="174" y="68" width="32" height="6" rx="2" fill="#3D332B"/>
        <circle cx="64" cy="152" r="20" fill="#2F7D5B"/><circle cx="318" cy="152" r="22" fill="#2F7D5B"/>
      `);
      case 'pyramids': return card('#FFD082', '#FFEEC9', `
        <circle cx="310" cy="46" r="24" fill="#FF8C42"/>
        <rect y="148" width="380" height="52" fill="#E6B668"/>
        <polygon points="34,154 118,58 198,154" fill="#D99B43" stroke="#9C6A20" stroke-width="2"/>
        <polygon points="118,58 198,154 148,154" fill="#B87E2A"/>
        <polygon points="156,158 242,46 330,158" fill="#E2A84E" stroke="#9C6A20" stroke-width="2"/>
        <polygon points="242,46 330,158 272,158" fill="#BD822C"/>
        <polygon points="274,162 322,102 368,162" fill="#D99B43" stroke="#9C6A20" stroke-width="2"/>
      `);
      case 'tajmahal': return card('#FFC99E', '#FFF3DF', `
        <rect y="156" width="380" height="44" fill="#6BBF8A"/><rect x="166" y="158" width="48" height="42" fill="#6EC1E4"/>
        <rect x="76" y="146" width="228" height="14" fill="#FFFFFF" stroke="#C8C3B8" stroke-width="2"/>
        <rect x="86" y="74" width="10" height="72" fill="#FFFFFF" stroke="#C8C3B8" stroke-width="1.5"/>
        <rect x="284" y="74" width="10" height="72" fill="#FFFFFF" stroke="#C8C3B8" stroke-width="1.5"/>
        <rect x="134" y="96" width="112" height="50" fill="#FFFFFF" stroke="#C8C3B8" stroke-width="2"/>
        <path d="M156 96 Q156 46 190 32 Q224 46 224 96 Z" fill="#FFFFFF" stroke="#C8C3B8" stroke-width="2"/>
        <path d="M174 146 L174 114 Q190 98 206 114 L206 146 Z" fill="#D9D4C7"/>
        <line x1="190" y1="32" x2="190" y2="18" stroke="#D49A2A" stroke-width="2.5"/>
      `);
      case 'opera': return card('#7CC6F2', '#DEF4FF', `
        <rect y="148" width="380" height="52" fill="#2A7FB8"/><rect x="46" y="138" width="288" height="14" fill="#D8C9B2"/>
        <path d="M68 138 Q84 72 132 58 Q126 106 146 138 Z" fill="#FFFFFF" stroke="#B7C4CE" stroke-width="2"/>
        <path d="M114 138 Q138 56 198 40 Q188 100 214 138 Z" fill="#FFFFFF" stroke="#B7C4CE" stroke-width="2"/>
        <path d="M174 138 Q204 70 256 62 Q246 108 268 138 Z" fill="#FFFFFF" stroke="#B7C4CE" stroke-width="2"/>
        <path d="M254 138 Q276 92 316 88 Q304 118 320 138 Z" fill="#FFFFFF" stroke="#B7C4CE" stroke-width="2"/>
      `);
      case 'fuji': return card('#FFD8E4', '#FFF5F7', `
        <circle cx="96" cy="54" r="24" fill="#FF6B6B"/><rect y="156" width="380" height="44" fill="#4E8FB8"/>
        <path d="M40 156 Q142 96 176 46 L204 46 Q238 96 340 156 Z" fill="#5A6C8A" stroke="#364259" stroke-width="2"/>
        <path d="M154 78 L176 46 L204 46 L226 78 L210 72 L196 84 L182 72 L168 82 Z" fill="#FFFFFF"/>
        <path d="M256 26 Q310 42 368 32" stroke="#5C3D2E" stroke-width="4" fill="none"/>
        <circle cx="282" cy="34" r="7" fill="#FF9EBB"/><circle cx="308" cy="40" r="8" fill="#FF9EBB"/><circle cx="336" cy="36" r="7" fill="#FFB8CE"/>
      `);
      case 'liberty': return card('#89CBEF', '#D8F1FC', `
        <rect y="156" width="380" height="44" fill="#3B8AC4"/>
        <rect x="150" y="138" width="80" height="24" rx="4" fill="#C9C1B3" stroke="#7A7368" stroke-width="2"/>
        <path d="M168 138 L176 74 L204 74 L212 138 Z" fill="#63B8A2" stroke="#2C6E5F" stroke-width="2"/>
        <circle cx="190" cy="60" r="13" fill="#63B8A2" stroke="#2C6E5F" stroke-width="2"/>
        <path d="M174 52 L166 40 M181 48 L178 34 M190 46 L190 30 M199 48 L202 34 M206 52 L214 40" stroke="#63B8A2" stroke-width="3" stroke-linecap="round"/>
        <path d="M202 82 L226 36" stroke="#63B8A2" stroke-width="9" stroke-linecap="round"/>
        <path d="M226 10 Q236 22 226 30 Q216 22 226 10 Z" fill="#FF6B4A"/>
      `);
      case 'greatwall': return card('#A9D9F5', '#E8F6EE', `
        <path d="M0 132 Q90 66 190 112 Q280 148 380 76 L380 200 L0 200 Z" fill="#5FA374"/>
        <path d="M0 162 Q120 96 224 142 Q310 176 380 120 L380 200 L0 200 Z" fill="#3B7A57"/>
        <path d="M22 152 Q115 86 196 118 Q276 150 356 84" stroke="#E0D6C5" stroke-width="18" fill="none" stroke-linecap="round"/>
        <rect x="96" y="76" width="28" height="32" fill="#C9BEB0" stroke="#6E665B" stroke-width="2"/>
        <rect x="242" y="102" width="32" height="36" fill="#D6CCB8" stroke="#6E665B" stroke-width="2"/>
      `);
      case 'colosseum': return card('#9CD3F5', '#FFF0D8', `
        <rect y="158" width="380" height="42" fill="#82B366"/>
        <path d="M68 158 L68 62 L248 62 L268 92 L312 96 L312 158 Z" fill="#DFC39B" stroke="#8C714D" stroke-width="2.5"/>
        ${[0,1,2].map(row => [0,1,2,3,4,5,6].map(col => (row===0&&col>4)?'':`<path d="M${82+col*32} ${94+row*28} V${82+row*28} A7 7 0 0 1 ${96+col*32} ${82+row*28} V${94+row*28} Z" fill="#6E5739"/>`).join('')).join('')}
      `);
      case 'machupicchu': return card('#A7DCF7', '#EBF7F2', `
        <path d="M180 160 L248 28 Q266 20 278 46 L340 160 Z" fill="#3B7A57" stroke="#234F36" stroke-width="2"/>
        <path d="M0 112 Q110 86 226 138 L380 128 L380 200 L0 200 Z" fill="#599B68"/>
        <rect x="46" y="136" width="136" height="12" fill="#B8B2A6" stroke="#6E6960" stroke-width="1.5"/>
        <rect x="34" y="152" width="160" height="12" fill="#B8B2A6" stroke="#6E6960" stroke-width="1.5"/>
        <rect x="24" y="168" width="184" height="14" fill="#B8B2A6" stroke="#6E6960" stroke-width="1.5"/>
      `);
      case 'pisa': return card('#98D2F5', '#E8F5FD', `
        <rect y="160" width="380" height="40" fill="#6BBF8A"/>
        <g transform="rotate(9 190 160)">
          <rect x="162" y="34" width="56" height="128" rx="4" fill="#F8F3E6" stroke="#A69C88" stroke-width="2.5"/>
          <rect x="170" y="18" width="40" height="18" fill="#F8F3E6" stroke="#A69C88" stroke-width="2"/>
          ${[0,1,2,3,4,5].map(r=>`<line x1="162" y1="${52+r*18}" x2="218" y2="${52+r*18}" stroke="#B8AE9A" stroke-width="2.5"/>`).join('')}
        </g>
      `);
      default: return card('#9FD7F7', '#FFF0D6', '');
    }
  }
};

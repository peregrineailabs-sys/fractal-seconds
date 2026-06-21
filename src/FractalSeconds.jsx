import { useState, useEffect, useRef, useCallback } from "react";

const FONT = `@import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700;900&family=Share+Tech+Mono&display=swap');`;
const GLOBAL_CSS = `
  ${FONT}
  *{box-sizing:border-box;margin:0;padding:0;}
  body{background:#060609;overflow-x:hidden;}
  @keyframes pulse{0%,100%{opacity:1}50%{opacity:0.35}}
  @keyframes rise{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:translateY(0)}}
  @keyframes flicker{0%,88%,92%,97%,100%{opacity:1}89%{opacity:0.15}93%{opacity:0.7}}
  @keyframes pop{0%{transform:scale(1)}40%{transform:scale(1.05)}100%{transform:scale(1)}}
  @keyframes heartbeat{0%,100%{transform:scale(1)}14%{transform:scale(1.09)}28%{transform:scale(1)}}
  @keyframes bankGlow{0%,100%{opacity:0.55}50%{opacity:1}}
  button{transition:transform 0.1s,opacity 0.14s;cursor:pointer;}
  button:active{transform:scale(0.93)!important;}
`;

// ─── TIME FORMULA ─────────────────────────────────────────────────────────────
// Warm start 52s → gentle ramp → military crush → floor at 5s
const baseTime = i => {
  if (i < 8)  return 52 - i * 2;           // 52→38  easy warm-up
  if (i < 18) return Math.round(38 - (i-8)*2.4); // 38→14 moderate
  return Math.max(5, Math.round(14 - (i-18)*0.64)); // 14→5  no mercy
};

// Time bank: accumulate surplus seconds, draw 30% per level capped at 14s bonus
const drawBank = bank => Math.min(Math.floor(bank * 0.30), 14);

// ─── SWIPE RESOLVER ───────────────────────────────────────────────────────────
// Grid slots: [0][1] / [2][3]
const SWAP_MAP = {
  0:{ R:1, D:2, DR:3 },
  1:{ L:0, D:3, DL:2 },
  2:{ R:3, U:0, UR:1 },
  3:{ L:2, U:1, UL:0 },
};
function resolveSwipe(slot, dx, dy) {
  if (Math.hypot(dx,dy) < 24) return null;
  const a = Math.atan2(dy,dx)*180/Math.PI;
  let dir;
  if (a>-22.5  && a<=22.5)   dir='R';
  else if(a>22.5 && a<=67.5) dir='DR';
  else if(a>67.5 && a<=112.5)dir='D';
  else if(a>112.5&&a<=157.5) dir='DL';
  else if(a>157.5||a<=-157.5)dir='L';
  else if(a>-157.5&&a<=-112.5)dir='UL';
  else if(a>-112.5&&a<=-67.5)dir='U';
  else dir='UR';
  return SWAP_MAP[slot]?.[dir]??null;
}

// ─── SCOREBOARD STORAGE — localStorage (works everywhere) ────────────────────
function loadScores() {
  try { return JSON.parse(localStorage.getItem('fs-v3-scores') || '[]'); }
  catch { return []; }
}
function pushScore(entry) {
  try {
    const updated = [...loadScores(), entry].sort((a,b)=>b.score-a.score).slice(0,20);
    localStorage.setItem('fs-v3-scores', JSON.stringify(updated));
    return updated;
  } catch { return []; }
}
function wipeScores() {
  try { localStorage.removeItem('fs-v3-scores'); } catch {}
}

// ─── PLAYER IDENTITY ─────────────────────────────────────────────────────────
const getPlayerName = () => localStorage.getItem('fs-player-name') || '';
const savePlayerName = (n) => localStorage.setItem('fs-player-name', n.trim().slice(0,20));

// ─── SHARE CARD — Instagram Story format 1080×1920 ───────────────────────────
function buildShareCard({playerName, score, level, themeKey, accent}) {
  const W=1080, H=1920;
  const canvas = document.createElement('canvas');
  canvas.width=W; canvas.height=H;
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle='#060609';
  ctx.fillRect(0,0,W,H);

  // Accent grid lines
  ctx.strokeStyle=accent+'22';
  ctx.lineWidth=1.5;
  for(let i=0;i<8;i++){
    ctx.beginPath(); ctx.moveTo(i*(W/7),0); ctx.lineTo(i*(W/7),H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,i*(H/7)); ctx.lineTo(W,i*(H/7)); ctx.stroke();
  }

  // Corner marks
  ctx.strokeStyle=accent;
  ctx.lineWidth=6;
  [[0,0,1,1],[W,0,-1,1],[0,H,1,-1],[W,H,-1,-1]].forEach(([x,y,dx,dy])=>{
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+dx*60,y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x,y+dy*60); ctx.stroke();
  });

  // Theme icon block
  const ICONS={forest:'🌲',park:'🌳',space:'🌌',cities:'🏙'};
  ctx.font='160px serif';
  ctx.textAlign='center';
  ctx.fillText(ICONS[themeKey]||'✦', W/2, 480);

  // SESSION tag
  ctx.font='500 36px monospace';
  ctx.fillStyle='#2a2a4a';
  ctx.letterSpacing='12px';
  ctx.fillText('BUILD SESSION · UCC1-308', W/2, 580);

  // FRACTAL SECONDS title
  ctx.fillStyle='#ffffff';
  ctx.font='900 148px sans-serif';
  ctx.fillText('FRACTAL', W/2, 760);
  ctx.fillText('SECONDS', W/2, 920);

  // Accent line
  ctx.strokeStyle=accent;
  ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(120,980); ctx.lineTo(W-120,980); ctx.stroke();

  // Player name
  if(playerName){
    ctx.fillStyle=accent;
    ctx.font='700 52px monospace';
    ctx.fillText(playerName.toUpperCase(), W/2, 1080);
  }

  // Level reached
  ctx.fillStyle='#ffffff';
  ctx.font='900 220px sans-serif';
  ctx.fillText(`${level}`, W/2, 1340);

  ctx.fillStyle=accent+'99';
  ctx.font='500 48px monospace';
  ctx.fillText('LEVEL REACHED', W/2, 1420);

  // Score
  ctx.fillStyle='#ffffff';
  ctx.font='700 96px sans-serif';
  ctx.fillText(score.toLocaleString(), W/2, 1580);

  ctx.fillStyle='#3a3a4a';
  ctx.font='500 40px monospace';
  ctx.fillText('SCORE', W/2, 1640);

  // Accent line 2
  ctx.strokeStyle=accent+'55';
  ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(120,1700); ctx.lineTo(W-120,1700); ctx.stroke();

  // URL
  ctx.fillStyle='#8844ff';
  ctx.font='500 44px monospace';
  ctx.fillText('fractal-seconds.vercel.app', W/2, 1800);

  ctx.fillStyle='#1a1a2a';
  ctx.font='500 36px monospace';
  ctx.fillText('33 LEVELS · NO ONE FINISHES · WE LOVE YOU ANYWAY', W/2, 1870);

  return canvas;
}

async function shareCard(data) {
  const canvas = buildShareCard(data);
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
  if(navigator.share && navigator.canShare?.({files:[new File([blob],'fractal.png',{type:'image/png'})]})){
    await navigator.share({
      title:'Fractal Seconds',
      text:`I reached level ${data.level} with ${data.score.toLocaleString()} points! Can you beat it?`,
      files:[new File([blob],'fractal-seconds.png',{type:'image/png'})],
    });
  } else {
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url; a.download='fractal-seconds.png'; a.click();
    URL.revokeObjectURL(url);
  }
}

// ─── THEME DEFINITIONS ────────────────────────────────────────────────────────
// Each theme remaps the 33 accent colors and bg tones — scenes stay the same,
// atmosphere shifts completely through color, bg darkness and overlay tint.
const THEMES = {
  forest: {
    label:'FOREST', icon:'🌲', tagline:'old growth & wild things',
    color:'#4caf50',
    bg:'#020802', overlay:'#0a1a0a',
    accents:['#4caf50','#66bb6a','#81c784','#a5d6a7','#69f0ae','#00e676','#76ff03',
             '#64dd17','#33691e','#558b2f','#2e7d32','#1b5e20','#43a047','#66bb6a',
             '#4caf50','#00c853','#69f0ae','#b9f6ca','#76ff03','#64dd17','#33691e',
             '#a5d6a7','#81c784','#66bb6a','#4caf50','#43a047','#388e3c','#2e7d32',
             '#1b5e20','#00c853','#00e676','#69f0ae','#b9f6ca'],
    dims:   ['#1a4a1a','#1e4a1e','#1a3a1a','#1a3a1a','#003d22','#003d22','#1a3000',
             '#1a3000','#1a2800','#1e3000','#1a2a00','#1a2000','#1a3a1a','#1e4a1e',
             '#1a4a1a','#002800','#003d22','#003a18','#1a3000','#1a2800','#1a2200',
             '#1a3a1a','#1a3a1a','#1e4a1e','#1a4a1a','#1a3a1a','#1a3000','#1a2800',
             '#1a2200','#002800','#003d22','#003a18','#1a3a1a'],
    names:['ANCIENT OAK','PINE KINGDOM','VELVET DEER','FAIRY RING','SILVER FALLS',
           'AMBER FOX','LIGHT WALTZ','DARK EMBER','JADE FERN','SILK THREAD',
           'GLASS WING','EARTH GIFT','SPIRAL SEED','LIVING WATER','EARTH CROWN',
           'SKY HUNTER','MOON CALL','SOFT SPIKE','VELVET EARS','FIRE LEAF',
           'SILK WINGS','STONE VOICE','BONE PEAK','DEEP SHADOW','WILD PLENTY',
           'LONG REST','GOLDEN HUM','CROWN ANTLER','GREEN ARCH','FIRST LIGHT',
           'SOFT VEIL','IRON BOAR','THE GREAT ROOT'],
    subs: ['Old Growth Tree','Pine Forest','Forest Deer','Mushrooms','Waterfall',
           'Forest Fox','Fireflies','Bear','Fern Grove','Spider Web',
           'Dragonfly','Acorn','Pine Cone','River','Moss Stone',
           'Hawk','Wolf','Hedgehog','Rabbit','Autumn Leaf',
           'Butterfly','Stream','Mountain','Cave','Berry Bush',
           'Fallen Log','Beehive','Stag','Vine Arch','Forest Sunrise',
           'Morning Fog','Wild Boar','Root Network'],
    hearts:['rooted in love — reaching always toward light',
            'a thousand trees grew here just for you',
            'gentle and brave — that is exactly you',
            'the magic is real — so are you',
            'let it flow — you were made to move',
            'clever, quick, irreplaceable',
            'you light up every room, always',
            'powerful and tender — what a pair',
            'unfolding perfectly — just like you',
            'intricate and strong — both at once',
            'four wings, one direction — forward',
            'small today — immense tomorrow',
            'every layer is intentional — like you',
            'always moving — always arriving',
            'ancient and soft — the rarest combination',
            'your vision sees what others miss',
            'the night knows your name',
            'tender inside — bold to the world',
            'quiet courage is still courage, love',
            'even in falling — breathtaking',
            'the transformation was worth every second',
            'persistent, musical, unstoppable',
            'you were built for elevation',
            'inside the dark waits the most beautiful echo',
            'abundant and generous — what a soul',
            'even resting you are home to something',
            'busy with love — every cell, every second',
            'majestic and still — the forest bows',
            'growing toward you — and for you',
            'every morning was made for you',
            'mystery and grace in every breath',
            'unstoppable and determined — that is you',
            'you are the connection beneath it all'],
  },
  park: {
    label:'PARK', icon:'🌳', tagline:'urban nature & open air',
    color:'#80cbc4',
    bg:'#020906', overlay:'#081408',
    accents:['#80cbc4','#4dd0e1','#26c6da','#00bcd4','#80deea','#b2ebf2','#e0f7fa',
             '#00acc1','#0097a7','#00838f','#006064','#80cbc4','#4dd0e1','#26c6da',
             '#00bcd4','#b2ebf2','#80deea','#e0f7fa','#00acc1','#0097a7','#00838f',
             '#006064','#80cbc4','#4dd0e1','#26c6da','#00bcd4','#80deea','#b2ebf2',
             '#e0f7fa','#00acc1','#0097a7','#00838f','#006064'],
    dims:   ['#003a36','#002a38','#002038','#001828','#003a44','#003a44','#001a24',
             '#001a28','#001828','#001420','#001018','#003a36','#002a38','#002038',
             '#001828','#003a44','#003a44','#001a24','#001a28','#001828','#001420',
             '#001018','#003a36','#002a38','#002038','#001828','#003a44','#003a44',
             '#001a24','#001a28','#001828','#001420','#001018'],
    names:['MORNING BENCH','STONE DANCE','HIGH FLYER','SPOKE SPIN','STILL WATER',
           'SHARED TABLE','UP AND AWAY','OPEN ARMS','WARM GLOW','GOLDEN CART',
           'GOOD DOG','BLOOM GRID','DAILY MILE','BOARD MIND','HIGH CLIMB',
           'STONE PATH','GREEN ROLL','GREY GATHER','LIFT OFF','COLD SWEET',
           'DISC FLIGHT','SHELTER NOW','CITY SURF','LONG WALK','RED VELVET',
           'SOFT PAWS','FAST HANDS','COTTON FLOAT','STILL FORM','GOLD SPIN',
           'OPEN STAGE','GLASS WATER','TICK TOCK'],
    subs: ['Park Bench','Fountain','Kite','Bicycle','Duck Pond',
           'Picnic','Swing Set','Gazebo','Lamp Post','Hot Dog Cart',
           'Park Dog','Flower Bed','Jogger','Chess Table','Slide',
           'Park Bridge','Grass Hill','Pigeons','Balloon','Ice Cream',
           'Frisbee','Umbrella','Skateboard','Pathway','Rose Garden',
           'Park Cat','Squirrel','Clouds','Sculpture','Carousel',
           'Bandstand','Lily Pond','Clock Tower'],
    hearts:['every pause is a gift to yourself',
            'flowing endlessly — like your kindness',
            'you rise when you let the wind help',
            'moving at your own beautiful pace',
            'calm on the surface — what a gift',
            'the sweetest moments are shared ones',
            'the highest point still belongs to you',
            'a place built just to shelter you',
            'lighting the way — always',
            'simple joys are the most real ones',
            'unconditional — the purest kind',
            'every color was placed with love',
            'one step then the next — you\'ve got this',
            'you think deeper than anyone knows',
            'the climb makes the descent worthwhile',
            'crossing over — you always find the way',
            'soft landings exist — seek them out',
            'community finds you wherever you go',
            'you need no permission to float',
            'treat yourself — you\'ve earned every scoop',
            'some joy is meant to be shared mid-air',
            'you are allowed to be sheltered',
            'gravity was always just a suggestion',
            'every step forward is perfect',
            'you deserve the whole garden',
            'independent and warm — the balance',
            'quick and resourceful — like you',
            'drifting is not the same as lost',
            'art made of everything you have overcome',
            'the ride is the whole point, darling',
            'your voice deserves a stage',
            'still surfaces hold the deepest reflections',
            'every second has been leading here'],
  },
  space: {
    label:'SPACE', icon:'🌌', tagline:'cosmos & deep silence',
    color:'#7c4dff',
    bg:'#010108', overlay:'#08041a',
    accents:['#7c4dff','#651fff','#aa00ff','#e040fb','#ce93d8','#b39ddb','#9575cd',
             '#7c4dff','#651fff','#aa00ff','#e040fb','#ce93d8','#b39ddb','#9575cd',
             '#7c4dff','#651fff','#aa00ff','#e040fb','#ce93d8','#b39ddb','#9575cd',
             '#7c4dff','#651fff','#aa00ff','#e040fb','#ce93d8','#b39ddb','#9575cd',
             '#7c4dff','#651fff','#aa00ff','#e040fb','#ce93d8'],
    dims:   ['#1a0044','#100038','#1a0044','#3d004a','#2d0038','#1a0044','#1a0044',
             '#1a0044','#100038','#1a0044','#3d004a','#2d0038','#1a0044','#1a0044',
             '#1a0044','#100038','#1a0044','#3d004a','#2d0038','#1a0044','#1a0044',
             '#1a0044','#100038','#1a0044','#3d004a','#2d0038','#1a0044','#1a0044',
             '#1a0044','#100038','#1a0044','#3d004a','#2d0038'],
    names:['EVENT HORIZON','STONE STORM','GAS VEIL','LIGHTHOUSE','ORBITAL BASE',
           'NEW WORLD','BRIDGE FOLD','FULL MAP','STONE RAIN','FIRST BOOT',
           'ORBIT RING','DARK MASS','COSMIC GUN','FAR SHORE','RETURN TRIP',
           'SILK NET','DEATH BLOOM','PLASMA TIDE','LOOP WORLD','BRIGHT SWARM',
           'TWIN FLAME','BLUE GIANT','FAINT BURN','FIELD FORCE','THE NOTHING',
           'LOST PARTS','CORONAL BURST','ORANGE MOON','ICE MIRROR','RED WITNESS',
           'LONG SIGNAL','OCEAN MIND','COSMIC EYE'],
    subs: ['Black Hole','Asteroid Field','Nebula','Pulsar','Space Station',
           'Alien Planet','Wormhole','Solar System','Meteor Shower','Moon Base',
           'Satellite','Dark Matter','Quasar','Exoplanet','Space Shuttle',
           'Cosmic Web','Supernova','Plasma Cloud','Ring World','Star Cluster',
           'Binary Star','Ice Giant','Red Dwarf','Magnetar','The Void',
           'Debris Field','Solar Flare','Titan','Europa','Mars',
           'Deep Probe','Space Whale','The Universe'],
    hearts:['you hold more than you know — keep pulling',
            'navigate the obstacles — you always do',
            'clouds of creation — that is what you are',
            'steady signal in the dark — exactly you',
            'built for the long mission — and you are',
            'undiscovered beauty — that describes you',
            'the shortcut exists — you just have to trust it',
            'you are the center more than you know',
            'falling is not failing — look how beautiful',
            'a home can be built anywhere you are',
            'circling and watching — always devoted',
            'unseen does not mean unimportant, ever',
            'the brightest things shoot from the core',
            'someone out there would love to meet you',
            'getting back is as brave as launching',
            'you are woven into something enormous',
            'the most spectacular endings seed beginnings',
            'ionized and radiant — your natural state',
            'a world that wraps around itself — like love',
            'you shine brighter in community',
            'two lights — one gravity — understand it?',
            'cold on the surface — storms inside',
            'small stars burn the longest',
            'the pull is real — you are magnetic',
            'even emptiness holds potential',
            'what scattered can be gathered again',
            'passionate outbursts are signs of aliveness',
            'an ocean below the clouds — keep looking',
            'beneath the frozen surface — life',
            'rust is just iron that loved oxygen too much',
            'still sending love after all this time',
            'dreaming between galaxies — majestic',
            'the universe sees you and calls you beautiful'],
  },
  cities: {
    label:'CITIES', icon:'🏙', tagline:'neon & vertical life',
    color:'#ff8f00',
    bg:'#050503', overlay:'#100e08',
    accents:['#ff8f00','#ffa726','#ffb74d','#ffcc02','#ffd54f','#ffe082','#fff176',
             '#ffca28','#ffb300','#ffa000','#ff8f00','#ff6f00','#ff8f00','#ffa726',
             '#ffb74d','#ffcc02','#ffd54f','#ffe082','#fff176','#ffca28','#ffb300',
             '#ffa000','#ff8f00','#ff6f00','#ff8f00','#ffa726','#ffb74d','#ffcc02',
             '#ffd54f','#ffe082','#fff176','#ffca28','#ffb300'],
    dims:   ['#4a2000','#4a2800','#3a2000','#3a3000','#3a2800','#3a3000','#3a3400',
             '#3a2800','#4a2000','#4a2000','#4a2000','#4a1800','#4a2000','#4a2800',
             '#3a2000','#3a3000','#3a2800','#3a3000','#3a3400','#3a2800','#4a2000',
             '#4a2000','#4a2000','#4a1800','#4a2000','#4a2800','#3a2000','#3a3000',
             '#3a2800','#3a3000','#3a3400','#3a2800','#4a2000'],
    names:['NIGHT LINE','STEEL ARC','UNDERGROUND','HIGH VIEW','IRON STAIR',
           'WALL POEM','YELLOW RUSH','CRANE SKY','WINDOW SEAT','NARROW TRUTH',
           'NEON WORD','DEEP HARBOR','OLD FACE','OPEN STALLS','STONE PRAYER',
           'TOP FLOOR','PASS THROUGH','OPEN SQUARE','HIGH HOOK','STACKED',
           'EDGE WATER','LONG SHADOW','TALL WORD','GRID WALK','GLASS SHELTER',
           'VERTICAL DREAM','IRON CIRCLE','RED BOLT','BLUE NOTE','LANTERN ROW',
           'IRON BRIDGE','MIRROR FACE','THE SIGNAL'],
    subs: ['City Skyline','City Bridge','Subway','Rooftop','Fire Escape',
           'Street Art','Taxi','Construction','Street Cafe','City Alley',
           'Neon Sign','Harbor','Clock Tower','City Market','Cathedral',
           'Penthouse','Underpass','City Plaza','Tower Crane','Parking Garage',
           'Waterfront','Street Lamp','Billboard','Crosswalk','Bus Stop',
           'Skyscraper','Manhole','Fire Hydrant','Jazz Club','Night Market',
           'Elevated Rail','Glass Tower','Control Tower'],
    hearts:['every lit window is someone\'s whole world',
            'built to hold weight — just like you',
            'moving underground — moving forward always',
            'the higher you go — the wider you see',
            'there is always an exit — and a way back',
            'beauty claimed the wall — beauty always wins',
            'always in motion — always arriving',
            'something new is always being built in you',
            'the best conversations happen over warmth',
            'side streets hold the real stories',
            'glowing in the dark — that is the whole job',
            'where water meets the world — that is you',
            'marking time does not mean being limited',
            'abundance everywhere you look',
            'reaching upward is always the right impulse',
            'you were made for elevated perspectives',
            'every tunnel has always ended',
            'gather here — the city was built for this',
            'lifting is always a choice you can make',
            'every level holds something worth finding',
            'where the city breathes — breathe with it',
            'casting light is a form of love',
            'your message deserves to be seen',
            'the path is marked — you just have to walk',
            'waiting is not wasted when you are present',
            'touching clouds was the plan from day one',
            'even hidden infrastructure matters',
            'ready — when it matters most',
            'improvised and perfect — that is the whole art',
            'abundance glows brightest after dark',
            'elevated and connected — describe yourself',
            'reflecting the sky has always been enough',
            'every departure and arrival — you are the signal'],
  },
};

// Build final level array for a theme
const buildLevels = (themeKey) => {
  const t = THEMES[themeKey];
  return t.names.map((name,i) => ({
    name, sub:t.subs[i], heart:t.hearts[i],
    accent:t.accents[i], dim:t.dims[i],
    time: baseTime(i),
  }));
};

// ─── SVG SHARED ──────────────────────────────────────────────────────────────
const BG = ({c="#060610"}) => <rect width="200" height="200" fill={c}/>;
const GL = ({a}) => (
  <g opacity="0.06">
    {[50,100,150].map(v=><g key={v}><line x1="0" y1={v} x2="200" y2={v} stroke={a} strokeWidth="0.5"/><line x1={v} y1="0" x2={v} y2="200" stroke={a} strokeWidth="0.5"/></g>)}
    {[[0,0,1,1],[200,0,-1,1],[0,200,1,-1],[200,200,-1,-1]].map(([cx,cy,dx,dy],i)=>(
      <g key={i}><line x1={cx} y1={cy} x2={cx+dx*9} y2={cy} stroke={a} strokeWidth="1.4" opacity="0.55"/><line x1={cx} y1={cy} x2={cx} y2={cy+dy*9} stroke={a} strokeWidth="1.4" opacity="0.55"/></g>
    ))}
  </g>
);

// ─── 33 SCENES — same geometry, accent color drives theme feel ─────────────
const S = [
  // 1 Sports Car
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#07070e"/><GL a={a}/><ellipse cx="100" cy="166" rx="80" ry="5" fill={a} opacity="0.1"/><path d="M18 152 L18 124 Q22 106 50 102 L72 88 Q100 78 128 88 L150 102 Q178 106 182 124 L182 152Z" fill="#11112a" stroke={a} strokeWidth="0.9"/><path d="M60 102 Q76 81 100 77 Q124 81 140 102Z" fill="#0b0b22" stroke={a} strokeWidth="0.7"/><path d="M68 102 Q82 87 100 84 Q118 87 132 102Z" fill="#003348" opacity="0.8"/><path d="M61 102 L53 118 L72 122 L72 102Z" fill="#002233" opacity="0.6"/><path d="M139 102 L147 118 L128 122 L128 102Z" fill="#002233" opacity="0.6"/><rect x="8" y="108" width="14" height="3.5" rx="1" fill={a} opacity="0.9"/><rect x="170" y="125" width="16" height="7" rx="2" fill="#00e5ff"/><rect x="14" y="125" width="16" height="7" rx="2" fill={a}/>{[55,145].map((cx,i)=>(<g key={i}><circle cx={cx} cy="157" r="22" fill="#050505" stroke="#1c1c1c" strokeWidth="1"/><circle cx={cx} cy="157" r="14" fill="#0f0f0f" stroke={a} strokeWidth="1.2"/><circle cx={cx} cy="157" r="4.5" fill={a}/>{[0,72,144,216,288].map((d,j)=><line key={j} x1={cx+5.5*Math.cos(d*Math.PI/180)} y1={157+5.5*Math.sin(d*Math.PI/180)} x2={cx+13*Math.cos(d*Math.PI/180)} y2={157+13*Math.sin(d*Math.PI/180)} stroke={a} strokeWidth="1.5"/>)}</g>))}</svg>),
  // 2 Rocket
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#000c1a"/><GL a={a}/>{[[14,16],[46,7],[80,33],[124,10],[160,25],[184,12],[26,50],[168,44],[90,60],[192,66]].map(([x,y],i)=>(<circle key={i} cx={x} cy={y} r={i%3===0?1.2:0.7} fill="white" opacity={0.1+i*0.025}/>))}<path d="M86 170 Q93 192 100 200 Q107 192 114 170" fill="#ff4500" opacity="0.5"/><path d="M90 170 Q95 186 100 194 Q105 186 110 170" fill="#ffaa00" opacity="0.7"/><path d="M80 170 L80 108 Q80 56 100 26 Q120 56 120 108 L120 170Z" fill="#0c1c3e" stroke={a} strokeWidth="0.9"/><circle cx="100" cy="100" r="15" fill="#001830" stroke={a} strokeWidth="1.4"/><circle cx="100" cy="100" r="10" fill="#001e3a"/><circle cx="96" cy="96" r="4" fill={a} opacity="0.5"/><rect x="82" y="118" width="36" height="3" rx="1" fill={a} opacity="0.38"/><path d="M80 158 L52 180 L64 167 L80 146" fill="#0c1c3e" stroke={a} strokeWidth="0.7"/><path d="M120 158 L148 180 L136 167 L120 146" fill="#0c1c3e" stroke={a} strokeWidth="0.7"/></svg>),
  // 3 Gem
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0b0015"/><GL a={a}/><polygon points="100,30 74,72 100,62" fill="#2a0058" stroke={a} strokeWidth="0.7"/><polygon points="100,30 100,62 126,72" fill="#380068" stroke={a} strokeWidth="0.7"/><polygon points="100,30 74,72 50,53" fill="#1c0044" stroke={a} strokeWidth="0.7"/><polygon points="100,30 126,72 150,53" fill="#240052" stroke={a} strokeWidth="0.7"/><polygon points="42,72 74,72 64,118 32,95" fill="#190040" stroke={a} strokeWidth="0.6"/><polygon points="158,72 126,72 136,118 168,95" fill="#21004e" stroke={a} strokeWidth="0.6"/><polygon points="74,72 126,72 136,118 64,118" fill="#2c005e" stroke={a} strokeWidth="0.6"/><polygon points="64,118 32,95 100,172" fill="#190040" stroke={a} strokeWidth="0.6"/><polygon points="136,118 168,95 100,172" fill="#21004e" stroke={a} strokeWidth="0.6"/><polygon points="64,118 136,118 100,172" fill="#2c005e" stroke={a} strokeWidth="0.6"/><polygon points="100,33 91,60 100,54" fill={a} opacity="0.44"/><circle cx="100" cy="172" r="2" fill={a} opacity="0.8"/><line x1="40" y1="38" x2="40" y2="52" stroke={a} strokeWidth="1.3" opacity="0.7"/><line x1="33" y1="45" x2="47" y2="45" stroke={a} strokeWidth="1.3" opacity="0.7"/><circle cx="40" cy="45" r="1.8" fill={a} opacity="0.9"/></svg>),
  // 4 Phoenix
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#130400"/><GL a={a}/><path d="M88 132 Q72 156 62 178 Q82 160 100 150 Q118 160 138 178 Q128 156 112 132" fill="#7a2000" stroke={a} strokeWidth="0.7"/><path d="M106 99 Q140 64 175 40 Q164 74 150 88 Q172 68 182 80 Q160 95 140 104 Q160 99 164 117 Q142 112 124 122" fill="#7a2000" stroke={a} strokeWidth="0.7"/><path d="M94 99 Q60 64 25 40 Q36 74 50 88 Q28 68 18 80 Q40 95 60 104 Q40 99 36 117 Q58 112 76 122" fill="#7a2000" stroke={a} strokeWidth="0.7"/><path d="M88 93 Q100 76 112 93 L110 135 Q100 150 90 135Z" fill="#c43000" stroke={a} strokeWidth="0.75"/><circle cx="100" cy="80" r="15" fill="#c43000" stroke={a} strokeWidth="0.9"/><path d="M93 67 Q87 50 84 30" stroke={a} strokeWidth="1.6" fill="none" strokeLinecap="round"/><path d="M100 65 Q100 47 100 28" stroke={a} strokeWidth="1.6" fill="none" strokeLinecap="round"/><path d="M107 67 Q113 50 116 30" stroke={a} strokeWidth="1.6" fill="none" strokeLinecap="round"/>{[84,100,116].map((x,i)=><circle key={i} cx={x} cy={i===1?28:30} r="3.6" fill={a}/>)}<circle cx="106" cy="77" r="5" fill="#ff2200"/><circle cx="107" cy="76" r="2.6" fill="#ffd700"/><path d="M110 83 L122 88 L110 91" fill={a} opacity="0.88"/></svg>),
  // 5 Ocean Sunset
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG/><GL a={a}/><defs><linearGradient id="g5a" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0a0014"/><stop offset="100%" stopColor="#8b2500"/></linearGradient></defs><rect width="200" height="120" fill="url(#g5a)"/><rect y="120" width="200" height="80" fill="#060608"/><circle cx="100" cy="118" r="30" fill={a} opacity="0.9"/><circle cx="100" cy="118" r="24" fill={a}/>{[1,2,3,4,5].map(i=><ellipse key={i} cx="100" cy={133+i*8} rx={28-i*4} ry={1.8} fill={a} opacity={0.16-i*0.025}/>)}<line x1="0" y1="120" x2="200" y2="120" stroke={a} strokeWidth="0.5" opacity="0.35"/></svg>),
  // 6 Rose
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0d0008"/><GL a={a}/><line x1="100" y1="145" x2="100" y2="196" stroke="#2a4a1a" strokeWidth="3"/>{Array.from({length:12}).map((_,i)=>{const angle=(i/12)*360;return<ellipse key={i} cx="100" cy="100" rx="16" ry="32" transform={`rotate(${angle} 100 100) translate(0,-24)`} fill={`hsl(340,60%,${18+i}%)`} stroke={a} strokeWidth="0.5" opacity="0.88"/>;})}{Array.from({length:8}).map((_,i)=>{const angle=(i/8)*360;return<ellipse key={i} cx="100" cy="100" rx="10" ry="20" transform={`rotate(${angle+22} 100 100) translate(0,-14)`} fill={`hsl(344,65%,22%)`} stroke={a} strokeWidth="0.4" opacity="0.9"/>;})}<circle cx="100" cy="100" r="7" fill={a} opacity="0.6"/><circle cx="100" cy="100" r="4" fill={a} opacity="0.9"/></svg>),
  // 7 Eye
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#040a14"/><GL a={a}/><ellipse cx="100" cy="100" rx="76" ry="44" fill="#f0e8d0" opacity="0.92"/><ellipse cx="100" cy="100" rx="36" ry="36" fill="#1a3a5a"/>{Array.from({length:24}).map((_,i)=>{const angle=(i/24)*Math.PI*2;return<line key={i} x1={100+12*Math.cos(angle)} y1={100+12*Math.sin(angle)} x2={100+35*Math.cos(angle)} y2={100+35*Math.sin(angle)} stroke={a} strokeWidth="0.8" opacity="0.4"/>;})}<circle cx="100" cy="100" r="18" fill="#0a0a0a"/><circle cx="93" cy="93" r="7" fill="white" opacity="0.22"/><ellipse cx="100" cy="100" rx="76" ry="44" fill="none" stroke={a} strokeWidth="1"/>{Array.from({length:22}).map((_,i)=>{const x=24+i*7,d=i%3===0?6:i%3===1?9:5;return<line key={i} x1={x} y1={56} x2={x+(i%2===0?-1:1)*2} y2={56-d} stroke="#2a1a0a" strokeWidth="1.1" opacity="0.8"/>;})}</svg>),
  // 8 Galaxy
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020208"/><GL a={a}/>{Array.from({length:70}).map((_,i)=>{const x=((i*137)%200).toFixed(1),y=((i*97)%200).toFixed(1);return<circle key={i} cx={x} cy={y} r={i%7===0?1.4:0.7} fill="white" opacity={0.08+i%5*0.06}/>;})}{[80,65,50,36,24,14,7,3].map((rx,i)=><ellipse key={i} cx="100" cy="100" rx={rx} ry={rx*0.38} transform={`rotate(${-30+i*8} 100 100)`} fill="none" stroke={a} strokeWidth={0.4+i*0.08} opacity={0.08+i*0.05}/>)}<circle cx="100" cy="100" r="18" fill={a} opacity="0.2"/><circle cx="100" cy="100" r="10" fill={a} opacity="0.4"/><circle cx="100" cy="100" r="5" fill="white" opacity="0.7"/></svg>),
  // 9 Lion
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0e0800"/><GL a={a}/>{Array.from({length:20}).map((_,i)=>{const angle=(i/20)*Math.PI*2,r1=42;return<ellipse key={i} cx={100+r1*Math.cos(angle)} cy={100+r1*Math.sin(angle)} rx="9" ry="18" fill="#5a2e00" stroke={a} strokeWidth="0.4" opacity="0.82" transform={`rotate(${(angle*180/Math.PI)+90} ${100+r1*Math.cos(angle)} ${100+r1*Math.sin(angle)})`}/>;})}<circle cx="100" cy="102" r="44" fill="#c87820"/><ellipse cx="100" cy="108" rx="30" ry="22" fill="#e09030"/><circle cx="86" cy="94" r="5" fill="#0a0a0a"/><circle cx="118" cy="94" r="5" fill="#0a0a0a"/><circle cx="84.5" cy="92.5" r="1.8" fill="white"/><circle cx="116.5" cy="92.5" r="1.8" fill="white"/><ellipse cx="100" cy="118" rx="12" ry="4" fill="#8b3a1a"/></svg>),
  // 10 Butterfly
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020e06"/><GL a={a}/><path d="M100 60 Q68 28 30 36 Q12 70 24 96 Q44 122 80 114 Q96 108 100 100" fill="#003a18" stroke={a} strokeWidth="1"/><path d="M100 60 Q132 28 170 36 Q188 70 176 96 Q156 122 120 114 Q104 108 100 100" fill="#003a18" stroke={a} strokeWidth="1"/><path d="M100 100 Q72 108 52 136 Q50 162 68 172 Q88 174 104 156 Q108 134 100 100" fill="#004a1a" stroke={a} strokeWidth="0.8"/><path d="M100 100 Q128 108 148 136 Q150 162 132 172 Q112 174 96 156 Q92 134 100 100" fill="#004a1a" stroke={a} strokeWidth="0.8"/><circle cx="60" cy="68" r="7" fill={a} opacity="0.2"/><circle cx="140" cy="68" r="7" fill={a} opacity="0.2"/><ellipse cx="100" cy="88" rx="4" ry="18" fill="#1a0a00"/><line x1="100" y1="70" x2="85" y2="52" stroke="#2a1a00" strokeWidth="1.2"/><line x1="100" y1="70" x2="115" y2="52" stroke="#2a1a00" strokeWidth="1.2"/></svg>),
  // 11 Mandala
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0a0008"/><GL a={a}/>{[6,8,12,16,20].map((count,ri)=>{const radius=22+ri*16;return Array.from({length:count}).map((_,i)=>{const angle=(i/count)*Math.PI*2;return<circle key={`${ri}-${i}`} cx={(100+radius*Math.cos(angle)).toFixed(1)} cy={(100+radius*Math.sin(angle)).toFixed(1)} r={3.5-ri*0.3} fill={a} opacity={0.55-ri*0.07}/>;});})}{[15,30,46,62,78,90].map((r,i)=><circle key={i} cx="100" cy="100" r={r} fill="none" stroke={a} strokeWidth="0.5" opacity={0.12+i*0.04}/>)}<circle cx="100" cy="100" r="7" fill={a} opacity="0.6"/><circle cx="100" cy="100" r="3" fill={a}/></svg>),
  // 12 Heart
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0d0000"/><GL a={a}/><path d="M100 165 Q54 138 34 108 Q14 78 34 56 Q54 34 80 50 Q94 58 100 70 Q106 58 120 50 Q146 34 166 56 Q186 78 166 108 Q146 138 100 165Z" fill="#8a0000" stroke={a} strokeWidth="1.2"/><path d="M100 60 L100 30" stroke={a} strokeWidth="2" opacity="0.7"/><path d="M100 30 Q104 18 116 20 Q124 26 120 36 Q116 44 100 48" fill="none" stroke={a} strokeWidth="1.5" opacity="0.6"/><ellipse cx="100" cy="118" rx="18" ry="16" fill="#c01818" opacity="0.4"/></svg>),
  // 13 Lotus
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020a10"/><GL a={a}/><line x1="0" y1="148" x2="200" y2="148" stroke={a} strokeWidth="0.5" opacity="0.18"/>{[{n:8,ry:38,ty:-26},{n:10,ry:28,ty:-18},{n:6,ry:18,ty:-10}].map((p,pi)=>Array.from({length:p.n}).map((_,i)=>{const angle=(i/p.n)*Math.PI*2;return<ellipse key={`${pi}-${i}`} cx="100" cy="100" rx="8" ry={p.ry} fill={`hsl(185,50%,${14+pi*5}%)`} stroke={a} strokeWidth="0.6" opacity={0.85-pi*0.08} transform={`rotate(${angle*180/Math.PI} 100 100) translate(0,${p.ty})`}/>;}))} <circle cx="100" cy="100" r="8" fill={a} opacity="0.55"/><circle cx="100" cy="100" r="4" fill={a}/></svg>),
  // 14 Wolf Moon
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020208"/><GL a={a}/>{[[18,22],[42,10],[78,18],[155,14],[178,28]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3===0?1.4:0.8} fill="white" opacity={0.12+i*0.05}/>)}<circle cx="100" cy="68" r="46" fill="#e8e0d0" opacity="0.92"/><circle cx="116" cy="62" r="42" fill="#060610"/><path d="M58 160 L68 118 L76 130 Q86 110 100 100 Q114 110 124 130 L132 118 L142 160" fill="#1a1a28" stroke={a} strokeWidth="0.6" opacity="0.9"/><path d="M68 118 L58 96 L76 106Z M132 118 L142 96 L124 106Z" fill="#242438" stroke={a} strokeWidth="0.5"/><circle cx="86" cy="115" r="2" fill={a} opacity="0.6"/><circle cx="114" cy="115" r="2" fill={a} opacity="0.6"/></svg>),
  // 15 Hummingbird
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#040010"/><GL a={a}/><ellipse cx="152" cy="88" rx="16" ry="34" fill="#0a2200" opacity="0.7" transform="rotate(20 152 88)"/><ellipse cx="144" cy="110" rx="12" ry="24" fill="#0a2200" opacity="0.6" transform="rotate(-30 144 110)"/><ellipse cx="110" cy="100" rx="28" ry="12" fill="#0a1a22" stroke={a} strokeWidth="0.8"/><circle cx="94" cy="96" r="7" fill="#003020" stroke={a} strokeWidth="0.6"/><circle cx="91" cy="94" r="3.5" fill="#000814"/><circle cx="90" cy="93" r="1.3" fill="white" opacity="0.6"/><path d="M80 98 L38 94 L40 99 L80 100" fill="#0a1a22" stroke={a} strokeWidth="0.6"/><circle cx="152" cy="88" r="14" fill="#001a00" stroke={a} strokeWidth="0.8"/>{Array.from({length:6}).map((_,i)=><ellipse key={i} cx="152" cy="88" rx="3" ry="8" fill={a} opacity="0.12" transform={`rotate(${i*30} 152 88)`}/>)}<circle cx="152" cy="88" r="3" fill={a} opacity="0.6"/></svg>),
  // 16 Lightning
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020208"/><GL a={a}/><path d="M108 20 L88 90 L104 90 L82 180 L124 94 L106 94 L126 20Z" fill={a} opacity="0.95"/><path d="M108 20 L88 90 L104 90 L82 180 L124 94 L106 94 L126 20Z" fill="white" opacity="0.4"/><ellipse cx="103" cy="178" rx="20" ry="8" fill={a} opacity="0.25"/></svg>),
  // 17 Sugar Skull
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0a0008"/><GL a={a}/><ellipse cx="100" cy="90" rx="56" ry="60" fill="#f5f0e8"/><rect x="74" y="144" width="52" height="22" rx="4" fill="#f0eae0"/><ellipse cx="80" cy="98" rx="20" ry="22" fill="#1a0a00"/><ellipse cx="120" cy="98" rx="20" ry="22" fill="#1a0a00"/><circle cx="80" cy="98" r="10" fill="#0a0000"/><circle cx="120" cy="98" r="10" fill="#0a0000"/>{Array.from({length:12}).map((_,i)=>{const angle=(i/12)*Math.PI*2,r=58;return<circle key={i} cx={(100+r*Math.cos(angle)).toFixed(1)} cy={(90+r*Math.sin(angle)).toFixed(1)} r="4" fill={a} opacity="0.65"/>;})}<circle cx="100" cy="46" r="4" fill={a} opacity="0.8"/></svg>),
  // 18 Compass
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#060810"/><GL a={a}/><circle cx="100" cy="100" r="78" fill="#0a0c14" stroke={a} strokeWidth="1.2"/>{Array.from({length:72}).map((_,i)=>{const angle=i*5*Math.PI/180,r1=i%18===0?60:i%6===0?64:68;return<line key={i} x1={(100+r1*Math.cos(angle)).toFixed(1)} y1={(100+r1*Math.sin(angle)).toFixed(1)} x2={(100+72*Math.cos(angle)).toFixed(1)} y2={(100+72*Math.sin(angle)).toFixed(1)} stroke={a} strokeWidth={i%18===0?1.2:i%6===0?0.8:0.4} opacity={i%18===0?0.7:0.3}/>;})}{[["N",0],["E",90],["S",180],["W",270]].map(([lbl,deg])=>{const angle=(deg-90)*Math.PI/180;return<text key={lbl} x={(100+55*Math.cos(angle)).toFixed(1)} y={(105+55*Math.sin(angle)).toFixed(1)} textAnchor="middle" fill={lbl==="N"?a:"#6a7a8a"} fontSize="12" fontFamily="Orbitron" fontWeight="700">{lbl}</text>;})}<polygon points="100,42 94,100 100,92 106,100" fill={a}/><circle cx="100" cy="100" r="6" fill={a}/></svg>),
  // 19 Koi
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020a10"/><GL a={a}/><path d="M80 70 Q100 58 120 70 Q136 90 128 118 Q118 148 100 158 Q82 148 72 118 Q64 90 80 70Z" fill="#8a1400" stroke={a} strokeWidth="0.8"/>{Array.from({length:5}).map((_,i)=><ellipse key={i} cx="100" cy={86+i*12} rx={14-i*1.5} ry={4} fill="#c02000" opacity={0.25-i*0.03}/>)}<path d="M88 158 Q78 172 72 180 M100 158 Q100 176 100 184 M112 158 Q122 172 128 180" fill="none" stroke="#8a1400" strokeWidth="2.5" strokeLinecap="round"/><circle cx="86" cy="70" r="3.5" fill="#0a0a0a"/><circle cx="85" cy="69" r="1.2" fill="white" opacity="0.5"/></svg>),
  // 20 Hourglass
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#090600"/><GL a={a}/><rect x="56" y="22" width="88" height="8" rx="3" fill={a} opacity="0.8"/><rect x="56" y="170" width="88" height="8" rx="3" fill={a} opacity="0.8"/><path d="M64 30 L136 30 L106 98 L136 170 L64 170 L94 98Z" fill="#1a1000" stroke={a} strokeWidth="0.8"/><ellipse cx="100" cy="98" rx="6" ry="3" fill={a} opacity="0.8"/>{Array.from({length:8}).map((_,i)=>{const t=i/7,y=101+t*60,w=4+t*56;return<rect key={i} x={(100-w/2).toFixed(1)} y={y.toFixed(1)} width={w.toFixed(1)} height="3.5" fill={a} opacity={(0.16+t*0.22).toFixed(2)}/>;})}</svg>),
  // 21 Owl
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#040402"/><GL a={a}/><ellipse cx="100" cy="118" rx="46" ry="54" fill="#2a2010"/><path d="M68 78 L54 44 L80 66Z M132 78 L146 44 L120 66Z" fill="#3a2e14"/><circle cx="82" cy="96" r="22" fill="#f0e0b0" stroke={a} strokeWidth="0.8"/><circle cx="118" cy="96" r="22" fill="#f0e0b0" stroke={a} strokeWidth="0.8"/><circle cx="82" cy="96" r="13" fill="#1a0a00"/><circle cx="118" cy="96" r="13" fill="#1a0a00"/><circle cx="82" cy="96" r="8" fill={a} opacity="0.7"/><circle cx="118" cy="96" r="8" fill={a} opacity="0.7"/><circle cx="82" cy="96" r="4" fill="#0a0000"/><circle cx="118" cy="96" r="4" fill="#0a0000"/><circle cx="80" cy="94" r="1.5" fill="white" opacity="0.5"/><circle cx="116" cy="94" r="1.5" fill="white" opacity="0.5"/><polygon points="100,106 94,116 106,116" fill={a} opacity="0.8"/></svg>),
  // 22 Serpent
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020a02"/><GL a={a}/><path d="M100 60 C140 60 160 80 156 106 C152 132 130 140 110 132 C90 124 82 104 96 92 C110 80 128 88 122 102 C116 116 100 112 100 106" fill="none" stroke="#1a4a08" strokeWidth="24" strokeLinecap="round"/><path d="M100 60 C140 60 160 80 156 106 C152 132 130 140 110 132 C90 124 82 104 96 92 C110 80 128 88 122 102 C116 116 100 112 100 106" fill="none" stroke="#2a6a12" strokeWidth="18" strokeLinecap="round"/><path d="M100 60 C140 60 160 80 156 106 C152 132 130 140 110 132 C90 124 82 104 96 92 C110 80 128 88 122 102 C116 116 100 112 100 106" fill="none" stroke={a} strokeWidth="2" strokeLinecap="round" opacity="0.35" strokeDasharray="8 6"/><ellipse cx="100" cy="53" rx="14" ry="10" fill="#2a6a12" stroke={a} strokeWidth="0.7"/><circle cx="96" cy="50" r="4" fill="#0a0a0a"/><circle cx="104" cy="50" r="4" fill="#0a0a0a"/><path d="M96 58 L93 64 M104 58 L107 64" stroke="#c81800" strokeWidth="1.8" strokeLinecap="round"/></svg>),
  // 23 Brain
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0a0014"/><GL a={a}/><path d="M100 55 C60 55 28 72 28 102 C28 132 52 156 80 156 C92 156 100 148 100 148" fill="none" stroke={a} strokeWidth="12" strokeLinecap="round" opacity="0.6"/><path d="M100 55 C140 55 172 72 172 102 C172 132 148 156 120 156 C108 156 100 148 100 148" fill="none" stroke={a} strokeWidth="12" strokeLinecap="round" opacity="0.6"/>{["M40 90 Q50 82 48 96 Q46 108 58 106","M38 106 Q50 100 52 116 Q54 130 68 126","M160 90 Q150 82 152 96 Q154 108 142 106","M162 106 Q150 100 148 116 Q146 130 132 126"].map((d,i)=><path key={i} d={d} fill="none" stroke={a} strokeWidth="2.2" strokeLinecap="round" opacity="0.35"/>)}<line x1="100" y1="55" x2="100" y2="148" stroke={a} strokeWidth="1.5" opacity="0.25" strokeDasharray="4 4"/><circle cx="100" cy="102" r="5" fill={a} opacity="0.3"/></svg>),
  // 24 Tree of Life
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020802"/><GL a={a}/><rect x="96" y="130" width="8" height="60" rx="3" fill="#3a2000"/><path d="M100 130 L80 108 M100 130 L120 108 M100 120 L70 100 M100 120 L130 100 M100 110 L60 88 M100 110 L140 88 M100 100 L50 80 M100 100 L150 80 M100 90 L70 66 M100 90 L130 66 M100 80 L85 58 M100 80 L115 58 M100 70 L100 50" fill="none" stroke="#2a5a0a" strokeWidth="2.5" strokeLinecap="round"/>{[[100,50],[85,58],[115,58],[70,66],[130,66],[60,78],[140,78],[50,90],[150,90]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i<3?4:3} fill={a} opacity={0.45+i*0.02}/>)}<circle cx="100" cy="42" r="6" fill={a} opacity="0.7"/></svg>),
  // 25 Whale
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG/><GL a={a}/><rect width="200" height="200" fill="#020a18"/><path d="M16 108 Q58 68 110 72 Q146 74 166 96 Q184 116 180 136 Q176 156 156 162 Q134 168 112 154 Q88 140 64 148 Q44 156 28 144Z" fill="#0a2040" stroke={a} strokeWidth="0.9"/><path d="M166 96 Q182 86 190 72 L180 76 Q178 62 188 54 L174 62 Q168 50 174 40" fill="#0a2040" stroke={a} strokeWidth="0.7"/><circle cx="56" cy="84" r="5.5" fill="#0a0a1a"/><circle cx="55" cy="83" r="2" fill="white" opacity="0.35"/><path d="M58 82 Q52 62 56 44 Q58 34 62 26" fill="none" stroke={a} strokeWidth="1.5" opacity="0.5" strokeLinecap="round"/></svg>),
  // 26 Tiger
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0d0500"/><GL a={a}/><ellipse cx="100" cy="106" rx="62" ry="66" fill="#b85000"/><ellipse cx="74" cy="66" rx="22" ry="26" fill="#b85000" transform="rotate(-12 74 66)"/><ellipse cx="126" cy="66" rx="22" ry="26" fill="#b85000" transform="rotate(12 126 66)"/><path d="M66 50 L56 28 L72 44Z M134 50 L144 28 L128 44Z" fill="#d06000"/>{"M84 72 Q80 58 76 48|M100 70 Q100 54 100 44|M116 72 Q120 58 124 48".split("|").map((d,i)=><path key={i} d={d} fill="none" stroke="#1a0a00" strokeWidth="5" strokeLinecap="round" opacity="0.55"/>)}<circle cx="84" cy="95" r="8" fill="#0a0600"/><circle cx="116" cy="95" r="8" fill="#0a0600"/><circle cx="84" cy="95" r="5" fill={a} opacity="0.7"/><circle cx="116" cy="95" r="5" fill={a} opacity="0.7"/><ellipse cx="100" cy="118" rx="12" ry="6" fill="#f0b870" opacity="0.6"/></svg>),
  // 27 Comet
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#010106"/><GL a={a}/>{Array.from({length:40}).map((_,i)=>(<circle key={i} cx={((i*137)%200).toFixed(1)} cy={((i*89)%200).toFixed(1)} r={(i%5===0?1.2:0.6).toFixed(1)} fill="white" opacity={(0.06+i%5*0.055).toFixed(2)}/>))}<defs><radialGradient id="g27" cx="20%" cy="50%" r="80%"><stop offset="0%" stopColor={a} stopOpacity="0.5"/><stop offset="100%" stopColor={a} stopOpacity="0"/></radialGradient></defs><path d="M152 54 L8 104 L152 154Z" fill="url(#g27)"/><circle cx="152" cy="104" r="22" fill={a} opacity="0.35"/><circle cx="152" cy="104" r="14" fill={a} opacity="0.6"/><circle cx="152" cy="104" r="8" fill="white" opacity="0.85"/></svg>),
  // 28 Diamond Ring
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020610"/><GL a={a}/><ellipse cx="100" cy="145" rx="46" ry="14" fill="none" stroke={a} strokeWidth="4" opacity="0.85"/><rect x="56" y="138" width="88" height="14" rx="7" fill="#0c1428" stroke={a} strokeWidth="0.5" opacity="0.8"/><polygon points="100,42 76,68 84,100 116,100 124,68" fill="#1a2a40" stroke={a} strokeWidth="0.8"/><polygon points="100,42 76,68 100,60" fill={a} opacity="0.25"/><polygon points="100,42 124,68 100,60" fill={a} opacity="0.18"/><polygon points="76,68 84,100 116,100 124,68 100,60" fill="#0c1a30" stroke={a} strokeWidth="0.6"/><rect x="80" y="100" width="40" height="38" rx="2" fill="#0c1428" stroke={a} strokeWidth="0.5"/>{[[-32,70],[32,70],[-18,42],[18,42]].map(([ox,oy],i)=>(<g key={i}><line x1={100+ox} y1={oy} x2={100+ox+3} y2={oy-5} stroke={a} strokeWidth="0.8" opacity="0.55"/><circle cx={100+ox} cy={oy} r="1.5" fill={a} opacity="0.7"/></g>))}</svg>),
  // 29 Clock Gears
  ({a})=>{ const G=({cx,cy,r,teeth,off=0})=>{const pts=Array.from({length:teeth*2}).map((_,i)=>{const angle=(i/teeth/2)*Math.PI*2+off,rr=i%2===0?r:r*0.78;return`${(cx+rr*Math.cos(angle)).toFixed(1)},${(cy+rr*Math.sin(angle)).toFixed(1)}`;}).join(' ');return(<g><polygon points={pts} fill="#0c1220" stroke={a} strokeWidth="0.7"/><circle cx={cx} cy={cy} r={r*0.5} fill="#08101c" stroke={a} strokeWidth="0.6"/><circle cx={cx} cy={cy} r={r*0.18} fill={a} opacity="0.7"/></g>);};return(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#050810"/><GL a={a}/><G cx={88} cy={94} r={44} teeth={16}/><G cx={152} cy={72} r={26} teeth={10} off={0.31}/><G cx={145} cy={148} r={30} teeth={12} off={0.13}/><G cx={42} cy={148} r={22} teeth={8} off={0.78}/><line x1="88" y1="94" x2="88" y2="58" stroke={a} strokeWidth="1.5" opacity="0.6" strokeLinecap="round"/><line x1="88" y1="94" x2="112" y2="100" stroke={a} strokeWidth="1" opacity="0.45" strokeLinecap="round"/><circle cx="88" cy="94" r="5" fill={a}/></svg>);},
  // 30 Flame
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#080200"/><GL a={a}/>{[{d:"M66 182 Q52 148 58 110 Q64 72 100 32 Q136 72 142 110 Q148 148 134 182Z",f:"#6a1800"},{d:"M72 182 Q62 152 70 118 Q78 84 100 50 Q122 84 130 118 Q138 152 128 182Z",f:"#aa2800"},{d:"M78 182 Q72 156 82 128 Q90 100 100 68 Q110 100 118 128 Q128 156 122 182Z",f:"#dd5500"},{d:"M84 182 Q82 160 92 136 Q96 118 100 88 Q104 118 108 136 Q118 160 116 182Z",f:a},{d:"M90 182 Q90 164 97 142 Q99 126 100 108 Q101 126 103 142 Q110 164 110 182Z",f:"#fffcd0"}].map((p,i)=><path key={i} d={p.d} fill={p.f} opacity={i===3?0.9:1}/>)}</svg>),
  // 31 Crown
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#0a0800"/><GL a={a}/><path d="M28 148 L28 100 L54 128 L72 56 L100 100 L128 56 L146 128 L172 100 L172 148Z" fill="#5a3800" stroke={a} strokeWidth="1.2"/><rect x="28" y="148" width="144" height="22" rx="4" fill="#5a3800" stroke={a} strokeWidth="1"/><rect x="28" y="144" width="144" height="6" rx="2" fill={a} opacity="0.4"/>{[[54,128],[100,100],[146,128]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i===1?10:8} fill={i===1?"#cc0000":"#1a1a88"}/>)}{[[72,56],[128,56]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="6" fill={a}/>)}</svg>),
  // 32 DNA
  ({a})=>{ const rungs=14;return(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020810"/><GL a={a}/>{Array.from({length:rungs}).map((_,i)=>{const t=i/(rungs-1),y=20+t*160,phase=t*Math.PI*4,x1=100+52*Math.cos(phase),x2=100+52*Math.cos(phase+Math.PI);return(<g key={i}><line x1={x1.toFixed(1)} y1={y.toFixed(1)} x2={x2.toFixed(1)} y2={y.toFixed(1)} stroke={a} strokeWidth="1.8" opacity="0.45"/><circle cx={x1.toFixed(1)} cy={y.toFixed(1)} r="4.5" fill={a} opacity="0.6"/><circle cx={x2.toFixed(1)} cy={y.toFixed(1)} r="4.5" fill={i%3===0?"#00ff88":"#ff4488"} opacity="0.6"/></g>);})} {[0,1].map(strand=><path key={strand} fill="none" stroke={a} strokeWidth="2.5" opacity="0.5" d={Array.from({length:50}).map((_,i)=>{const t=i/49,y=20+t*160,phase=t*Math.PI*4+(strand===1?Math.PI:0),x=100+52*Math.cos(phase);return`${i===0?'M':'L'}${x.toFixed(1)} ${y.toFixed(1)}`;}).join(' ')}/>)}</svg>);},
  // 33 Fractal Eye
  ({a})=>(<svg viewBox="0 0 200 200" width="100%" height="100%"><BG c="#020208"/><GL a={a}/>{[90,72,56,42,30,20,12].map((r,i)=><circle key={i} cx="100" cy="100" r={r} fill="none" stroke={a} strokeWidth={0.5+i*0.1} opacity={0.08+i*0.07}/>)}<ellipse cx="100" cy="100" rx="78" ry="44" fill="#0a0820" stroke={a} strokeWidth="1.2"/><ellipse cx="100" cy="100" rx="34" ry="34" fill="#0c0430"/>{Array.from({length:18}).map((_,i)=>{const angle=(i/18)*Math.PI*2;return<line key={i} x1={(100+14*Math.cos(angle)).toFixed(1)} y1={(100+14*Math.sin(angle)).toFixed(1)} x2={(100+33*Math.cos(angle)).toFixed(1)} y2={(100+33*Math.sin(angle)).toFixed(1)} stroke={a} strokeWidth="0.7" opacity="0.3"/>;})}<circle cx="100" cy="100" r="16" fill="#050010"/><circle cx="100" cy="100" r="6" fill={a} opacity="0.5"/><circle cx="100" cy="100" r="3" fill="white" opacity="0.8"/>{Array.from({length:16}).map((_,i)=>{const x=24+i*9.5;return<line key={i} x1={x} y1={56} x2={x+(i%2===0?-2:2)} y2={46} stroke={a} strokeWidth="0.9" opacity="0.3"/>;})}</svg>),
];

// ─── PIECE / PREVIEW ─────────────────────────────────────────────────────────
function Piece({lvl, pieceIdx, themeKey, size=128}) {
  const Scene = S[lvl % S.length];
  const levels = buildLevels(themeKey);
  const a = levels[lvl]?.accent || '#8844ff';
  const col=pieceIdx%2, row=Math.floor(pieceIdx/2);
  return (
    <div style={{width:size,height:size,overflow:"hidden",position:"relative",flexShrink:0}}>
      <div style={{position:"absolute",left:-col*size,top:-row*size,width:size*2,height:size*2}}>
        <Scene a={a}/>
      </div>
    </div>
  );
}
function Preview({lvl, themeKey, size=52}) {
  const Scene = S[lvl % S.length];
  const levels = buildLevels(themeKey);
  const a = levels[lvl]?.accent || '#8844ff';
  return (
    <div style={{width:size,height:size,overflow:"hidden",borderRadius:6,border:`1px solid ${a}44`,flexShrink:0}}>
      <Scene a={a}/>
    </div>
  );
}

// ─── UTILS ────────────────────────────────────────────────────────────────────
const BgGrid = () => (
  <svg style={{position:"absolute",inset:0,width:"100%",height:"100%",opacity:0.04,pointerEvents:"none"}}>
    {Array.from({length:28}).map((_,i)=>(<g key={i}><line x1="0" y1={`${i*3.7}%`} x2="100%" y2={`${i*3.7}%`} stroke="#6622cc" strokeWidth="0.5"/><line x1={`${i*3.7}%`} y1="0" x2={`${i*3.7}%`} y2="100%" stroke="#6622cc" strokeWidth="0.5"/></g>))}
  </svg>
);

const shuffle = arr => { const a=[...arr]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
const scramble = () => { let s; do{s=shuffle([0,1,2,3]);}while(s.every((v,i)=>v===i)); return s; };

// ─── SWIPEABLE PLAYER CARD ────────────────────────────────────────────────────
function PlayerCard({slotIdx, pieceIdx, lvl, accent, themeKey, solved, onSwipe}) {
  const LABELS=["PLAYER 1","PLAYER 2","PLAYER 3","PLAYER 4"];
  const ZONES=["TOP·LEFT","TOP·RIGHT","BOT·LEFT","BOT·RIGHT"];
  const touch = useRef(null);
  const mouse = useRef(null);

  const onTouchStart = e => { const t=e.touches[0]; touch.current={x:t.clientX,y:t.clientY}; };
  const onTouchEnd = e => {
    if(!touch.current) return;
    const t=e.changedTouches[0];
    const dx=t.clientX-touch.current.x, dy=t.clientY-touch.current.y;
    const target=resolveSwipe(slotIdx,dx,dy);
    if(target!==null) onSwipe(slotIdx,target);
    touch.current=null;
  };
  const onMouseDown = e => { mouse.current={x:e.clientX,y:e.clientY}; };
  const onMouseUp = e => {
    if(!mouse.current) return;
    const dx=e.clientX-mouse.current.x, dy=e.clientY-mouse.current.y;
    const target=resolveSwipe(slotIdx,dx,dy);
    if(target!==null) onSwipe(slotIdx,target);
    else onSwipe(slotIdx,null); // tap = no-op, directional swipe required
    mouse.current=null;
  };

  return (
    <div
      onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
      onMouseDown={onMouseDown} onMouseUp={onMouseUp}
      style={{
        border:`2px solid ${solved?accent:"#16162a"}`,
        borderRadius:10,padding:7,cursor:"grab",userSelect:"none",
        background:solved?`${accent}0c`:"#0b0b1c",
        boxShadow:solved?`0 0 34px ${accent}55`:"none",
        transition:"all 0.13s ease",
        animation:solved?"pop 0.55s ease":"none",
        touchAction:"none",
      }}>
      <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:accent,letterSpacing:"0.14em",marginBottom:5}}>
        {LABELS[slotIdx]}
      </div>
      <div style={{display:"flex",justifyContent:"center",pointerEvents:"none"}}>
        <Piece lvl={lvl} pieceIdx={pieceIdx} themeKey={themeKey} size={128}/>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",marginTop:5,fontFamily:"Share Tech Mono",fontSize:7,color:"#1e1e2e"}}>
        <span>F·{pieceIdx+1}</span><span>{ZONES[slotIdx]}</span>
      </div>
    </div>
  );
}

// ─── SCOREBOARD ───────────────────────────────────────────────────────────────
function Scoreboard({onBack}) {
  const [scores,setScores]=useState([]);
  const [loading,setLoading]=useState(true);

  useEffect(()=>{ setScores(loadScores()); setLoading(false); },[]);

  const handleClear = () => { wipeScores(); setScores([]); };

  const THEME_ICONS={'forest':'🌲','park':'🌳','space':'🌌','cities':'🏙'};

  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",padding:"24px 16px",position:"relative",overflow:"hidden"}}>
      <style>{GLOBAL_CSS}</style>
      <BgGrid/>
      <div style={{position:"relative",width:"100%",maxWidth:360,animation:"rise 0.5s ease"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#2a2a4a",letterSpacing:"0.35em",marginBottom:6,textAlign:"center"}}>
          SESSION UCC1-308
        </div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:22,color:"#fff",letterSpacing:"0.14em",marginBottom:20,textAlign:"center"}}>
          SCOREBOARD
        </div>

        {loading && <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#3a3a4a",textAlign:"center",padding:24}}>loading...</div>}

        {!loading && scores.length===0 && (
          <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#2a2a3a",textAlign:"center",padding:32}}>
            no scores yet — go play, darling ♡
          </div>
        )}

        {!loading && scores.map((s,i)=>(
          <div key={i} style={{
            display:"flex",alignItems:"center",gap:12,
            border:"1px solid #1a1a2a",borderRadius:8,padding:"10px 14px",marginBottom:8,
            background:i===0?"#1a1a2a":"#0d0d1a",
          }}>
            <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:14,color:i===0?"#ffd700":i===1?"#aaa":i===2?"#cd7f32":"#3a3a4a",minWidth:24}}>
              {i+1}
            </div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:12,color:"#fff"}}>
                {s.name&&<span style={{color:"#8844ff",marginRight:8}}>{s.name}</span>}{s.score.toLocaleString()}
              </div>
              <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#3a3a4a",marginTop:2}}>
                {THEME_ICONS[s.theme]||''} {s.theme?.toUpperCase()||'—'} · LVL {s.level} · {s.date}
              </div>
            </div>
            <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:i===0?"#ffd700":"#2a2a3a"}}>
              {i===0?"BEST ✦":""}
            </div>
          </div>
        ))}

        <div style={{display:"flex",gap:12,marginTop:20,justifyContent:"center"}}>
          <button onClick={onBack} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,letterSpacing:"0.18em",padding:"12px 28px",background:"#8844ff",color:"#fff",border:"none",borderRadius:5}}>
            ← BACK
          </button>
          {scores.length>0 && (
            <button onClick={handleClear} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,letterSpacing:"0.18em",padding:"12px 28px",background:"transparent",color:"#444",border:"1px solid #222232",borderRadius:5}}>
              CLEAR
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── NAME PROMPT ─────────────────────────────────────────────────────────────
function NamePrompt({onDone}) {
  const [val,setVal]=useState('');
  const submit = () => { const n=val.trim(); if(!n) return; savePlayerName(n); onDone(n); };
  return (
    <div style={{position:"fixed",inset:0,background:"#060609f8",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div style={{background:"#0d0d1e",border:"1px solid #2a2a4a",borderRadius:14,padding:"36px 28px",maxWidth:320,width:"100%",textAlign:"center",animation:"rise 0.4s ease"}}>
        <div style={{fontSize:36,marginBottom:16}}>✦</div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:16,color:"#fff",letterSpacing:"0.18em",marginBottom:8}}>WHO ARE YOU?</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#3a3a5a",marginBottom:24,lineHeight:1.6}}>your name goes on the scoreboard<br/>and your share card, darling</div>
        <input
          value={val}
          onChange={e=>setVal(e.target.value)}
          onKeyDown={e=>e.key==='Enter'&&submit()}
          placeholder="ENTER YOUR NAME"
          maxLength={20}
          autoFocus
          style={{
            width:"100%",padding:"13px 16px",background:"#080818",
            border:"1px solid #2a2a4a",borderRadius:6,color:"#fff",
            fontFamily:"Orbitron",fontWeight:700,fontSize:13,letterSpacing:"0.12em",
            outline:"none",marginBottom:16,textAlign:"center",textTransform:"uppercase",
          }}
        />
        <button onClick={submit} disabled={!val.trim()} style={{
          width:"100%",padding:"14px",background:val.trim()?"#8844ff":"#222",
          color:val.trim()?"#fff":"#444",border:"none",borderRadius:6,
          fontFamily:"Orbitron",fontWeight:700,fontSize:13,letterSpacing:"0.2em",
          transition:"all 0.2s",
        }}>
          LET'S GO ✦
        </button>
      </div>
    </div>
  );
}

// ─── TITLE SCREEN ─────────────────────────────────────────────────────────────
function TitleScreen({onSelectTheme, onScoreboard, bestScore}) {
  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"28px 20px",position:"relative",overflow:"hidden"}}>
      <style>{GLOBAL_CSS}</style>
      <BgGrid/>
      <div style={{position:"relative",textAlign:"center",animation:"rise 0.9s ease",maxWidth:380,width:"100%"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#2a2a4a",letterSpacing:"0.35em",marginBottom:22}}>BUILD SESSION · UCC1-308</div>
        <h1 style={{fontFamily:"Orbitron",fontWeight:900,fontSize:"clamp(42px,13vw,64px)",lineHeight:1.05,color:"#fff",letterSpacing:"0.06em",textShadow:"0 0 60px rgba(136,68,255,0.6)",animation:"flicker 12s ease-in-out infinite",marginBottom:4}}>
          FRACTAL<br/>SECONDS
        </h1>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#8844ff",letterSpacing:"0.2em",marginBottom:4}}>
          33 LEVELS · NO ONE FINISHES · WE LOVE YOU ANYWAY
        </div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#2a2a4a",marginBottom:28}}>
          SWIPE TO SWAP · TIME BANKS FORWARD ✦
        </div>
        {bestScore>0 && <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#3a3a5a",marginBottom:16}}>BEST: {bestScore.toLocaleString()}</div>}

        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#3a3a4a",marginBottom:12,letterSpacing:"0.2em"}}>CHOOSE YOUR WORLD</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:20}}>
          {Object.entries(THEMES).map(([key,t])=>(
            <button key={key} onClick={()=>onSelectTheme(key)} style={{
              background:"#0d0d1e",border:`1px solid ${t.color}55`,borderRadius:9,
              padding:"14px 10px",color:"#fff",
              display:"flex",flexDirection:"column",alignItems:"center",gap:5,
            }}>
              <span style={{fontSize:26}}>{t.icon}</span>
              <span style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,color:t.color,letterSpacing:"0.14em"}}>{t.label}</span>
              <span style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#3a3a4a"}}>{t.tagline}</span>
            </button>
          ))}
        </div>

        <button onClick={onScoreboard} style={{fontFamily:"Share Tech Mono",fontSize:10,color:"#3a3a5a",background:"transparent",border:"1px solid #1e1e2e",borderRadius:6,padding:"9px 22px",letterSpacing:"0.15em"}}>
          📊 SCOREBOARD
        </button>

        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#1a1a2a",marginTop:20,letterSpacing:"0.15em"}}>4 FRAGMENTS · 4 PLAYERS · 1 CLOCK</div>
      </div>
    </div>
  );
}

// ─── LEVEL WIN ────────────────────────────────────────────────────────────────
function LevelWinScreen({lvl, themeKey, score, lvlScore, timeLeft, swaps, bank, onNext}) {
  const levels = buildLevels(themeKey);
  const lv = levels[lvl];
  const nextLv = levels[lvl+1];
  const isLast = lvl+1 >= levels.length;
  const banked = timeLeft;
  const nextBonus = nextLv ? drawBank(bank+banked) : 0;
  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:24,textAlign:"center",position:"relative",overflow:"hidden"}}>
      <style>{GLOBAL_CSS}</style><BgGrid/>
      <div style={{position:"relative",animation:"rise 0.55s ease",maxWidth:360,width:"100%"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:lv.accent,letterSpacing:"0.35em",marginBottom:6}}>✦ FRACTAL ASSEMBLED ✦</div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:26,color:"#fff",marginBottom:3}}>{lv.name}</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#3a3a4a",letterSpacing:"0.18em",marginBottom:6}}>{lv.sub} · LEVEL {lvl+1} / 33</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:lv.accent,marginBottom:20,opacity:0.7,fontStyle:"italic"}}>"{lv.heart}"</div>

        <div style={{border:`1px solid ${lv.accent}33`,borderRadius:10,padding:"16px 20px",marginBottom:14,background:`${lv.accent}08`}}>
          <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:44,color:lv.accent,textShadow:`0 0 22px ${lv.accent}66`,lineHeight:1,marginBottom:8}}>+{lvlScore.toLocaleString()}</div>
          <div style={{display:"flex",justifyContent:"space-around"}}>
            {[["TIME LEFT",`${timeLeft}s`],["SWAPS",swaps],["SCORE",score.toLocaleString()]].map(([l,v])=>(
              <div key={l}><div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#3a3a4a",marginBottom:3}}>{l}</div><div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:13,color:"#fff"}}>{v}</div></div>
            ))}
          </div>
        </div>

        {/* Time bank display */}
        {!isLast && banked > 0 && (
          <div style={{border:"1px solid #3a3a0a",borderRadius:8,padding:"10px 14px",marginBottom:14,background:"#1a1a08",display:"flex",alignItems:"center",gap:12}}>
            <span style={{fontSize:20}}>⚡</span>
            <div style={{textAlign:"left"}}>
              <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#ffd700",letterSpacing:"0.15em"}}>TIME BANKED: +{banked}s</div>
              <div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#3a3a2a",marginTop:2}}>NEXT LEVEL BONUS: +{nextBonus}s drawn from bank</div>
            </div>
          </div>
        )}

        {!isLast && nextLv && (
          <div style={{background:"#0a0a18",border:"1px solid #1e1e30",borderRadius:8,padding:"11px 14px",marginBottom:18,display:"flex",alignItems:"center",gap:14}}>
            <Preview lvl={lvl+1} themeKey={themeKey} size={44}/>
            <div style={{textAlign:"left"}}>
              <div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#3a3a4a",marginBottom:3}}>NEXT</div>
              <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:13,color:nextLv.accent}}>{nextLv.name}</div>
              <div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#3a3a4a",marginTop:2}}>{nextLv.sub} · {nextLv.time + nextBonus}s total</div>
            </div>
          </div>
        )}

        <button onClick={onNext} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:13,letterSpacing:"0.22em",padding:"15px 48px",background:lv.accent,color:"#000",border:"none",borderRadius:6,boxShadow:`0 0 28px ${lv.accent}55`}}>
          {isLast?"CLAIM VICTORY":"NEXT FRACTAL →"}
        </button>
      </div>
    </div>
  );
}

// ─── GAME OVER ────────────────────────────────────────────────────────────────
function GameOverScreen({lvl, themeKey, score, playerName, onRetry, onMenu}) {
  const lv = buildLevels(themeKey)[lvl];
  const [sharing,setSharing]=useState(false);
  const handleShare = async () => {
    setSharing(true);
    await shareCard({playerName,score,level:lvl+1,themeKey,accent:lv.accent}).catch(()=>{});
    setSharing(false);
  };
  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:28,textAlign:"center",position:"relative",overflow:"hidden"}}>
      <style>{GLOBAL_CSS}</style><BgGrid/>
      <div style={{position:"relative",animation:"rise 0.55s ease",maxWidth:340,width:"100%"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#ff3b30",letterSpacing:"0.35em",marginBottom:16}}>TIME EXPIRED</div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:36,color:"#fff",lineHeight:1.15,marginBottom:8}}>FRACTAL<br/>INCOMPLETE</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:lv.accent,marginBottom:4,opacity:0.7}}>{lv.name} · LEVEL {lvl+1}</div>
        {playerName && <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:12,color:"#fff",marginBottom:4}}>{playerName}</div>}
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#3a3a4a",marginBottom:4,fontStyle:"italic"}}>"you are so loved regardless, darling"</div>
        <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:30,color:"#2a2a2a",marginBottom:24}}>{score.toLocaleString()}</div>
        <button onClick={handleShare} disabled={sharing} style={{width:"100%",padding:"13px",background:`${lv.accent}22`,border:`1px solid ${lv.accent}`,color:lv.accent,borderRadius:6,fontFamily:"Orbitron",fontWeight:700,fontSize:12,letterSpacing:"0.18em",marginBottom:14}}>
          {sharing?'GENERATING...':'📲 SHARE MY SCORE'}
        </button>
        <div style={{display:"flex",gap:14,justifyContent:"center"}}>
          <button onClick={onRetry} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,letterSpacing:"0.15em",padding:"13px 22px",background:"#ff3b30",color:"#fff",border:"none",borderRadius:5,boxShadow:"0 0 18px #ff3b3044"}}>RETRY ✦</button>
          <button onClick={onMenu} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,letterSpacing:"0.15em",padding:"13px 22px",background:"transparent",color:"#444",border:"1px solid #222232",borderRadius:5}}>MAIN MENU</button>
        </div>
      </div>
    </div>
  );
}

// ─── VICTORY ──────────────────────────────────────────────────────────────────
function VictoryScreen({score, playerName, onReset}) {
  const [sharing,setSharing]=useState(false);
  const handleShare = async () => {
    setSharing(true);
    await shareCard({playerName,score,level:33,themeKey:'forest',accent:'#ffd700'}).catch(()=>{});
    setSharing(false);
  };
  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:28,textAlign:"center",position:"relative",overflow:"hidden"}}>
      <style>{GLOBAL_CSS}</style><BgGrid/>
      <div style={{position:"relative",animation:"rise 0.8s ease",maxWidth:360,width:"100%"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#ffd700",letterSpacing:"0.35em",marginBottom:16}}>✦ ALL 33 FRACTALS ASSEMBLED ✦</div>
        {playerName && <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:14,color:"#fff",marginBottom:8}}>{playerName}</div>}
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:"clamp(52px,16vw,72px)",color:"#ffd700",lineHeight:1,textShadow:"0 0 60px #ffd70080",marginBottom:16,animation:"heartbeat 2s ease-in-out infinite"}}>LEGEND</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#888",marginBottom:8,fontStyle:"italic"}}>"you did what no one was meant to do — beautiful"</div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:58,color:"#ffd700",textShadow:"0 0 35px #ffd70075",lineHeight:1,marginBottom:6}}>{score.toLocaleString()}</div>
        <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#3a3a4a",letterSpacing:"0.2em",marginBottom:24}}>FINAL SCORE</div>
        <button onClick={handleShare} disabled={sharing} style={{width:"100%",padding:"14px",background:"#ffd70022",border:"1px solid #ffd700",color:"#ffd700",borderRadius:6,fontFamily:"Orbitron",fontWeight:700,fontSize:12,letterSpacing:"0.18em",marginBottom:12}}>
          {sharing?'GENERATING...':'📲 SHARE THIS MOMENT'}
        </button>
        <button onClick={onReset} style={{width:"100%",padding:"15px",background:"#ffd700",color:"#000",border:"none",borderRadius:6,fontFamily:"Orbitron",fontWeight:700,fontSize:13,letterSpacing:"0.22em",boxShadow:"0 0 42px #ffd70066"}}>PLAY AGAIN ✦</button>
      </div>
    </div>
  );
}

// ─── OVERLAYS ─────────────────────────────────────────────────────────────────
function RulesOverlay({onClose}) {
  return (
    <div style={{position:"fixed",inset:0,background:"#060609ee",zIndex:100,display:"flex",alignItems:"center",justifyContent:"center",padding:24}} onClick={onClose}>
      <div style={{background:"#0d0d1e",border:"1px solid #2a2a4a",borderRadius:12,padding:"28px 24px",maxWidth:320,width:"100%",textAlign:"center",animation:"rise 0.35s ease"}} onClick={e=>e.stopPropagation()}>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:13,color:"#fff",letterSpacing:"0.2em",marginBottom:20}}>HOW TO PLAY</div>
        {[["01","SWIPE a card in any direction"],["02","Swipe toward an adjacent card to swap"],["03","Rebuild the image before time runs out"],["04","Finish early — surplus time is banked"],["05","Bank bonus carries into next level"],["06","33 levels — time shrinks every round"]].map(([n,t])=>(
          <div key={n} style={{display:"flex",gap:14,alignItems:"flex-start",textAlign:"left",marginBottom:12}}>
            <span style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#8844ff",minWidth:18}}>{n}</span>
            <span style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#666",lineHeight:1.6}}>{t}</span>
          </div>
        ))}
        <button onClick={onClose} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,letterSpacing:"0.2em",padding:"11px 32px",background:"#8844ff",color:"#fff",border:"none",borderRadius:5,marginTop:8}}>GOT IT ✦</button>
      </div>
    </div>
  );
}

function QuitOverlay({onConfirm,onCancel}) {
  return (
    <div style={{position:"fixed",inset:0,background:"#060609f0",zIndex:100,display:"flex",alignItems:"center",justifyContent:"center",padding:24}}>
      <div style={{background:"#0d0d1e",border:"1px solid #2a2a4a",borderRadius:12,padding:"28px 24px",maxWidth:300,width:"100%",textAlign:"center",animation:"rise 0.3s ease"}}>
        <div style={{fontFamily:"Share Tech Mono",fontSize:9,color:"#888",letterSpacing:"0.2em",marginBottom:14}}>sweet soul, are you sure?</div>
        <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:16,color:"#fff",letterSpacing:"0.14em",marginBottom:22}}>ABANDON FRACTAL?</div>
        <div style={{display:"flex",gap:12,justifyContent:"center"}}>
          <button onClick={onConfirm} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:10,letterSpacing:"0.14em",padding:"11px 22px",background:"#ff3b30",color:"#fff",border:"none",borderRadius:5}}>YES, EXIT</button>
          <button onClick={onCancel} style={{fontFamily:"Orbitron",fontWeight:700,fontSize:10,letterSpacing:"0.14em",padding:"11px 22px",background:"transparent",color:"#888",border:"1px solid #2a2a3a",borderRadius:5}}>STAY ✦</button>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN GAME ────────────────────────────────────────────────────────────────
export default function FractalSeconds() {
  const [screen,    setScreen]    = useState("title");    // title|game|levelwin|gameover|allwin|scores
  const [themeKey,  setThemeKey]  = useState("forest");
  const [lvl,       setLvl]       = useState(0);
  const [slots,     setSlots]     = useState([0,1,2,3]);
  const [timeLeft,  setTimeLeft]  = useState(52);
  const [score,     setScore]     = useState(0);
  const [swaps,     setSwaps]     = useState(0);
  const [solved,    setSolved]    = useState(false);
  const [lvlScore,  setLvlScore]  = useState(0);
  const [bank,      setBank]      = useState(0);          // surplus time bank
  const [bestScore, setBestScore] = useState(0);
  const [overlay,   setOverlay]   = useState(null);
  const [playerName,setPlayerName]= useState(getPlayerName);
  const [showNamePrompt,setShowNamePrompt]=useState(()=>!getPlayerName());
  const timerRef = useRef(null);
  const levelStartTime = useRef(52); // tracks actual seconds given at level start

  const levels = buildLevels(themeKey);
  const lv = levels[lvl] || levels[0];

  function startLevel(li, keepScore=true, currentBank=bank) {
    clearInterval(timerRef.current);
    const base = levels[li]?.time ?? 5;
    const bonus = drawBank(currentBank);
    const total = base + bonus;
    setLvl(li);
    setSlots(scramble());
    setSolved(false);
    setSwaps(0);
    setLvlScore(0);
    setTimeLeft(total);
    levelStartTime.current = total;
    if(!keepScore) setScore(0);
    setOverlay(null);
    setScreen("game");
  }

  function startGame(key) {
    clearInterval(timerRef.current);
    const lvls = buildLevels(key);
    setThemeKey(key);
    setBank(0);
    setScore(0);
    setBestScore(prev => prev); // keep best
    setLvl(0);
    setSlots(scramble());
    setSolved(false);
    setSwaps(0);
    setLvlScore(0);
    setTimeLeft(lvls[0].time);
    levelStartTime.current = lvls[0].time;
    setOverlay(null);
    setScreen("game");
  }

  function goMenu() { clearInterval(timerRef.current); setBank(0); setScore(0); setOverlay(null); setScreen("title"); }

  // countdown
  useEffect(() => {
    if(screen!=="game"||solved||overlay) return;
    timerRef.current=setInterval(()=>{
      setTimeLeft(t=>{
        if(t<=1){ clearInterval(timerRef.current); setScreen("gameover"); return 0; }
        return t-1;
      });
    },1000);
    return ()=>clearInterval(timerRef.current);
  },[screen,solved,lvl,overlay]);

  // swipe handler
  const handleSwipe = useCallback((fromSlot, toSlot) => {
    if(solved||screen!=="game"||overlay||toSlot===null) return;
    const ns=[...slots];
    [ns[fromSlot],ns[toSlot]]=[ns[toSlot],ns[fromSlot]];
    setSlots(ns);
    setSwaps(s=>s+1);
    if(ns[0]===0&&ns[1]===1&&ns[2]===2&&ns[3]===3){
      clearInterval(timerRef.current);
      setSolved(true);
      const newSwaps=swaps+1;
      const gained=timeLeft*180*(lvl+1)+Math.max(0,(6-newSwaps)*200);
      const newScore=score+gained;
      setLvlScore(gained);
      setScore(newScore);
      if(newScore>bestScore){ setBestScore(newScore); }
      // bank the surplus
      const newBank=bank+timeLeft;
      setBank(newBank);
      // save to scoreboard
      const now=new Date();
      const dateStr=`${now.getMonth()+1}/${now.getDate()}`;
      pushScore({score:newScore,level:lvl+1,theme:themeKey,date:dateStr,name:playerName});
      setTimeout(()=>setScreen(lvl+1<levels.length?"levelwin":"allwin"),1400);
    }
  },[solved,screen,overlay,slots,swaps,timeLeft,lvl,score,bestScore,bank,themeKey,levels.length]);

  // ── ROUTE ──
  if(screen==="title")    return <><TitleScreen onSelectTheme={startGame} onScoreboard={()=>setScreen("scores")} bestScore={bestScore}/>{showNamePrompt&&<NamePrompt onDone={n=>{setPlayerName(n);setShowNamePrompt(false);}}/>}</>;
  if(screen==="scores")   return <Scoreboard onBack={()=>setScreen("title")}/>;
  if(screen==="gameover") return <GameOverScreen lvl={lvl} themeKey={themeKey} score={score} playerName={playerName} onRetry={()=>{setScore(0);setBank(0);startLevel(lvl,false,0);}} onMenu={goMenu}/>;
  if(screen==="levelwin") return <LevelWinScreen lvl={lvl} themeKey={themeKey} score={score} lvlScore={lvlScore} timeLeft={timeLeft} swaps={swaps} bank={bank} onNext={()=>startLevel(lvl+1,true,bank)}/>;
  if(screen==="allwin")   return <VictoryScreen score={score} playerName={playerName} onReset={goMenu}/>;

  // ── GAME ──
  const urgent = timeLeft <= Math.min(8, Math.ceil(lv.time*0.25));
  const timerPct = Math.max(0, timeLeft / levelStartTime.current);
  const bankDisplay = bank > 0;

  return (
    <div style={{minHeight:"100vh",background:"#060609",display:"flex",flexDirection:"column",alignItems:"center",padding:"12px 10px 20px",color:"#fff",position:"relative"}}>
      <style>{GLOBAL_CSS}</style>
      <BgGrid/>
      {overlay==="rules" && <RulesOverlay onClose={()=>setOverlay(null)}/>}
      {overlay==="quit"  && <QuitOverlay onConfirm={goMenu} onCancel={()=>setOverlay(null)}/>}

      {/* TOP BAR */}
      <div style={{width:"100%",maxWidth:340,display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8,position:"relative",zIndex:1}}>
        <div>
          <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#2a2a4a",letterSpacing:"0.16em"}}>
            {THEMES[themeKey]?.icon} {lv.sub} · {lvl+1}/33
          </div>
          <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:11,color:lv.accent,letterSpacing:"0.08em",marginTop:2}}>{lv.name}</div>
        </div>
        <Preview lvl={lvl} themeKey={themeKey} size={52}/>
        <div style={{textAlign:"right"}}>
          <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#2a2a4a"}}>SCORE</div>
          <div style={{fontFamily:"Orbitron",fontWeight:700,fontSize:14,color:"#fff",marginTop:2}}>{score.toLocaleString()}</div>
          {bankDisplay && (
            <div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#ffd700",marginTop:1,animation:"bankGlow 2s ease-in-out infinite"}}>⚡{bank}s bank</div>
          )}
        </div>
      </div>

      {/* TIMER BAR */}
      <div style={{width:"100%",maxWidth:340,height:3,background:"#12122a",borderRadius:2,marginBottom:5,overflow:"hidden",position:"relative",zIndex:1}}>
        <div style={{height:"100%",borderRadius:2,width:`${Math.max(0,timerPct)*100}%`,background:urgent?"#ff3b30":`linear-gradient(90deg,${lv.dim},${lv.accent})`,transition:"width 1s linear"}}/>
      </div>

      {/* TIMER */}
      <div style={{fontFamily:"Orbitron",fontWeight:900,fontSize:"clamp(68px,22vw,90px)",lineHeight:1,letterSpacing:"0.04em",color:urgent?"#ff3b30":lv.accent,textShadow:`0 0 28px ${urgent?"#ff3b3065":lv.accent+"55"}`,animation:urgent?"pulse 0.66s ease-in-out infinite":"none",marginBottom:2,position:"relative",zIndex:1}}>
        {String(timeLeft).padStart(2,"0")}
      </div>

      <div style={{fontFamily:"Share Tech Mono",fontSize:8,color:"#1e1e36",letterSpacing:"0.16em",marginBottom:12,textAlign:"center",position:"relative",zIndex:1}}>
        SWIPE TO SWAP · SWAPS: {swaps}
      </div>

      {/* PLAYER GRID */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,width:"100%",maxWidth:340,position:"relative",zIndex:1}}>
        {[0,1,2,3].map(si=>(
          <PlayerCard key={si} slotIdx={si} pieceIdx={slots[si]} lvl={lvl} accent={lv.accent} themeKey={themeKey} solved={solved} onSwipe={handleSwipe}/>
        ))}
      </div>

      {solved && (
        <div style={{marginTop:16,fontFamily:"Orbitron",fontWeight:700,fontSize:15,letterSpacing:"0.2em",color:lv.accent,textShadow:`0 0 20px ${lv.accent}`,animation:"rise 0.35s ease",position:"relative",zIndex:1}}>
          ✦ FRACTAL ASSEMBLED ✦
        </div>
      )}

      {/* CONTROLS */}
      <div style={{display:"flex",gap:12,marginTop:14,position:"relative",zIndex:1}}>
        <button onClick={()=>setOverlay("rules")} style={{fontFamily:"Share Tech Mono",fontSize:10,color:"#3a3a5a",background:"transparent",border:"1px solid #1e1e2e",borderRadius:6,padding:"8px 18px",letterSpacing:"0.12em"}}>? RULES</button>
        <button onClick={()=>setOverlay("quit")}  style={{fontFamily:"Share Tech Mono",fontSize:10,color:"#2a2a3a",background:"transparent",border:"1px solid #18181e",borderRadius:6,padding:"8px 18px",letterSpacing:"0.12em"}}>✕ QUIT</button>
      </div>

      <div style={{fontFamily:"Share Tech Mono",fontSize:7,color:"#10101c",marginTop:"auto",paddingTop:14,letterSpacing:"0.12em",textAlign:"center",position:"relative",zIndex:1}}>
        {lv.heart}
      </div>
    </div>
  );
}

// V1.65 What the world already knows about winning each game: the place where every model starts (src/core/game_model.js).
// Every number carries its kind, and the page shows it:
//   trained     learned by us from match data (tools/models/, results in research_notes/models/)
//   published   counted by somebody else, with the source
//   derived     worked out from a trained or published number, the way it was worked out is written down
//   assumption  a starting guess with a wide range; it gives way first when our own games come in
// Public facts about teams and games only: no player names, nothing about our own athletes.
// effect: [weight, how unsure] on the log-odds scale (points per match for PUBG Mobile). alone: the plain count behind it.
// champ: the level of a champion on that point. late: more a sign of being ahead than a reason to win.
// trust: with how many games an average team stands against our own count, so a handful of games does not decide what is
// practised. It follows from how little teams really differ: 0.28 on the log-odds scale for lords, turtles and turrets in
// MPL ID Season 18; 2.6 points for first kills, 2.2 and 2.0 for the rounds after them and 5.5 for the pistols among 32 CS
// teams (after taking out the luck of the draw); 0.7 points a match among the finalists of PMGC 2026. Our teams meet
// partners of every level, so they may lie 1.6 to 2.4 times as far apart. Chosen with tools/models/advice_check.mjs.
// mid: where an average team stands on a habit, when that is not half of the games (a guess, used only as a start).
const L = (en, id) => ({ en, id });

export const SOURCES = {
  esta: { name: 'ESTA dataset (Xenopoulos and Silva, 2022), CC BY-SA 4.0', url: 'https://github.com/pnxenopoulos/esta', what: L('673 maps of 11 CS:GO LAN events, July 2021 to May 2022: 18,046 rounds. Trained by us.', '673 map dari 11 turnamen LAN CS:GO, Juli 2021 sampai Mei 2022: 18.046 ronde. Kami latih sendiri.') },
  mpl18: { name: 'MPL Indonesia Season 18, official statistics', url: 'https://id-mpl.com/s18/en/statistics', what: L('Season totals of nine teams over 215 games, playoffs included.', 'Total satu musim dari sembilan tim, 215 game, termasuk playoff.') },
  m7: { name: 'Liquipedia, M7 World Championship statistics', url: 'https://liquipedia.net/mobilelegends/M7_World_Championship/Statistics', check: true, what: L('Blue side won 80 of 137 games.', 'Sisi biru menang 80 dari 137 game.') },
  mplDraft: { name: 'MLBB Hub, MPL ID drafts', url: 'https://mlbbhub.com/mpl/id/drafts', check: true, what: L('Blue side won 27 of 50 games of Season 18.', 'Sisi biru menang 27 dari 50 game Season 18.') },
  ti26: { name: 'Spectate Esports, The International 2026', url: 'https://spectateesports.live/articles/5-things-we-learned-ti-2026-group-stage-elimination-round', what: L('Group stage and elimination round: first Roshan won 82 of 105, first Tormentor 63 of 100, first blood 60 of 108.', 'Fase grup dan babak eliminasi: Roshan pertama menang 82 dari 105, Tormentor pertama 63 dari 100, first blood 60 dari 108.') },
  ti26n: { name: 'Noxville, The International 2026 by the numbers', url: 'https://noxville.substack.com/p/the-international-2026-by-the-numbers', what: L('Radiant won 78 of 148 games, the team with first pick 74 of 148.', 'Radiant menang 78 dari 148 game, tim dengan first pick 74 dari 148.') },
  lund: { name: 'Lund University, predicting Dota 2 matches', url: 'https://lucris.lub.lu.se/ws/files/5549290/8773291.pdf', what: L('More gold after five minutes: won about 70%.', 'Gold lebih banyak setelah lima menit: menang sekitar 70%.') },
  blunder: { name: 'Blunder, ranked matches', url: 'https://blunder.gg/data', what: L('Public ranked games, not professional ones: a lead of 5,000 gold at 20 minutes won 72%, one of 10,000 won 89%.', 'Game ranked publik, bukan profesional: unggul 5.000 gold di menit 20 menang 72%, unggul 10.000 menang 89%.') },
  opendota: { name: 'OpenDota, public matches of our players since patch 7.41', url: 'https://www.opendota.com', what: L('743 tournament-lobby games of five players, club matches included. Trained by us.', '743 game lobi turnamen dari lima pemain, termasuk pertandingan klub. Kami latih sendiri.') },
  pmgc26: { name: 'PMGC 2026 Grand Finals, final table', url: 'https://finalcircleesports.com/pmgc-2026-final-results/', what: L('Sixteen teams, nineteen matches, December 2026.', 'Enam belas tim, sembilan belas match, Desember 2026.') },
  cies: { name: 'CIES Football Observatory, Weekly Post 293', url: 'https://football-observatory.com/IMG/sites/b5wp/2019/wp293/en/', what: L('92 football leagues, 2015 to 2019: the team that scores first wins just under 70%.', '92 liga sepak bola, 2015 sampai 2019: tim yang mencetak gol pertama menang hampir 70%.') },
  sky26: { name: 'Sky Sports, World Cup 2026 data analysis', url: 'https://www.skysports.com/football/news/13563675/world-cup-2026-data-analysis-record-goals-bigger-fifa-ranking-gaps-older-starting-xis-travel-heat-penalties-substitutes-and-how-spain-won-it', what: L('One goal in four came from a set piece.', 'Satu dari empat gol datang dari bola mati.') },
};
export const KINDS = {
  trained: L('trained by us on match data', 'kami latih dari data pertandingan'), published: L('published by others', 'dipublikasikan pihak lain'),
  derived: L('worked out from another number', 'dihitung dari angka lain'), assumption: L('starting guess', 'tebakan awal'),
};

// A champion wins about three games in four at its event (80% of maps at seven CS events we trained on, 60% of games for
// the three best of MPL ID Season 18). If the side that gets something wins `q` of the games, a team that wins three in
// four gets it in this share of its games. Checked on CS, where the real champions are known: this gives 56% for the
// first pistol and 65% for more first kills; they had 62% and 71%.
export const CHAMPION_WINS = 0.75;
export const championRate = (q) => Math.round((CHAMPION_WINS * q + (1 - CHAMPION_WINS) * (1 - q)) * 1000) / 1000;
const HOW = L('A team that wins three games in four gets it this often.', 'Tim yang menang tiga dari empat game mendapatkannya sesering ini.');

const CS2 = {
  engine: 'rounds', name: L('Round engine', 'Mesin ronde'), unit: 'map', need: 25, together: 0.5,
  how: L('It plays a map round by round: who gets the first kill, whether the man advantage is turned into a round, and what the pistols do to the rounds after them.', 'Model ini memainkan map ronde demi ronde: siapa yang mendapat kill pertama, apakah unggul satu pemain menjadi ronde, dan apa akibat pistol round untuk ronde berikutnya.'),
  games: 673, learned: L('18,046 rounds on 673 LAN maps', '18.046 ronde dari 673 map LAN'), src: ['esta'],
  exam: { right: 0.78, of: 673, simple: 0.614, simpleName: L('the first pistol alone', 'hanya melihat pistol round pertama'), calibration: [[0.08, 0.10, 182], [0.29, 0.31, 100], [0.50, 0.51, 109], [0.69, 0.66, 122], [0.92, 0.93, 160]] },
  factors: [
    { k: 'fk', type: 'share', trust: 200, avg: 0.5, champ: { v: 0.546, kind: 'trained', src: ['esta'], of: 95 }, kind: 'trained', src: ['esta'], alone: { won: 488, of: 610 }, reader: [1.716, 0.14],
      name: L('First kill of the round', 'Kill pertama di ronde'), aloneText: L('The team with more first kills won 488 of 610 maps.', 'Tim dengan kill pertama lebih banyak menang 488 dari 610 map.'),
      why: L('The side that kills first wins three rounds in four.', 'Tim yang membunuh lebih dulu memenangkan tiga dari empat ronde.') },
    { k: 'conv', type: 'share', trust: 200, avg: 0.75, champ: { v: 0.801, kind: 'trained', src: ['esta'], of: 95 }, kind: 'trained', src: ['esta'],
      name: L('Rounds won with five against four', 'Ronde menang saat lima lawan empat'),
      why: L('An average team throws away one round in four after the first kill, a champion one in five.', 'Tim rata-rata membuang satu dari empat ronde setelah kill pertama, tim juara satu dari lima.') },
    { k: 'sal', type: 'share', trust: 250, avg: 0.25, champ: { v: 0.312, kind: 'trained', src: ['esta'], of: 95 }, kind: 'trained', src: ['esta'],
      name: L('Rounds saved with four against five', 'Ronde diselamatkan saat empat lawan lima'),
      why: L('Trading the first death within five seconds doubles the chance of the round: 38% instead of 19%.', 'Membalas kematian pertama dalam lima detik menggandakan peluang ronde itu: 38%, bukan 19%.') },
    { k: 't', type: 'share', trust: 130, avg: 0.443, champ: { v: 0.541, kind: 'trained', src: ['esta'], of: 95 }, kind: 'trained', src: ['esta'],
      name: L('Rounds won on the T side', 'Ronde menang di sisi T'),
      why: L('This is where champions differ most from the rest: 54% against 44%.', 'Di sinilah juara paling berbeda dari tim lain: 54% dibanding 44%.') },
    { k: 'ct', type: 'share', trust: 130, avg: 0.557, champ: { v: 0.617, kind: 'trained', src: ['esta'], of: 95 }, kind: 'trained', src: ['esta'],
      name: L('Rounds won on the CT side', 'Ronde menang di sisi CT'),
      why: L('The CT side wins 56% of rounds on average; champions win 62%.', 'Sisi CT rata-rata memenangkan 56% ronde; tim juara 62%.') },
    { k: 'p1', type: 'moment', trust: 36, at: 1, champ: { v: 0.621, kind: 'trained', src: ['esta'], of: 95 }, effect: [0.463, 0.079], reader: [0.386, 0.102], kind: 'trained', src: ['esta'], alone: { won: 413, of: 673 },
      name: L('First pistol round', 'Pistol round pertama'), why: L('Its winner also takes the next round four times in five.', 'Pemenangnya juga mengambil ronde berikutnya empat dari lima kali.') },
    { k: 'p2', type: 'moment', trust: 36, at: 13, champ: { v: 0.537, kind: 'trained', src: ['esta'], of: 95 }, effect: [0.273, 0.08], reader: [0.151, 0.102], kind: 'trained', src: ['esta'], alone: { won: 377, of: 673 },
      name: L('Second pistol round', 'Pistol round kedua'), why: L('It counts less than the first one, and both together win 68% of maps.', 'Pengaruhnya lebih kecil dari yang pertama; keduanya sekaligus memenangkan 68% map.') },
  ],
  lessons: [
    { kind: 'trained', src: ['esta'], t: L('Champions separate themselves on the T side: 54% of T rounds won, against 44% for everybody.', 'Juara membedakan diri di sisi T: 54% ronde T dimenangkan, dibanding 44% rata-rata semua tim.') },
    { kind: 'trained', src: ['esta'], t: L('They do not trade more than others. They lose fewer first duels and waste fewer rounds after winning one.', 'Mereka tidak lebih sering trade dari tim lain. Mereka lebih jarang kalah duel pertama dan lebih jarang membuang ronde setelah menang duel itu.') },
    { kind: 'trained', src: ['esta'], t: L('One round ahead at the half is almost nothing (54% of maps won, in halves of 15 rounds). Five rounds ahead wins five maps in six.', 'Unggul satu ronde di paruh pertama hampir tidak berarti (54% map dimenangkan, dengan paruh 15 ronde). Unggul lima ronde memenangkan lima dari enam map.') },
  ],
};
const MLBB = {
  engine: 'chain', name: L('Objective chain', 'Rantai objektif'), unit: 'game', need: 25,
  how: L('It follows a game from turtle to turret to gold to lord, and learns how much each link is worth after the ones before it.', 'Model ini mengikuti game dari turtle, turret, gold, sampai lord, dan belajar berapa nilai tiap mata rantai setelah mata rantai sebelumnya.'),
  games: 215, learned: L('215 games of MPL ID Season 18', '215 game MPL ID Season 18'), src: ['mpl18', 'm7', 'mplDraft'], exam: null,
  side: { good: 'FP', effect: [0.29, 0.15], won: 107, of: 187, kind: 'published', src: ['m7', 'mplDraft'], name: L('Blue side (first pick)', 'Sisi biru (first pick)'), us: L('blue side', 'sisi biru'), them: L('red side', 'sisi merah') },
  factors: [
    { k: 'lord1', type: 'moment', trust: 12, at: 9, champ: { v: 0.564, kind: 'trained', src: ['mpl18'], of: 173, note: L('The share of lords taken by the three best finishers of MPL ID Season 18; the two best teams of the regular season took 61%.', 'Porsi lord yang diambil tiga tim terbaik MPL ID Season 18; dua tim terbaik di fase reguler mengambil 61%.') }, effect: [0.9, 0.45], kind: 'assumption', src: [],
      name: L('First lord', 'Lord pertama'), why: L('Over a season, the share of lords goes with winning more closely than turtles or kills do.', 'Sepanjang satu musim, porsi lord lebih erat kaitannya dengan kemenangan daripada turtle atau kill.') },
    { k: 'gold8', type: 'moment', trust: 12, at: 8, champ: { v: championRate(0.71), kind: 'derived', src: [], note: HOW }, effect: [0.9, 0.4], kind: 'assumption', src: [],
      name: L('Gold lead at 8:00', 'Unggul gold di menit 8'), why: L('The lane phase ends here: a lead buys the first lord fight.', 'Fase lane berakhir di sini: keunggulan gold menentukan perebutan lord pertama.') },
    { k: 'tower1', type: 'moment', trust: 12, at: 4, champ: { v: 0.565, kind: 'trained', src: ['mpl18'], of: 173, note: L('The share of turrets taken by the three best finishers of MPL ID Season 18.', 'Porsi turret yang diambil tiga tim terbaik MPL ID Season 18.') }, effect: [0.55, 0.4], kind: 'assumption', src: [],
      name: L('First turret', 'Turret pertama'), why: L('It opens the map for the jungler and the roamer.', 'Membuka map untuk jungler dan roamer.') },
    { k: 'turtle1', type: 'moment', trust: 12, at: 2, champ: { v: 0.549, kind: 'trained', src: ['mpl18'], of: 173, note: L('The share of turtles taken by the three best finishers of MPL ID Season 18. The champion itself took only 45%.', 'Porsi turtle yang diambil tiga tim terbaik MPL ID Season 18. Juaranya sendiri hanya mengambil 45%.') }, effect: [0.35, 0.35], kind: 'assumption', src: [],
      name: L('First turtle', 'Turtle pertama'), why: L('A help, not a must: the MPL ID champion took fewer turtles than its opponents.', 'Membantu, tapi tidak wajib: juara MPL ID mengambil turtle lebih sedikit dari lawan-lawannya.') },
    { k: 'deaths', type: 'avg', trust: 4, better: 'down', avg: 11.3, spread: 4, champ: { v: 9.8, kind: 'trained', src: ['mpl18'], of: 173, note: L('The three best finishers of MPL ID Season 18; the three worst died 13.4 times a game.', 'Tiga tim terbaik MPL ID Season 18; tiga tim terbawah mati 13,4 kali per game.') }, late: true, kind: 'trained', src: ['mpl18'],
      name: L('Our deaths per game', 'Kematian tim per game'), why: L('Kills alone say little; staying alive goes with winning.', 'Kill saja tidak banyak berarti; tidak mati sejalan dengan kemenangan.') },
  ],
  lessons: [
    { kind: 'trained', src: ['mpl18'], t: L('Lords and staying alive separate the best from the rest: the top three took 56% of lords and died 9.8 times a game, the bottom three 39% and 13.4.', 'Lord dan tidak mati membedakan tim terbaik dari yang lain: tiga teratas mengambil 56% lord dan mati 9,8 kali per game, tiga terbawah 39% dan 13,4.') },
    { kind: 'trained', src: ['mpl18'], t: L('Turtles count less than their reputation: the champion took 45% of them.', 'Turtle tidak sepenting reputasinya: juaranya hanya mengambil 45%.') },
    { kind: 'published', src: ['m7', 'mplDraft'], t: L('Blue side won 57 of 100 games at M7 and in MPL ID. Practise drafts for red on purpose.', 'Sisi biru menang 57 dari 100 game di M7 dan MPL ID. Latih draft sisi merah dengan sengaja.') },
  ],
};
const DOTA = {
  engine: 'chain', name: L('Timeline', 'Linimasa'), unit: 'game', need: 25,
  how: L('It follows a game along the clock: lanes, first tower, gold at 20:00, Tormentor and Roshan, each judged after what came before it.', 'Model ini mengikuti game menurut waktu: lane, tower pertama, gold di menit 20, Tormentor dan Roshan, masing-masing dinilai setelah yang terjadi sebelumnya.'),
  games: 743, learned: L('The International 2026 and 743 public games of our players', 'The International 2026 dan 743 game publik pemain kita'), src: ['ti26', 'ti26n', 'opendota'], exam: null,
  side: { good: 'radiant', effect: [0.108, 0.15], won: 78, of: 148, kind: 'published', src: ['ti26n'], name: L('Radiant side', 'Sisi Radiant'), us: L('Radiant', 'Radiant'), them: L('Dire', 'Dire') },
  factors: [
    { k: 'rosh1', type: 'moment', trust: 12, at: 23, champ: { v: championRate(0.781), kind: 'derived', src: ['ti26'], note: HOW }, effect: [0.85, 0.35], kind: 'published', src: ['ti26'], alone: { won: 82, of: 105 },
      name: L('First Roshan', 'Roshan pertama'), why: L('At The International 2026 it went with winning more than any other single moment. Part of that is already being ahead.', 'Di The International 2026 kaitannya dengan kemenangan paling kuat dibanding momen lain. Sebagian karena tim itu memang sudah unggul.') },
    { k: 'nw20', type: 'moment', trust: 12, at: 20, champ: { v: championRate(0.75), kind: 'derived', src: ['blunder'], note: HOW }, effect: [1.0, 0.4], kind: 'published', src: ['blunder'],
      name: L('Gold lead at 20:00', 'Unggul gold di menit 20'), why: L('It decides who may fight for Tormentor and Roshan.', 'Menentukan siapa yang berani merebut Tormentor dan Roshan.') },
    { k: 'lanes10', type: 'moment', trust: 12, at: 10, champ: { v: championRate(0.69), kind: 'derived', src: ['lund'], note: HOW }, effect: [0.8, 0.35], kind: 'published', src: ['lund'],
      name: L('Gold lead at 10:00', 'Unggul gold di menit 10'), why: L('The lanes give the first real lead of the game.', 'Lane memberi keunggulan nyata pertama di game.') },
    { k: 'tower1', type: 'moment', trust: 12, at: 12, champ: { v: championRate(0.61), kind: 'derived', src: [], note: HOW }, effect: [0.45, 0.4], kind: 'assumption', src: [],
      name: L('First tower', 'Tower pertama'), why: L('It frees a lane and gives the first choice of fight.', 'Membebaskan satu lane dan memberi pilihan fight pertama.') },
    { k: 'torm1', type: 'moment', trust: 12, at: 21, champ: { v: championRate(0.63), kind: 'derived', src: ['ti26'], note: HOW }, effect: [0.35, 0.3], kind: 'published', src: ['ti26'], alone: { won: 63, of: 100 },
      name: L('First Tormentor', 'Tormentor pertama'), why: L('A shard for free, and proof that the team holds that half of the map.', 'Satu shard gratis, dan bukti tim menguasai separuh map itu.') },
    { k: 'deaths', type: 'avg', trust: 4, better: 'down', avg: 5.3, spread: 2.2, per: 'player', champ: { v: 3.8, kind: 'trained', src: ['opendota'], of: 402, note: L('What our five players average in games they win; in games they lose it is 7.1.', 'Rata-rata lima pemain kita saat menang; saat kalah 7,1.') }, late: true, kind: 'trained', src: ['opendota'],
      name: L('Deaths per player', 'Kematian per pemain'), why: L('With two deaths or fewer our players won 91% of their games, with nine or more 19%.', 'Dengan dua kematian atau kurang, pemain kita menang 91%; dengan sembilan atau lebih 19%.') },
  ],
  lessons: [
    { kind: 'published', src: ['ti26'], t: L('First Roshan goes with winning in 78 of 100 games. First blood is close to a coin: 56.', 'Roshan pertama sejalan dengan kemenangan di 78 dari 100 game. First blood hampir seperti lempar koin: 56.') },
    { kind: 'trained', src: ['opendota'], t: L('Our own players: two deaths or fewer in a game, 91% won. Nine or more, 19%.', 'Pemain kita sendiri: dua kematian atau kurang per game, menang 91%. Sembilan atau lebih, 19%.') },
    { kind: 'published', src: ['ti26n'], t: L('First pick won exactly half of the games at The International 2026. The order of the draft decides nothing by itself.', 'First pick memenangkan tepat separuh game di The International 2026. Urutan draft tidak menentukan apa pun dengan sendirinya.') },
  ],
};
const PUBGM = {
  engine: 'points', name: L('Points engine', 'Mesin poin'), unit: 'match', need: 40, recent: 60,
  how: L('It takes the points of a match apart into placement and eliminations, and learns what each habit adds or costs per match.', 'Model ini memecah poin satu match menjadi placement dan eliminasi, lalu belajar berapa poin yang ditambah atau hilang dari tiap kebiasaan.'),
  games: 19, learned: L('the final table of PMGC 2026: 16 teams, 19 matches', 'klasemen akhir PMGC 2026: 16 tim, 19 match'), src: ['pmgc26'], exam: null,
  points: { champ: 9.05, avg: 6.1, noise: 6.3 },
  factors: [
    { k: 'place', type: 'avg', trust: 40, better: 'up', worth: 1, avg: 2.0, spread: 3, champ: { v: 3.7, kind: 'published', src: ['pmgc26'], of: 19 }, kind: 'published', src: ['pmgc26'],
      name: L('Placement points per match', 'Poin placement per match'), why: L('The champion took nearly twice the placement points of an average finalist.', 'Juara mengambil hampir dua kali poin placement finalis rata-rata.') },
    { k: 'kills', type: 'avg', trust: 40, better: 'up', worth: 1, avg: 4.1, spread: 3.5, champ: { v: 5.4, kind: 'published', src: ['pmgc26'], of: 19 }, kind: 'published', src: ['pmgc26'],
      name: L('Eliminations per match', 'Eliminasi per match'), why: L('Every finalist can shoot: 5.4 for the champion, 4.1 on average.', 'Semua finalis bisa menembak: 5,4 untuk juara, 4,1 rata-rata.') },
    { k: 'four', type: 'moment', trust: 8, mid: 0.6, at: 15, champ: { v: 0.65, kind: 'assumption', src: [] }, effect: [3, 1.8], kind: 'assumption', src: [],
      name: L('All four alive at zone 4', 'Berempat masih hidup di zona 4'), why: L('Four players hold ground and trade; two only hide.', 'Empat pemain bisa menahan posisi dan trade; dua pemain hanya bersembunyi.') },
    { k: 'zone', type: 'moment', trust: 8, mid: 0.6, at: 10, champ: { v: 0.7, kind: 'assumption', src: [] }, effect: [1.5, 1.5], kind: 'assumption', src: [],
      name: L('Early into the zone', 'Masuk zona lebih cepat'), why: L('Who comes late crosses open ground that others hold.', 'Yang terlambat harus melewati area terbuka yang sudah dijaga tim lain.') },
    { k: 'drop', type: 'moment', trust: 8, mid: 0.6, at: 1, champ: { v: 0.8, kind: 'assumption', src: [] }, effect: [1.5, 1.5], kind: 'assumption', src: [],
      name: L('A landing without a fight', 'Turun tanpa rebutan'), why: L('A contested landing can end the match in the first two minutes.', 'Drop yang diperebutkan bisa mengakhiri match di dua menit pertama.') },
    { k: 'third', type: 'moment', trust: 8, mid: 0.6, at: 16, champ: { v: 0.7, kind: 'assumption', src: [] }, effect: [1.5, 1.5], kind: 'assumption', src: [],
      name: L('Not hit by a third team', 'Tidak diserang tim ketiga'), why: L('Long fights in the open call the next team.', 'Fight panjang di area terbuka mengundang tim berikutnya.') },
    { k: 'car', type: 'moment', trust: 8, mid: 0.6, at: 3, champ: { v: 0.9, kind: 'assumption', src: [] }, effect: [0.8, 1.2], kind: 'assumption', src: [],
      name: L('Vehicle by 3:00', 'Kendaraan sebelum 3:00'), why: L('Without one, the first rotation depends on luck.', 'Tanpa kendaraan, rotasi pertama bergantung pada keberuntungan.') },
  ],
  lessons: [
    { kind: 'published', src: ['pmgc26'], t: L('Placement made the champion: 3.7 placement points a match against 2.0 for an average finalist. Eliminations differ less: 5.4 against 4.1.', 'Placement yang membuat juara: 3,7 poin placement per match dibanding 2,0 untuk finalis rata-rata. Eliminasi lebih kecil bedanya: 5,4 dibanding 4,1.') },
    { kind: 'published', src: ['pmgc26'], t: L('Of the 50 points between first and eighth place, 32 were placement points.', 'Dari 50 poin selisih antara peringkat satu dan delapan, 32 adalah poin placement.') },
    { kind: 'published', src: ['pmgc26'], t: L('The champion reached ten points or more in 8 of 19 matches, and scored nothing in two. One bad match is allowed; a series of small ones is not.', 'Juara mencapai sepuluh poin atau lebih di 8 dari 19 match, dan nol poin di dua match. Satu match buruk masih boleh; deretan match kecil tidak.') },
  ],
};
const FOOT = {
  engine: 'goals', name: L('Goal engine', 'Mesin gol'), unit: 'match', need: 20,
  how: L('It turns goals scored and conceded into the chance to win, and learns what the first goal, half-time and the last fifteen minutes are worth.', 'Model ini mengubah gol masuk dan kemasukan menjadi peluang menang, dan belajar berapa nilai gol pertama, turun minum, dan lima belas menit terakhir.'),
  games: 0, learned: L('football statistics, borrowed: no public eFootball match data exists', 'statistik sepak bola, dipinjam: belum ada data pertandingan eFootball yang publik'), src: ['cies', 'sky26'], exam: null,
  factors: [
    { k: 'ga', type: 'avg', trust: 10, better: 'down', avg: 1.4, spread: 1.2, champ: { v: 0.7, kind: 'derived', src: [], note: L('Scoring 2.4 and conceding 0.7 a match wins three matches in four.', 'Mencetak 2,4 dan kemasukan 0,7 gol per match memenangkan tiga dari empat match.') }, kind: 'derived', src: [],
      name: L('Goals conceded per match', 'Kemasukan gol per match'), why: L('A goal not conceded turns a loss into a draw or a draw into a win, as surely as a goal scored.', 'Satu gol yang dicegah mengubah kalah menjadi seri atau seri menjadi menang, sama pastinya dengan satu gol yang dicetak.') },
    { k: 'gf', type: 'avg', trust: 10, better: 'up', avg: 1.4, spread: 1.3, champ: { v: 2.4, kind: 'derived', src: [], note: L('Scoring 2.4 and conceding 0.7 a match wins three matches in four.', 'Mencetak 2,4 dan kemasukan 0,7 gol per match memenangkan tiga dari empat match.') }, kind: 'derived', src: [],
      name: L('Goals scored per match', 'Gol dicetak per match'), why: L('Chances from the same two or three patterns, practised until they are automatic.', 'Peluang dari dua atau tiga pola yang sama, dilatih sampai otomatis.') },
    { k: 'g1', type: 'moment', trust: 16, at: 1, champ: { v: championRate(0.7), kind: 'derived', src: ['cies'], note: HOW }, effect: [0.85, 0.3], kind: 'published', src: ['cies'],
      name: L('First goal', 'Gol pertama'), why: L('In real football the side that scores first wins almost seven matches in ten.', 'Di sepak bola nyata, tim yang mencetak gol pertama menang hampir tujuh dari sepuluh pertandingan.') },
    { k: 'ht', type: 'moment', trust: 16, at: 45, champ: { v: championRate(0.75), kind: 'derived', src: [], note: HOW }, effect: [0.8, 0.45], kind: 'assumption', src: [],
      name: L('Ahead at half-time', 'Unggul saat turun minum'), why: L('It forces the opponent to open up in the second half.', 'Memaksa lawan membuka permainan di babak kedua.') },
    { k: 'late', type: 'moment', trust: 16, at: 75, champ: { v: championRate(0.7), kind: 'derived', src: [], note: HOW }, effect: [0.9, 0.5], kind: 'assumption', src: [],
      name: L('The last fifteen minutes', 'Lima belas menit terakhir'), why: L('Stamina is low, and one switch-off decides the tie.', 'Stamina menurun, dan satu kelengahan menentukan hasil.') },
    { k: 'set', type: 'moment', trust: 16, at: 90, champ: { v: championRate(0.62), kind: 'derived', src: [], note: HOW }, effect: [0.5, 0.4], kind: 'assumption', src: ['sky26'],
      name: L('Set pieces', 'Bola mati'), why: L('One goal in four at the World Cup 2026 came from a set piece.', 'Satu dari empat gol di Piala Dunia 2026 datang dari bola mati.') },
  ],
  lessons: [
    { kind: 'published', src: ['cies'], t: L('The side that scores first wins almost seven real football matches in ten. Whether that holds for eFootball, your own matches will show.', 'Tim yang mencetak gol pertama menang hampir tujuh dari sepuluh pertandingan sepak bola nyata. Apakah itu berlaku di eFootball, pertandingan kita sendiri yang akan menunjukkan.') },
    { kind: 'derived', src: [], t: L('To win three matches in four you need about 2.4 goals scored and 0.7 conceded a match.', 'Untuk menang tiga dari empat match dibutuhkan sekitar 2,4 gol dicetak dan 0,7 kemasukan per match.') },
    { kind: 'published', src: ['sky26'], t: L('One goal in four comes from a set piece in real football, and set pieces can be practised alone.', 'Satu dari empat gol di sepak bola nyata datang dari bola mati, dan bola mati bisa dilatih sendiri.') },
  ],
};
// The women's teams start from the men's numbers of the same game and trust them less, so their own games take over sooner.
const borrow = (w, of) => ({ ...w, borrowed: of, need: Math.round(w.need * 0.8), factors: w.factors.map((f) => ({ ...f, trust: Math.round(f.trust * 0.75), ...(f.effect ? { effect: [f.effect[0] * 0.9, f.effect[1] * 1.4] } : {}) })) });
// Is the first advice right? tools/models/advice_check.mjs made up 2,000 teams per game whose real weakness is known. In how
// many of 100 was the first advice after 30 games one of the two best, against drawing a point at random and against
// taking the widest gap by eye, and against telling every team the same (what helps an average team most).
export const ADVICE = { teams: 2000, games: 30, by: { 'Dota 2': [81, 40, 71, 65], MLBB: [83, 50, 72, 73], 'MLBB Women': [82, 50, 70, 69], 'PUBG Mobile': [98, 29, 74, 100], eFootball: [99, 33, 99, 89], CS2: [98, 29, 29, 98], 'CS2 Women': [97, 29, 29, 98] } };
export const WORLD = { CS2, 'CS2 Women': borrow(CS2, 'CS2'), MLBB, 'MLBB Women': borrow(MLBB, 'MLBB'), 'Dota 2': DOTA, 'PUBG Mobile': PUBGM, eFootball: FOOT };
export const MODEL_TITLES = ['Dota 2', 'MLBB', 'MLBB Women', 'PUBG Mobile', 'eFootball', 'CS2', 'CS2 Women'];
export const hasModel = (title) => !!WORLD[title];
export const factorBy = (title, k) => WORLD[title]?.factors.find((f) => f.k === k) || null;

// Every template on the home screen: its group, its layout, the form fields it shows, and what it opens with.
const F = { l1: ['Headline', 1], l2: ['Second line', 1], date: ['Date and time'], label: ['Label'], us: ['Grant score', 1, 2], them: ['Their score', 1, 2], pre: ['Tag'], sub: ['Details'], sub2: ['More details'], name: ['Name'], num: ['Big number', 0, 6], quote: ['Quote', 0, 0, 5], rows: ['Rows', 0, 0, 9], n1: ['Stat 1 name', 1], v1: ['Stat 1', 1], n2: ['Stat 2 name', 1], v2: ['Stat 2', 1], n3: ['Stat 3 name', 1], v3: ['Stat 3', 1], nm1: ['Name 1', 1], ns1: ['Details 1', 1], nm2: ['Name 2', 1], ns2: ['Details 2', 1], nm3: ['Name 3', 1], ns3: ['Details 3', 1] };
const KIND = {
  gd: { f: 'l1 l2 date', opp: 1, site: 1, main: 1 }, fs: { f: 'us them label', opp: 1, main: 1 }, stat: { f: 'l1 l2 name sub n1 v1 n2 v2 n3 v3', opp: 2, main: 1 }, head: { f: 'pre l1 l2 sub sub2', al: 1, main: 1 }, card: { f: 'pre l1 l2 sub sub2', main: 1 },
  list: { f: 'l1 l2 sub rows', main: 1 }, multi: { f: 'l1 l2 sub nm1 ns1 nm2 ns2 nm3 ns3', main: 3 }, quote: { f: 'quote name sub', main: 1 }, num: { f: 'pre num l1 l2 sub', main: 1 }, match: { f: 'l1 l2 date sub', opp: 1 }, logo: { f: 'l1 l2 sub sub2', big: 1 }
};
const CATS = ['Game day', 'Scores', 'Players', 'Announcements', 'Team'];
const PB = { h: '#fbf7ef', o: '#1558a2', b: '#1558a2', a: '#38bdf0' }, FX = { f: 'Futura', st: 'Condensed Extra Bold', i: false, c: false }, VR = { f: 'Venus Rising', st: 'Bold', i: false, c: false }, CB = { f: 'College Block', st: 'Extra Bold', i: false, c: false }, BL = { f: 'Blockletter', st: 'Extra Bold', i: false, c: false }, CN = { f: 'Code Next', st: 'Extra Bold', i: false, c: false }, AV = { f: 'Avenir Next Condensed', st: 'Extra Bold', i: false, c: false }, SC = { f: 'Gloss and Bloom', st: 'Bold', i: false, c: false }, IT = f => ({ ...f, i: true });
const T = (n, cat, kind, d = {}) => ({ n, cat, kind, d }), BLUE = { bg: 'blue', col: PB };
const TPL = {
  gd: T('Game Day', 0, 'gd', { photo: 'p17', hl: VR }),
  gdblue: T('Game Day, road blue', 0, 'gd', { ...BLUE, site: 'Away', photo: 'run', hl: FX, opp: 'barlow' }),
  gdphoto: T('Game Day over photo', 0, 'gd', { ...BLUE, photo: 'bat8', back: 'ph_Layer17', bgbw: true, hl: CB, opp: 'westview' }),
  match: T('Logo matchup', 0, 'match', { ...BLUE, l1: 'Matchup', l2: '', date: 'Fri, March 19 / 4:30', sub: 'At Grant', hl: BL }),
  playoff: T('Playoff game', 0, 'match', { col: PB, back: 'ph_1462', l1: 'State', l2: 'Playoffs', date: 'Round 1 / Win or go home', sub: 'We are hosting', hl: FX, opp: 'barlow' }),
  senior: T('Senior Day', 0, 'gd', { l1: 'Senior', l2: 'Day', photo: 'yell1', hl: CB, opp: 'westview' }),
  mound: T('On the mound', 0, 'stat', { ...BLUE, l1: 'On the', l2: 'Mound', photo: 'p11', name: 'Player Name', sub: 'Starting pitcher / RHP / Senior', n1: 'ERA', v1: '0.00', n2: 'Innings', v2: '0.0', n3: 'Strikeouts', v3: '0', hl: AV }),
  days: T('Countdown', 0, 'num', { ...BLUE, pre: 'Opening Day', num: '10', l1: 'Days to go', l2: '', sub: 'First pitch Mon, March 15', photo: '', hl: VR }),
  ppd: T('Postponed', 0, 'head', { back: 'ph_1462', bgbw: true, col: PB, bg: 'blue', pre: 'Schedule change', l1: 'Game', l2: 'Postponed', sub: 'New date coming soon', photo: '', hl: FX }),
  fs: T('Final Score', 1, 'fs', { photo: 'ph_9796', hl: VR }),
  fswin: T('Final, player up front', 1, 'fs', { photo: 'yell2', back: 'team', bgbw: true, label: 'Generals win', us: '8', them: '2', hl: CB, opp: 'westview' }),
  upd: T('Score update', 1, 'fs', { photo: 'ph_9802', label: 'End of 5', us: '4', them: '2', hl: FX, opp: 'barlow' }),
  win: T('Generals win', 1, 'head', { ...BLUE, photo: 'ph_Layer17', pre: 'Final / 7-3', l1: 'Generals', l2: 'Win', sub: 'Big one at home. On to the next.', hl: IT(FX) }),
  results: T('Results of the week', 1, 'list', { ...BLUE, l1: 'Results', l2: '', sub: 'Week of March 15', rows: 'Mon | vs Barlow | W 7-3\nWed | at Westview | W 4-1\nFri | vs Beaverton | L 2-3', hl: VR }),
  potg: T('Player of the game', 2, 'stat', { l1: 'Player of', l2: 'the Game', photo: 'swing21', name: 'Player Name', sub: 'Outfield / Junior', n1: 'Hits', v1: '3-4', n2: 'Doubles', v2: '2', n3: 'RBI', v3: '4', opp: 'beaverton', hl: FX }),
  potw: T('Player of the week', 2, 'stat', { ...BLUE, l1: 'Player of', l2: 'the Week', photo: 'yell1', name: 'Player Name', sub: 'Infield / Senior', n1: 'AVG', v1: '.500', n2: 'XBH', v2: '3', n3: 'Runs', v3: '6', opp: '', hl: VR }),
  pitcher: T('Pitching line', 2, 'stat', { col: PB, bg: 'blue', photo: 'ph_vb5_19_2530', l1: 'Dealing', l2: '', name: 'Player Name', sub: 'Complete game / Win', n1: 'Innings', v1: '7', n2: 'Hits', v2: '2', n3: 'Strikeouts', v3: '11', hl: BL }),
  nohit: T('No-hitter', 2, 'head', { ...BLUE, photo: 'ph_Layer18', pre: 'Player Name', l1: 'No', l2: 'Hitter', sub: '7 innings / 0 hits / 11 strikeouts', al: 'Center', hl: CB }),
  mile: T('Milestone', 2, 'num', { bg: 'paper', pre: 'Career milestone', num: '100', l1: 'Strikeouts', l2: '', sub: 'Player Name / Class of 2027', photo: 'pMound', hl: FX }),
  quote: T('Quote', 2, 'quote', { ...BLUE, photo: 'bat8', quote: 'Put the quote here. Two or three sentences fit, and the type sizes itself.', name: 'Player Name', sub: 'Senior / Infield', dt: FX }),
  allp: T('All-league', 2, 'multi', { ...BLUE, l1: 'All-League', l2: '', sub: 'First team', photo: 'run', p2: 'yell1', p3: 'p17', nm1: 'Player One', ns1: 'Outfield', nm2: 'Player Two', ns2: 'Infield', nm3: 'Player Three', ns3: 'Pitcher', hl: CB }),
  signing: T('Signing Day', 3, 'card', { photo: 'ph_9802', pre: 'Next level General', l1: 'Signing', l2: 'Day', sub: 'Player Name', sub2: 'College name / Class of 2027', hl: SC }),
  commit: T('Committed', 3, 'head', { ...BLUE, photo: 'run', pre: 'Class of 2027', l1: 'Committed', l2: '', sub: 'Player Name', sub2: 'College name', al: 'Center', hl: AV }),
  champs: T('Champions', 3, 'head', { ...BLUE, photo: 'team', pre: 'PIL', l1: 'League', l2: 'Champs', sub: '2027 season', al: 'Center', hl: CB }),
  rank: T('State ranking', 3, 'num', { ...BLUE, back: 'ph_Layer17', pre: 'OSAA ranking', num: '#6', l1: 'In the state', l2: '', sub: 'Highest since 2017', photo: '', hl: CB }),
  host: T('We are hosting', 3, 'match', { ...BLUE, l1: 'We are', l2: 'Hosting', date: 'Sat, May 22 / 1:00', sub: 'Bring everyone', hl: CN }),
  tryout: T('Tryouts', 3, 'card', { photo: 'slide', ...BLUE, pre: '2027 season', l1: 'Tryouts', l2: '', sub: 'Mon, March 1 / 3:45', sub2: 'Bring cleats, glove and water', hl: VR }),
  camp: T('Camp or clinic', 3, 'card', { photo: 'ph_1462', pre: 'Sign up now', l1: 'Youth', l2: 'Camp', sub: 'Dates and times go here', sub2: 'Grades 3 to 8', hl: BL }),
  news: T('Headline', 3, 'head', { ...BLUE, photo: 'ph_9796', pre: 'Generals news', l1: 'Headline', l2: 'Goes here', sub: 'One line of details', hl: FX }),
  thanks: T('Sponsor thank you', 3, 'logo', { ...BLUE, l1: 'Thank you', l2: '', big: 'mnike', sub: 'For backing the Generals', logos: 1, hl: SC }),
  lineup: T('Starting lineup', 4, 'list', { l1: 'Starting', l2: 'Lineup', sub: 'Fri, March 19', rows: '1 | Player Name | CF\n2 | Player Name | SS\n3 | Player Name | 1B\n4 | Player Name | C\n5 | Player Name | 3B\n6 | Player Name | RF\n7 | Player Name | DH\n8 | Player Name | LF\n9 | Player Name | 2B\nP | Player Name | RHP', photo: '', hl: VR }),
  week: T('Week ahead', 4, 'list', { ...BLUE, back: 'ph_Layer18', l1: 'This week', l2: '', sub: 'March 15 to 20', rows: 'Mon | vs Barlow | 4:30\nWed | at Westview | 5:00\nFri | vs Beaverton | 4:30\nSat | Practice | 10:00', hl: FX }),
  sched: T('Season schedule', 4, 'list', { l1: '2027', l2: 'Schedule', sub: 'Varsity', rows: '3/15 | vs Barlow | 4:30\n3/17 | at Westview | 5:00\n3/19 | vs Beaverton | 4:30\n3/22 | Opponent | 4:30\n3/24 | Opponent | 4:30\n3/26 | Opponent | 4:30\n3/29 | Opponent | 4:30\n3/31 | Opponent | 4:30\n4/2 | Opponent | 4:30\n4/5 | Opponent | 4:30', photo: '', hl: CB }),
  roster: T('Roster', 4, 'list', { ...BLUE, l1: 'Varsity', l2: 'Roster', sub: '2027', rows: Array.from({ length: 14 }, (_, i) => `${i + 1} | Player Name | Pos`).join('\n'), photo: '', hl: AV }),
  capt: T('Captains', 4, 'multi', { l1: 'Captains', l2: '', sub: '2027', photo: 'yell2', p2: 'p17', p3: '', nm1: 'Player One', ns1: 'Senior', nm2: 'Player Two', ns2: 'Senior', hl: VR }),
  seniors: T('Class of 2027', 4, 'multi', { ...BLUE, l1: 'Seniors', l2: '', sub: 'Class of 2027', photo: 'ph_vb5_19_2530', p2: 'ph_9802', p3: 'ph_Layer18', nm1: 'Player One', ns1: 'Pitcher', nm2: 'Player Two', ns2: 'Outfield', nm3: 'Player Three', ns3: 'Pitcher', hl: FX })
};
// A new graphic from a template.
const fresh = id => { const t = TPL[id] || TPL.gd, d = JSON.parse(JSON.stringify(t.d)), n = d.logos; delete d.logos; return { v: 2, id: null, bg: 'paper', site: 'Home', l1: 'Game', l2: 'Day', date: 'Fri, March 19', label: 'Final', us: '7', them: '3', pre: '', sub: '', sub2: '', name: '', num: '', quote: '', rows: '', n1: '', v1: '', n2: '', v2: '', n3: '', v3: '', nm1: '', ns1: '', nm2: '', ns2: '', nm3: '', ns3: '', al: 'Left', own: 'grant', opp: 'beaverton', big: '', photo: '', back: '', p2: '', p3: '', cut: {}, worn: true, bw: false, bgbw: false,
  hl: { ...VR }, dt: { ...FX }, col: { h: '#1558a2', o: '#fbf7ef', b: '#1558a2', a: '#38bdf0' }, logos: [{ id: 'mpil', spot: 'Bottom left', size: 'Medium', tint: 'Auto' }, { id: n === 1 ? 'mosaa' : 'mnike', spot: 'Top right', size: 'Medium', tint: 'Auto' }, { id: 'mgens', spot: 'Bottom right', size: 'Medium', tint: 'Auto' }], pos: { ig: {}, st: {}, ls: {} }, ...d, tpl: TPL[id] ? id : 'gd' }; };

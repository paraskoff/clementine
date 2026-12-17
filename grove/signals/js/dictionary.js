/* Dictionary: the words of technical analysis, explained for someone who has never read a chart. Data only.
   Each term has: a category and a short role (the badges), a plain-English summary, an everyday analogy, the trap beginners
   fall into, optional `signals` (the signals of this app that use it: the card links to them in the guide), `match` (the
   words in the app's texts that become links to the card; the term's own name is not linked unless listed) and an
   optional `diagram` (a small picture in the app's colours).
   Nothing here is advice: it describes how traders talk about charts. */

const DICT_CATEGORIES = ["Basics", "Trend & averages", "Momentum", "Range & volatility", "Volume", "Risk & habits"];

/* The little pictures: 220 x 90, drawn with the app's colour variables so they follow the theme. */
const dg = (label, inner) => `<svg viewBox="0 0 220 90" role="img" aria-label="${label}">${inner}</svg>`;
const D_PRICE = 'fill="none" stroke="var(--primary)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"';
const D_AVG = 'fill="none" stroke="var(--warn)" stroke-width="2"';
const D_AVG2 = 'fill="none" stroke="var(--danger)" stroke-width="2" stroke-dasharray="5 3"';
const D_GUIDE = 'stroke="var(--text-2)" stroke-width="1" stroke-dasharray="4 3"';
const D_TEXT = 'font-size="9" font-weight="700" fill="var(--text-2)"';
const dot = (x, y, cls) => `<circle cx="${x}" cy="${y}" r="5" fill="var(${cls || "--primary"})" stroke="var(--surface)" stroke-width="1.5"/>`;

const DICTIONARY = [
  /* ---- Basics ---- */
  {
    id: "close", term: "Close (closing price)", cat: "Basics", role: "The daily price",
    summary: "The last price a stock traded at when the market shut for the day. Every signal in this app is worked out from closing prices, not from the ups and downs during the day.",
    analogy: "The final score of a match. You ignore the back-and-forth in the middle and look at where it ended.",
    trap: "A price you see during the day is not a close yet. It can still change, and a signal that depends on a close only counts once the day is over.",
    match: ["closing price", "closing prices"]
  },
  {
    id: "session", term: "Session (trading day)", cat: "Basics", role: "The unit of time",
    summary: "One trading day. Weekends and market holidays are not sessions, so 5 sessions is a trading week and about 20 sessions is a month.",
    analogy: "School days. Saturdays and holidays do not count, however much calendar has passed.",
    trap: "Do not count calendar days. A signal that is \"3 sessions old\" can be 5 calendar days old if a weekend lies between.",
    match: ["session", "sessions"]
  },
  {
    id: "bullish_bearish", term: "Bullish / bearish", cat: "Basics", role: "Direction words",
    summary: "Bullish means the chart points up and buyers are in control. Bearish means it points down and sellers are. The words come from how a bull thrusts its horns upwards and a bear swipes downwards.",
    analogy: "A bull tosses upwards with its horns; a bear swipes down with its paw.",
    trap: "Bullish or bearish describes what the chart is doing now. It is not a promise about tomorrow.",
    match: ["bullish", "bearish"]
  },
  {
    id: "signal", term: "Signal", cat: "Basics", role: "A chart event",
    summary: "A moment when the price or an indicator does something traders watch for, such as crossing a moving average. A signal says \"look here\", not \"do this\".",
    analogy: "A smoke alarm. It tells you to check the kitchen; it does not tell you whether the toast is burnt or the house is on fire.",
    trap: "Treating every signal as an order. Most signals are wrong some of the time, which is why this app shows a track record and marks Confluence.",
    match: []
  },
  {
    id: "confluence", term: "Confluence", cat: "Basics", role: "Signals agreeing",
    summary: "Several signals on one stock pointing the same way within a few sessions. One signal is easy to dismiss as noise; a cluster is a stronger hint.",
    analogy: "Three friends, each on their own, telling you the same restaurant is closed.",
    trap: "Signals built from the same prices (two moving averages, say) agree more often than chance. Confluence is a stronger hint, not a guarantee.",
    match: ["confluence"]
  },
  {
    id: "track_record", term: "Track record", cat: "Basics", role: "Evidence",
    summary: "How a kind of signal has done on your stocks, in the history saved on this device: how often the price moved the way the signal pointed 10 sessions later.",
    analogy: "A restaurant's past reviews. Useful, but a good record does not make tonight's meal good.",
    trap: "A few cases prove nothing. Five wins out of five is not proof, and the app says when there are only a few cases.",
    match: ["track record"]
  },

  /* ---- Trend & averages ---- */
  {
    id: "trend", term: "Trend", cat: "Trend & averages", role: "Direction over time",
    summary: "The general direction the price has been moving over a stretch of time: up (each high and low higher than the last), down (each lower) or sideways.",
    analogy: "A river's current. The ripples go every way, but the water as a whole flows one way.",
    trap: "A trend is only clear looking back, and it can end without warning. \"The trend is your friend\" works until it bends.",
    match: ["trend", "uptrend", "downtrend", "trends"],
    diagram: dg("A price zigzagging upwards along a rising dashed trend line",
      `<line x1="10" y1="72" x2="205" y2="14" ${D_GUIDE}/><polyline points="10,76 35,54 55,64 85,38 105,50 140,26 160,36 205,12" ${D_PRICE}/><text x="12" y="16" ${D_TEXT}>higher highs, higher lows</text>`)
  },
  {
    id: "moving_average", term: "Moving average", cat: "Trend & averages", role: "Smoothed price",
    summary: "The average of the last N closing prices, recalculated every day. Because it averages many days, it smooths out the jumps and shows the direction. A 50-day average looks at the last 50 sessions.",
    analogy: "A rolling average of your weekly spending. One expensive day barely moves it; a new habit slowly does.",
    trap: "A moving average always lags. It tells you what has been going on, not what is about to happen.",
    signals: ["sma20_up", "sma50_up", "sma200_up"], match: ["moving average", "moving averages"],
    diagram: dg("A jagged price line and a smooth average line following it",
      `<polyline points="10,62 25,46 40,64 55,42 70,58 85,36 100,54 115,32 130,50 145,28 160,44 175,24 190,40 205,20" ${D_PRICE}/><polyline points="10,60 60,54 110,44 160,34 205,26" ${D_AVG}/><text x="12" y="84" ${D_TEXT}>price (blue) and its average (orange)</text>`)
  },
  {
    id: "avg20", term: "20-day average", cat: "Trend & averages", role: "Short-term line",
    summary: "The average closing price of the last 20 sessions, about a month. It hugs the price, so it reacts fast and also gives the most false alarms.",
    analogy: "A short leash. The dog (the price) pulls it around easily.",
    trap: "Trading on it alone. In a sideways market the price crosses it again and again.",
    signals: ["sma20_up", "sma20_down"], match: ["20-day average", "20-day line"]
  },
  {
    id: "avg50", term: "50-day average", cat: "Trend & averages", role: "Medium-term line",
    summary: "The average closing price of the last 50 sessions, about ten weeks. Many traders use it as the line between a healthy and a weak medium-term trend. In a rising stock it is often where dips stop.",
    analogy: "The thermostat setting of a room: the temperature wobbles around it, and a lasting move away from it means something changed.",
    trap: "Acting on the first close across it. Prices cross it and fall back all the time.",
    signals: ["sma50_up", "sma50_down", "golden_cross", "death_cross"], match: ["50-day average", "50-day line"]
  },
  {
    id: "avg200", term: "200-day average", cat: "Trend & averages", role: "Long-term line",
    summary: "The average closing price of the last 200 sessions, about ten months. Many investors and funds use it to judge the long-term health of a stock: above it is usually called a bull trend, below it a bear trend.",
    analogy: "The tide level. Waves come and go, but the tide changes slowly.",
    trap: "Expecting it to react quickly. It moves so slowly that a price hovering near it can cross it many times without anything really changing.",
    signals: ["sma200_up", "sma200_down", "golden_cross", "death_cross"], match: ["200-day average", "200-day line"]
  },
  {
    id: "golden_cross", term: "Golden cross", cat: "Trend & averages", role: "Bullish crossover",
    summary: "The 50-day average rising above the 200-day average. Recent prices have overtaken the long-term trend, which is read as a sign that a lasting uptrend may be starting.",
    analogy: "A faster runner overtaking a slower one: for the first time, the one who was behind is in front.",
    trap: "Both lines look back for months, so by the day they cross, the price has often already risen for weeks. It is late news, not an early tip.",
    signals: ["golden_cross"], match: ["golden cross"],
    diagram: dg("The 50-day average crossing above the 200-day average",
      `<polyline points="10,52 210,44" ${D_AVG2}/><polyline points="10,78 70,68 120,50 165,32 210,20" ${D_AVG}/>${dot(124, 48, "--ok")}<text x="130" y="68" ${D_TEXT}>golden cross</text>`)
  },
  {
    id: "death_cross", term: "Death cross", cat: "Trend & averages", role: "Bearish crossover",
    summary: "The 50-day average falling below the 200-day average. Recent prices have sunk under the long-term trend, which is read as a sign that a lasting downtrend may be starting.",
    analogy: "The faster runner tiring and being overtaken by the slower one.",
    trap: "It confirms a fall that is already well under way, and prices sometimes recover soon after. Selling in a panic at the bottom is the classic mistake.",
    signals: ["death_cross"], match: ["death cross"],
    diagram: dg("The 50-day average crossing below the 200-day average",
      `<polyline points="10,44 210,52" ${D_AVG2}/><polyline points="10,20 70,30 120,46 165,64 210,76" ${D_AVG}/>${dot(116, 47, "--danger")}<text x="124" y="30" ${D_TEXT}>death cross</text>`)
  },
  {
    id: "whipsaw", term: "Whipsaw", cat: "Trend & averages", role: "False-alarm pattern",
    summary: "A signal that fires and then reverses within days, so anyone who acted on it was thrown back and forth.",
    analogy: "A door that swings both ways in a gale. Every time you step through, it slams back.",
    trap: "Whipsaws are most common when a stock goes sideways. Waiting for confirmation or checking the bigger trend cuts them down, but never removes them.",
    match: ["whipsaw", "whipsaws"],
    diagram: dg("A price crossing back and forth over a flat average",
      `<line x1="10" y1="45" x2="210" y2="45" ${D_GUIDE}/><polyline points="10,60 35,32 60,58 85,32 110,58 135,32 160,58 190,34 210,50" ${D_PRICE}/>${dot(23, 45)}${dot(48, 45)}${dot(72, 45)}${dot(97, 45)}${dot(122, 45)}${dot(147, 45)}${dot(175, 45)}`)
  },
  {
    id: "support_resistance", term: "Support and resistance", cat: "Trend & averages", role: "Price floors and ceilings",
    summary: "Support is a price area where falling prices have often stopped. Resistance is one where rising prices have often stalled. Moving averages and old highs and lows often act this way.",
    analogy: "The floor and ceiling of a room. A bouncing ball keeps coming back between them until it breaks through one.",
    trap: "They are zones, not exact prices, and every one of them breaks eventually.",
    match: ["support", "resistance"],
    diagram: dg("A price bouncing between a floor and a ceiling",
      `<line x1="10" y1="22" x2="210" y2="22" ${D_GUIDE}/><line x1="10" y1="68" x2="210" y2="68" ${D_GUIDE}/><polyline points="10,60 30,30 55,66 80,26 105,64 130,28 155,62 180,32 205,64" ${D_PRICE}/><text x="12" y="16" ${D_TEXT}>resistance</text><text x="12" y="84" ${D_TEXT}>support</text>`)
  },
  {
    id: "pullback", term: "Pullback (dip)", cat: "Trend & averages", role: "A pause in a trend",
    summary: "A short fall inside a rising trend (or a short rise inside a falling one) before the main direction resumes.",
    analogy: "Taking a breath halfway up a staircase.",
    trap: "A pullback and the start of a reversal look the same at first. The trend and the volume help tell them apart.",
    match: ["pullback", "pullbacks", "dip", "dips"],
    diagram: dg("A rising price with a short dip before it continues up",
      `<polyline points="10,78 50,52 80,26 100,40 118,50 138,32 172,14 205,8" ${D_PRICE}/><text x="94" y="68" ${D_TEXT}>dip</text><line x1="100" y1="42" x2="108" y2="58" ${D_GUIDE}/>`)
  },
  {
    id: "bounce", term: "Bounce (rebound)", cat: "Trend & averages", role: "A short recovery",
    summary: "A rise after a fall. A bounce can be the start of a real recovery or only a short pause before the fall resumes.",
    analogy: "A ball dropped on the floor. It always bounces, but it does not climb back to where it started.",
    trap: "Assuming a bounce means the bottom is in. Many bounces are short and the price goes on falling.",
    match: ["bounce", "bounces", "rebound"],
    diagram: dg("A falling price that turns and recovers",
      `<polyline points="10,14 60,42 100,76 125,62 150,46 190,38" ${D_PRICE}/>${dot(100, 76, "--ok")}<text x="108" y="84" ${D_TEXT}>low</text>`)
  },

  /* ---- Momentum ---- */
  {
    id: "momentum", term: "Momentum", cat: "Momentum", role: "Speed of the move",
    summary: "How fast and how strongly the price is moving. A stock can keep rising while its momentum fades, the way a thrown ball keeps rising while it slows.",
    analogy: "A car that keeps rolling after you lift your foot off the gas.",
    trap: "Fading momentum is a warning, not a reversal. Many rises slow down and then carry on.",
    signals: ["macd_bull", "macd_bear"], match: ["momentum"]
  },
  {
    id: "macd", term: "MACD", cat: "Momentum", role: "Momentum gauge",
    summary: "Short for moving average convergence divergence. It compares a fast average of the price (12 days) with a slow one (26 days). When the fast one pulls away upwards, momentum is positive; when it falls behind, it is negative.",
    analogy: "Two runners, one quick and one steady. When the quick one pulls ahead, the pace is picking up; when it drops back, the pace is dropping.",
    trap: "It turns often. Against the main trend, most turns are false alarms.",
    signals: ["macd_bull", "macd_bear"], match: ["macd"],
    diagram: dg("The MACD line crossing above its signal line",
      `<polyline points="10,52 60,53 95,50 130,44 170,34 210,26" ${D_AVG2}/><polyline points="10,72 60,64 95,50 130,38 170,26 210,16" ${D_PRICE}/>${dot(95, 50, "--ok")}<text x="12" y="86" ${D_TEXT}>MACD (blue) crosses its signal line (red)</text>`)
  },
  {
    id: "signal_line", term: "Signal line (MACD)", cat: "Momentum", role: "MACD's smoothed twin",
    summary: "A smoothed (9-day) version of the MACD itself. When the MACD crosses its signal line, momentum has just changed direction.",
    analogy: "The slow shadow of a runner. When the runner overtakes the shadow, they have sped up.",
    trap: "Do not confuse it with a \"signal\" in this app. The signal line is only one ingredient of a MACD signal.",
    signals: ["macd_bull", "macd_bear"], match: ["signal line"]
  },
  {
    id: "rsi", term: "RSI (relative strength index)", cat: "Momentum", role: "Speed gauge, 0 to 100",
    summary: "A gauge from 0 to 100 comparing the size of the recent gains with the recent losses over 14 sessions. Near 50 means they are about even. Above 70 is called overbought, below 30 oversold.",
    analogy: "A speedometer for the price. It shows how fast, not where to.",
    trap: "A strong stock can stay above 70 for weeks. This app signals when the RSI leaves the zone, not when it enters it.",
    signals: ["rsi_oversold_exit", "rsi_overbought_exit"], match: ["rsi"],
    diagram: dg("An RSI line leaving the overbought zone and later the oversold zone",
      `<line x1="10" y1="22" x2="210" y2="22" ${D_GUIDE}/><line x1="10" y1="68" x2="210" y2="68" ${D_GUIDE}/><polyline points="10,50 40,34 70,14 100,26 130,48 160,78 190,60 210,46" ${D_PRICE}/>${dot(86, 22, "--danger")}${dot(176, 68, "--ok")}<text x="12" y="17" ${D_TEXT}>70</text><text x="12" y="82" ${D_TEXT}>30</text>`)
  },
  {
    id: "overbought", term: "Overbought", cat: "Momentum", role: "Rose very fast",
    summary: "A stock whose price rose so fast that it may be stretched and due a rest. On the RSI, above 70.",
    analogy: "A rubber band pulled far in one direction. It may snap back, or you may keep pulling.",
    trap: "Overbought does not mean \"sell\". Strong rallies stay overbought for a long time.",
    signals: ["rsi_overbought_exit", "bb_break_up"], match: ["overbought"],
    diagram: dg("An RSI rising into the shaded overbought zone above 70",
      `<rect x="10" y="10" width="200" height="14" fill="var(--danger-soft)"/><line x1="10" y1="24" x2="210" y2="24" ${D_GUIDE}/><polyline points="10,72 50,58 90,38 130,22 170,16 210,18" ${D_PRICE}/><text x="14" y="20" ${D_TEXT}>above 70: overbought</text>`)
  },
  {
    id: "oversold", term: "Oversold", cat: "Momentum", role: "Fell very fast",
    summary: "A stock whose price fell so fast that sellers may be exhausted. On the RSI, below 30.",
    analogy: "A spring pressed hard. It may spring back, or the pressing may go on.",
    trap: "Oversold does not mean \"cheap\" or \"buy\". In a real downtrend the RSI can stay low for weeks.",
    signals: ["rsi_oversold_exit", "bb_break_down"], match: ["oversold"],
    diagram: dg("An RSI falling into the shaded oversold zone below 30",
      `<rect x="10" y="66" width="200" height="14" fill="var(--ok-soft)"/><line x1="10" y1="66" x2="210" y2="66" ${D_GUIDE}/><polyline points="10,18 50,32 90,52 130,68 170,74 210,72" ${D_PRICE}/><text x="14" y="78" ${D_TEXT}>below 30: oversold</text>`)
  },

  /* ---- Range & volatility ---- */
  {
    id: "range52", term: "52-week high / low", cat: "Range & volatility", role: "The year's range",
    summary: "The highest and the lowest closing price of the last year. A close beyond either one means the price is somewhere it has not been for twelve months.",
    analogy: "The high-water and low-water marks on a harbour wall.",
    trap: "A new high does not mean the stock is too expensive, and it does not mean it must keep rising. It says neither.",
    signals: ["high_52w", "low_52w"], match: ["52-week high", "52-week low", "52-week", "one-year high", "year-long low"],
    diagram: dg("A price closing above its dashed one-year high",
      `<line x1="10" y1="32" x2="210" y2="32" ${D_GUIDE}/><polyline points="10,56 30,44 55,60 80,48 105,58 130,40 150,52 172,30 195,12" ${D_PRICE}/>${dot(195, 12, "--ok")}<text x="12" y="26" ${D_TEXT}>highest close of the year</text>`)
  },
  {
    id: "breakout", term: "Breakout", cat: "Range & volatility", role: "Leaving a range",
    summary: "The price closing beyond a level it had not passed for a long time, such as a one-year high or the top of a quiet range.",
    analogy: "A swimmer coming up for air at the surface after a long time below it.",
    trap: "Breakouts can fail and fall straight back (a false breakout). Volume well above normal makes a real one more likely.",
    signals: ["high_52w", "bb_break_up"], match: ["breakout", "breakouts"],
    diagram: dg("A price moving sideways in a box and then leaving it upwards",
      `<rect x="10" y="30" width="130" height="34" fill="var(--primary-soft)" stroke="var(--primary)" stroke-dasharray="3 2"/><polyline points="10,52 30,38 50,56 70,38 90,56 110,40 130,52 150,30 175,18 205,8" ${D_PRICE}/>${dot(150, 30, "--ok")}`)
  },
  {
    id: "bollinger", term: "Bollinger bands", cat: "Range & volatility", role: "A normal range",
    summary: "Two lines drawn around the 20-day average, one above and one below, as far away as the price normally wobbles. The price stays between them about 95 days out of 100, so a close outside is unusual.",
    analogy: "The guard rails of a road. Cars are almost always between them, so one outside is news.",
    trap: "The band cannot say whether a close outside is a strong new move or an overreaction. For that you need the trend and the volume.",
    signals: ["bb_break_up", "bb_break_down"], match: ["bollinger bands", "bollinger band", "bollinger"],
    diagram: dg("A price poking out above the upper Bollinger band",
      `<polygon points="10,30 205,18 205,62 10,70" fill="var(--primary)" fill-opacity="0.1"/><polyline points="10,30 205,18" fill="none" stroke="var(--primary)" stroke-width="1.2"/><polyline points="10,70 205,62" fill="none" stroke="var(--primary)" stroke-width="1.2"/><polyline points="10,50 205,40" ${D_AVG}/><polyline points="10,52 30,44 50,56 80,46 110,38 140,30 165,14 190,8 205,10" ${D_PRICE}/>`)
  },
  {
    id: "volatility", term: "Volatility (standard deviation)", cat: "Range & volatility", role: "How much it wobbles",
    summary: "How much a price typically jumps around. Standard deviation is the statistician's measure: roughly \"the usual size of the wobble around the average\". A volatile stock has big daily moves; a calm one has small ones.",
    analogy: "The weather: some places are mild all year, others swing from freezing to hot in a day.",
    trap: "Volatility says nothing about direction. A stock can be very volatile and still go nowhere.",
    match: ["volatility", "standard deviation", "standard deviations"]
  },

  /* ---- Volume ---- */
  {
    id: "volume", term: "Volume", cat: "Volume", role: "How many traded",
    summary: "The number of shares that changed hands in a day. A price move on high volume means many people agreed to trade at those prices; a move on thin volume can be a few traders.",
    analogy: "The crowd at a match. A goal in front of a full stadium counts for more than one in an empty ground.",
    trap: "Volume has to be compared with what is normal for that stock. A million shares is a lot for one company and nothing for another.",
    signals: ["volume_surge_up", "volume_surge_down"], match: ["volume"],
    diagram: dg("Daily volume bars with one tall bar",
      `<line x1="10" y1="80" x2="210" y2="80" ${D_GUIDE}/>${[14, 20, 12, 18, 16, 10, 22, 15, 56, 18, 12, 16].map((h, i) => `<rect x="${14 + i * 16}" y="${80 - h}" width="10" height="${h}" fill="${h > 40 ? "var(--warn)" : "var(--primary)"}" fill-opacity="${h > 40 ? 1 : 0.55}"/>`).join("")}<text x="104" y="16" ${D_TEXT}>a day with far more volume</text>`)
  },
  {
    id: "volume_surge", term: "Volume surge", cat: "Volume", role: "A crowded day",
    summary: "A day when volume is at least twice the usual and the price moves 3% or more. It suggests news, or big investors, behind the move.",
    analogy: "A shop suddenly full of customers: something happened, though you do not yet know what.",
    trap: "Surges also come from one-off events such as index changes or options expiry. Look up the news before reading too much into it.",
    signals: ["volume_surge_up", "volume_surge_down"], match: ["volume surge", "volume surges"]
  },

  /* ---- Risk & habits ---- */
  {
    id: "stop_loss", term: "Stop loss", cat: "Risk & habits", role: "A planned exit",
    summary: "A price you choose in advance at which you sell and accept a small loss, so one bad trade cannot do big damage.",
    analogy: "A seat belt. You hope never to need it, and you set it before the trip, not during the crash.",
    trap: "Too close, and normal wobbles stop you out for nothing. Too far, and the loss is big. Many people put it just below an old low or a moving average.",
    match: ["stop loss"],
    diagram: dg("A price falling below a dashed stop-loss level",
      `<line x1="10" y1="50" x2="210" y2="50" ${D_GUIDE}/><polyline points="10,72 50,52 90,38 130,22 160,34 190,60" ${D_PRICE}/>${dot(182, 50, "--danger")}<text x="12" y="45" ${D_TEXT}>stop loss</text>`)
  },
  {
    id: "confirmation", term: "Confirmation", cat: "Risk & habits", role: "Waiting for proof",
    summary: "Waiting for a second sign before trusting the first one: a second close across a line, more volume, another signal pointing the same way.",
    analogy: "Checking a second weather forecast before cancelling the picnic.",
    trap: "Waiting costs part of the move. Confirmation cuts false alarms, but it also makes you later.",
    match: ["confirmation", "confirm"]
  }
];

/* The words of the texts that link to a card: the longest first, so \"volume surge\" wins over \"volume\". */
const DICT_ALIASES = [];
for (const entry of DICTIONARY) for (const alias of entry.match || []) DICT_ALIASES.push({ alias: alias.toLowerCase(), id: entry.id });
DICT_ALIASES.sort((a, b) => b.alias.length - a.alias.length);
const DICT_ALIAS_ID = Object.fromEntries(DICT_ALIASES.map((a) => [a.alias, a.id]));
const DICT_RE = DICT_ALIASES.length ? new RegExp("(^|[^\\w-])(" + DICT_ALIASES.map((a) => a.alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![\\w-])", "gi") : null;

/* Cuts a text into plain pieces and { id, text } pieces for the words that have a card. Each card is linked once per `seen`
   (a Set kept by the caller for one block of text), so a paragraph is not covered in links. */
function splitTerms(text, seen) {
  const out = [];
  let last = 0;
  if (DICT_RE) {
    DICT_RE.lastIndex = 0;
    let m;
    while ((m = DICT_RE.exec(text))) {
      const id = DICT_ALIAS_ID[m[2].toLowerCase()], start = m.index + m[1].length;
      if (seen.has(id)) continue;
      seen.add(id);
      if (start > last) out.push(text.slice(last, start));
      out.push({ id, text: m[2] });
      last = start + m[2].length;
    }
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/* The search of the dictionary: a word of the query must appear in the term, its role, its category or its meaning. */
const dictMatches = (entry, query) => {
  const hay = `${entry.term} ${entry.role} ${entry.cat} ${entry.summary}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
};

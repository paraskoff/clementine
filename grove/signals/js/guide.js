/* Guide: the long explanations behind the Signal guide, written for someone who has never read a chart.
   Data only. Two parts (the words that keep coming up have their own file, js/dictionary.js):
     INDICATORS  what each indicator is and how to read it (shared by a bullish and a bearish signal)
     GUIDE       per signal: which indicator it belongs to, a made-up example with simple numbers, how people use it,
                 what to check first, and the usual mistakes
   Nothing here is advice: it describes how traders read these signals, and where they go wrong. */

const INDICATORS = {
  cross: {
    name: "The 50-day and 200-day averages",
    plain: [
      "A moving average is the average closing price of the last N days. The 50-day average shows where the stock has been over the last two to three months. The 200-day average shows the last ten months or so, which is the long-term trend. Because they average so many days, they move slowly and ignore the daily noise.",
      "When the faster line (50-day) crosses the slower one (200-day), recent prices have overtaken the long-term trend. Crossing up is called a golden cross, crossing down a death cross. The names are dramatic; the event is simply two slow lines changing places."
    ]
  },
  range52: {
    name: "The one-year high and low",
    plain: [
      "The 52-week high is the highest closing price of the last year, and the low is the lowest. They are the stock's memory of where it has been.",
      "A close beyond either one means the price is somewhere it has not been for a year. For a high, it means everyone who bought during the last year is now in profit. For a low, it means they are all at a loss."
    ]
  },
  macd: {
    name: "MACD",
    plain: [
      "MACD stands for moving average convergence divergence, a long name for a simple idea. It compares a fast average of the price (12 days) with a slow one (26 days). When the fast one pulls away upwards, momentum is positive; when it falls behind, momentum is negative.",
      "The signal line is a smoothed (9-day) version of MACD itself. When MACD crosses its signal line, the momentum has just changed direction. It is an early, quick indicator, which is also why it is often wrong.",
      "This app rates a MACD turn High when the price agrees with the 50-day trend (a bullish turn with the price above the line, a bearish one with the price below it), and Low when it does not."
    ]
  },
  rsi: {
    name: "RSI (relative strength index)",
    plain: [
      "The RSI is a gauge from 0 to 100. It compares the size of the recent gains with the size of the recent losses over the last 14 sessions. Near 50 means gains and losses are about even. Above 70 is called overbought: the stock has risen fast. Below 30 is called oversold: it has fallen fast.",
      "This app does not signal when the RSI enters those zones, because a strong stock can stay overbought for weeks. It signals when the RSI leaves the zone, which is the first sign that the rush is losing steam."
    ]
  },
  sma50: {
    name: "The 50-day average",
    plain: [
      "The average closing price of the last 50 sessions, about ten weeks. Many traders use it as the line between a healthy and a weak medium-term trend. In a rising stock it is often where dips stop and the price bounces."
    ]
  },
  sma200: {
    name: "The 200-day average",
    plain: [
      "The average closing price of the last 200 sessions, about ten months. It is the line many investors and funds watch to judge the long-term health of a stock. Above it is usually called a bull trend, below it a bear trend.",
      "It moves very slowly, so a stock that hovers around it can cross it many times without anything really changing."
    ]
  },
  sma20: {
    name: "The 20-day average",
    plain: [
      "The average closing price of the last 20 sessions, about four weeks. It follows the price closely, which makes it quick to react and quick to give false alarms. That is why this app rates its signals Low."
    ]
  },
  bb: {
    name: "Bollinger bands",
    plain: [
      "A pair of lines drawn around the 20-day average, one above and one below. They sit two standard deviations away, which is a statistician's way of saying \"as far as the price normally wobbles\". In ordinary conditions the price stays inside the bands about 95 days out of 100.",
      "So a close outside a band is unusual. It means either a strong new move is starting, or the price got ahead of itself. The band cannot tell you which; you need the trend and the volume for that."
    ]
  },
  volume: {
    name: "Volume",
    plain: [
      "Volume is the number of shares traded in a day. The app compares today's volume with the average of the previous 20 sessions. It flags a day when volume is at least twice the usual and the price moved 3% or more.",
      "The idea is that a big move is more believable when many people took part in it. A big move on thin volume can be a few traders, or a gap that closes again."
    ]
  }
};

/* indicator: which entry of INDICATORS explains it. example: a made-up story with round numbers.
   use: how people use it. check: what to look at before paying attention. mistakes: the usual ways it goes wrong. */
const GUIDE = {
  golden_cross: {
    indicator: "cross",
    example: "Imagine a stock that fell for months and then started recovering. For a long time its 50-day average was $90 and its 200-day average $100. As the recovery goes on, the 50-day average climbs to $100.30 and slips above the 200-day. That day the app shows a golden cross.",
    use: [
      "Long-term investors read it as a hint that a downtrend is over and an uptrend may be starting, and take a closer look at the company.",
      "Some people wait a few days to see the price stay above both lines before they act.",
      "It counts for more when the volume was above normal during the recovery."
    ],
    check: [
      "Is the price itself above both averages? If not, the cross is weak.",
      "Is the 200-day line still sloping down? A flat or rising 200-day line makes the signal stronger.",
      "Why did the stock recover? News about the business matters more than any chart pattern."
    ],
    mistakes: [
      "Treating it as a promise. Both averages look back for months, so by the day they cross, the price has often already risen for weeks.",
      "Using it on a stock that moves sideways, where the two lines cross back and forth again and again."
    ]
  },
  death_cross: {
    indicator: "cross",
    example: "Imagine a stock that rose for a year and then started to slip. Its 50-day average was $110 and its 200-day average $100. As the price weakens, the 50-day average drops to $99.80 and slides below the 200-day. That day the app shows a death cross.",
    use: [
      "Investors read it as a warning that the uptrend has run out of steam, and ask whether their reason for owning the stock still holds.",
      "Some people use it as a reminder to review a position, not as a reason to sell on the spot.",
      "It is more worrying when the price is also below both averages and the volume is rising on the down days."
    ],
    check: [
      "Is the price below both lines, or has it already bounced back above them?",
      "Has the stock already fallen a lot? A cross that comes after most of the fall is late news.",
      "Is the whole market falling, or only this stock?"
    ],
    mistakes: [
      "Selling in a panic at the bottom. Death crosses often arrive close to a low, and prices sometimes recover soon after.",
      "Forgetting that it is a slow signal: it confirms a decline that is already well under way."
    ]
  },
  high_52w: {
    indicator: "range52",
    example: "A stock has traded between $80 and $120 for a year. Today it closes at $121, the highest close in twelve months. The app shows a 52-week high. If the volume was twice the usual, the signal says so.",
    use: [
      "Momentum investors look for new highs on purpose: nobody who bought in the last year is sitting on a loss, so there are fewer people waiting to sell at break-even.",
      "A breakout on strong volume is taken more seriously than one on quiet volume.",
      "Buyers often set a stop loss just under the old high, so the loss stays small if the breakout fails."
    ],
    check: [
      "The volume on the breakout day (the signal text tells you when it was strong).",
      "How far the price is above its 50-day average. A very large gap means it is stretched.",
      "Whether the market as a whole is rising too."
    ],
    mistakes: [
      "Thinking a high means the stock is too expensive and must fall, or that it must keep rising. A high says neither.",
      "Chasing after a big one-day jump instead of waiting to see if the price holds above the old high."
    ]
  },
  low_52w: {
    indicator: "range52",
    example: "A stock has traded between $80 and $120 for a year. Today it closes at $79, the lowest close in twelve months. The app shows a 52-week low.",
    use: [
      "Many investors take it as a prompt to find out why the stock is falling, because a year-long low is rarely an accident.",
      "Bargain hunters wait until the fall stops, for example when the price stops making new lows, before they look at buying.",
      "Holders sometimes use it as the point to decide whether to keep or to sell."
    ],
    check: [
      "Is there news (bad results, a lawsuit, a weak sector) or is the whole market down?",
      "Did the volume jump? Heavy selling on the way down is more serious than a quiet drift.",
      "Is the RSI very low? Then a bounce is more likely, though not certain."
    ],
    mistakes: [
      "Buying only because it looks cheap. A stock at a low can keep falling for months.",
      "Assuming the news is already in the price and nothing worse can come."
    ]
  },
  macd_bull: {
    indicator: "macd",
    example: "A stock has been drifting down. Over a few days it stops falling and edges up. The fast 12-day average rises above the slow 26-day one, and MACD crosses above its signal line: the push downwards is fading and buyers are returning. If the price is also above its 50-day average, the app rates it High.",
    use: [
      "As an early hint that a pause or a rebound is starting, to be confirmed by what the price does next.",
      "When the price is already above the 50-day average, a MACD turn up is read as a dip ending inside an uptrend.",
      "Some people only act on a MACD turn that agrees with the bigger trend and ignore the rest."
    ],
    check: [
      "Is the price above its 50-day average? The signal text says so.",
      "Did it happen after a dip in a rising stock (stronger) or in the middle of a fall (weaker)?",
      "Do other signals on the same stock point the same way (see Confluence)?"
    ],
    mistakes: [
      "Acting on every cross. MACD turns often, and against the main trend most are false alarms.",
      "Reading it as a forecast. It only says momentum has just changed direction."
    ]
  },
  macd_bear: {
    indicator: "macd",
    example: "A stock has been rising. Over a few days its gains shrink and it slips back. The fast 12-day average falls below the slow 26-day one, and MACD crosses below its signal line: the push upwards is fading. If the price is also below its 50-day average, the app rates it High.",
    use: [
      "As an early warning that a rise is tiring, a reason to check how much profit you are sitting on.",
      "When the price is already below the 50-day average, it is read as a bounce ending inside a downtrend.",
      "Some people only act on a bearish turn that agrees with the bigger trend."
    ],
    check: [
      "Is the price below its 50-day average? The signal text says so.",
      "In a strong uptrend, a bearish turn is often just a pause: look at how far the price has fallen.",
      "Do other signals on the same stock point the same way?"
    ],
    mistakes: [
      "Selling a strong stock on every dip. In a steady uptrend the MACD turns down many times on the way up.",
      "Treating the turn as the start of a crash. It says momentum has weakened, nothing more."
    ]
  },
  rsi_oversold_exit: {
    indicator: "rsi",
    example: "A stock sells off hard and its RSI sinks to 22. A week later the price edges up and the RSI rises to 31. It has left the oversold zone: the selling is easing. The app shows the signal on the day the RSI climbs back above 30.",
    use: [
      "To spot a possible low. Waiting for the RSI to climb back out is a way to avoid buying while the price is still plunging.",
      "To judge a pullback inside an uptrend: a dip that ends with this signal is often a chance traders watch.",
      "Together with a 52-week low, it can hint that the selling is exhausted."
    ],
    check: [
      "Is the stock in a long downtrend? Then the rebound can be short.",
      "Did the volume dry up as the price stopped falling? That is a good sign.",
      "What caused the fall? The RSI knows nothing about the reasons."
    ],
    mistakes: [
      "Assuming oversold means cheap. In a real downtrend the RSI can stay low for weeks.",
      "Expecting a big rebound. Sometimes the price just stops falling and goes nowhere."
    ]
  },
  rsi_overbought_exit: {
    indicator: "rsi",
    example: "A stock rallies for two weeks and its RSI reaches 78. Then the price stalls and the RSI slips to 68. It has left the overbought zone: the buying rush is cooling. The app shows the signal on the day the RSI falls back below 70.",
    use: [
      "As a prompt to take some profit or move a stop loss closer, not necessarily to sell everything.",
      "To avoid buying right after a sprint, when a pause or a pullback is more likely.",
      "Together with a Bollinger band break, it can show a move that went too far."
    ],
    check: [
      "Is the stock in a strong uptrend? Then a dip may be shallow and short.",
      "Is the price still above its 50-day average?",
      "Did the volume fall as the price rose? That makes the rally less trustworthy."
    ],
    mistakes: [
      "Selling only because the RSI was high. Strong stocks can stay above 70 for a long time and keep rising.",
      "Ignoring the trend: in a powerful rally this signal often comes and goes without a real drop."
    ]
  },
  sma50_up: {
    indicator: "sma50",
    example: "A stock has spent three weeks below its 50-day average of $50. One day it closes at $50.80. The app shows that the price is back above the 50-day average: the medium-term trend may be turning up.",
    use: [
      "As a simple trend filter: above the line is the healthy side, below it the weak side.",
      "People who follow trends often hold a stock only while it stays above this line, and step aside when it closes below.",
      "A close back above it after a dip is a common moment to check a stock in an uptrend."
    ],
    check: [
      "Does it stay above the line for a few days? One close is weak evidence.",
      "Is the 50-day line itself rising? That is better than a falling line.",
      "Is the price also above the 200-day average?"
    ],
    mistakes: [
      "Acting on the first close above the line. Prices cross it and fall back all the time.",
      "Ignoring how far away it is. A close just a few cents over the line is not much of a signal."
    ]
  },
  sma50_down: {
    indicator: "sma50",
    example: "A stock has spent two months above its 50-day average of $50. One day it closes at $49.10. The app shows that the price fell below the 50-day average: the medium-term trend may be turning down.",
    use: [
      "As a common exit rule for trend followers: hold while above the line, step aside after a close below.",
      "As a reminder to look at the stock again, for example to check if the news has changed.",
      "As a warning when it comes together with a falling MACD."
    ],
    check: [
      "Does it stay below for a few days, or bounce back up right away?",
      "In an uptrend the 50-day line is often where the price bounces. Is this one of those dips?",
      "How big was the drop? A small slip is different from a sharp fall."
    ],
    mistakes: [
      "Selling at the first close below the line and watching the price bounce back the next day.",
      "Using it on a stock that moves sideways: it will cross the line again and again."
    ]
  },
  sma200_up: {
    indicator: "sma200",
    example: "A stock has been below its 200-day average of $100 for months. One day it closes at $101. The app shows that the price is back above the 200-day average: for many investors, this is the line between a bear and a bull trend.",
    use: [
      "As a sign that long-term sentiment may be improving.",
      "Long-term investors sometimes keep their buying for stocks that are above the line.",
      "It matters more when the 200-day line itself has stopped falling."
    ],
    check: [
      "Is the 200-day line flat or rising, or still falling? A falling line makes a cross above it weaker.",
      "Has the price stayed above it for more than a few days?",
      "Is the 50-day average also moving up?"
    ],
    mistakes: [
      "Reading a single close as the end of a bear market. A price hovering near the line crosses it many times.",
      "Forgetting how slowly this line moves: it reacts to months, not days."
    ]
  },
  sma200_down: {
    indicator: "sma200",
    example: "A stock has been above its 200-day average of $100 for a year. One day it closes at $99. The app shows that the price fell below the 200-day average: for many investors, this is a sign that the long-term picture has weakened.",
    use: [
      "As a prompt for long-term holders to ask why the stock is weaker and whether the reasons are temporary.",
      "As a rule some investors use to limit losses, selling when a stock closes below the line for a few days.",
      "As a warning that matters more if the 200-day line itself starts to turn down."
    ],
    check: [
      "Has it stayed below the line for several days, or bounced back right away?",
      "Long uptrends often test this line and bounce. Has this stock done that before?",
      "Is the whole market weak, or just this stock?"
    ],
    mistakes: [
      "Selling in a hurry on the first close under the line, only to see the price bounce.",
      "Treating the line as a wall. It is a guide, and prices go through it both ways."
    ]
  },
  sma20_up: {
    indicator: "sma20",
    example: "A stock slips for a week, then ticks up and closes above its 20-day average of $42. The app shows that the price is back above the 20-day average: short-term momentum may be turning up.",
    use: [
      "As an early hint, mostly useful together with the 50-day and 200-day averages.",
      "In an uptrend, a dip below and a quick return above this line is a common sign the dip is over.",
      "As a short-term timing tool for people who watch a stock every day."
    ],
    check: [
      "Are the 50-day and 200-day averages already pointing up? If so, the signal means more.",
      "Is it one of many crosses in the last few weeks? Then it is probably noise.",
      "Did it happen on a normal day, or a day with news?"
    ],
    mistakes: [
      "Giving it too much weight. This line fires often, and many moves are over within days.",
      "Trading on it alone, without the bigger trend."
    ]
  },
  sma20_down: {
    indicator: "sma20",
    example: "A stock climbs for a week, then slips and closes below its 20-day average of $42. The app shows that the price fell below the 20-day average: short-term momentum may be turning down.",
    use: [
      "As an early hint, mostly useful together with the 50-day and 200-day averages.",
      "In an uptrend, many dips touch this line and bounce, so people watch what happens next.",
      "As a short-term warning for people who follow a stock closely."
    ],
    check: [
      "Are the longer averages also pointing down? Then it means more.",
      "Does the price bounce back within a day or two?",
      "Has the stock been crossing this line often lately? Then ignore it."
    ],
    mistakes: [
      "Treating it as a sell signal. It is a very light hint.",
      "Forgetting that in a strong uptrend this line is just a normal pit stop."
    ]
  },
  bb_break_up: {
    indicator: "bb",
    example: "A stock has been quiet, moving between $48 and $52, with its 20-day average at $50 and the upper band at $53. One day it closes at $54, above the upper band. The app shows a Bollinger band break up: the price stepped outside its usual range.",
    use: [
      "In a rising stock on strong volume, it shows strength: the move has real force behind it.",
      "After a long rise, it can mean the move is stretched and a pullback to the average is likely.",
      "Many people use it as a prompt to check the volume and the RSI together."
    ],
    check: [
      "Is the stock in an uptrend, or was it flat before? A break from a flat period is more interesting.",
      "Was the volume high? High volume points to a real breakout.",
      "Is the RSI above 70? Then the move may be stretched."
    ],
    mistakes: [
      "Assuming a close outside the band means the price must now fall back, or must keep running. It means neither.",
      "Ignoring that the bands widen when prices become jumpy, so the next break gets harder."
    ]
  },
  bb_break_down: {
    indicator: "bb",
    example: "A stock has been quiet, moving between $48 and $52, with its 20-day average at $50 and the lower band at $47. One day it closes at $46, below the lower band. The app shows a Bollinger band break down: the price stepped outside its usual range.",
    use: [
      "In a falling stock on strong volume, it shows weakness: sellers are in control.",
      "After a long fall, it can mean the selling is stretched and a bounce to the average is likely.",
      "People often check the RSI and the volume together with it."
    ],
    check: [
      "Is there news behind the drop? A fall on bad news is different from a fall in a nervous market.",
      "Was the volume high on the day of the break?",
      "Is the RSI below 30? Then the fall may be stretched."
    ],
    mistakes: [
      "Buying only because the price is far below its average. It can go further.",
      "Selling in panic after a single big red day."
    ]
  },
  volume_surge_up: {
    indicator: "volume",
    example: "A stock usually trades 1 million shares a day. One day the price jumps 5% and 2.5 million shares change hands, two and a half times the usual. The app shows a volume surge on a rise: lots of people were buying.",
    use: [
      "As a sign that investors with deep pockets, or fresh news, are behind a move.",
      "As a cue to look up what happened: results, a deal, an upgrade.",
      "A breakout together with a volume surge is treated as more reliable than one without."
    ],
    check: [
      "What was the news? Search the company name for that day.",
      "Does the price hold the gain over the next few days?",
      "Is it a one-off, such as an index change or an options expiry day?"
    ],
    mistakes: [
      "Buying after the jump because everyone is talking about it. The move may already be over.",
      "Forgetting that volume spikes also come from reasons that fade quickly."
    ]
  },
  volume_surge_down: {
    indicator: "volume",
    example: "A stock usually trades 1 million shares a day. One day the price drops 5% and 2.5 million shares change hands, two and a half times the usual. The app shows a volume surge on a fall: lots of people were selling.",
    use: [
      "As a sign that investors are leaving, or that bad news has arrived.",
      "As a cue to find out what happened before deciding anything.",
      "A fall on heavy volume is taken more seriously than a fall on a quiet day."
    ],
    check: [
      "What was the news? Results, a downgrade, a market-wide sell-off?",
      "Does the price keep falling over the next days, or recover?",
      "Is it a special day, such as an index change?"
    ],
    mistakes: [
      "Selling in a panic at the lowest price of a spike.",
      "Assuming it is the end: heavy selling days sometimes mark the low, and sometimes only the start."
    ]
  }
};

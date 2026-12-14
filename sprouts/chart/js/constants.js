const TICK_LEN = 4;
const LABEL_GAP = 3;
const TITLE_GAP = 4;
const LABEL_H = 9;
const TITLE_H = 10;
const OUTER_PAD = 2;
const TITLE_BAND = 24; 
const DEFAULT_PAD = 12;
const CHAR_W = 6; // roughly 0.55 x the font size; see estimateTextWidth

const UNITS = [[1e9, "B"], [1e6, "M"], [1e3, "K"]];

const EPS = 1e-9;   // floating-point tolerance for tick indices

const SERIES_COLORS = ["#2563EB", "#16A34A", "#D97706", "#DC2626"];   // used round-robin when a series sets no color
const POINT_R = 3;

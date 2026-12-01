/**
 * Static color palette for Sales Manager — the original cream/paper look.
 *
 * Token roles:
 * - cream      app background (canvas)
 * - paper      cards, sheets, inputs
 * - navyDeep   darkest surface (export hero, preview panel)
 * - navy       accent tint: icons, links, active tab/drawer tint, accent borders
 * - primary    primary button + active chip background
 * - onPrimary  text/icons sitting on `primary` or `navyDeep`
 * - brand      brand green used as a button/badge background
 * - brandText  brand green used as text/icon on `paper`
 * - ink        primary text on `paper`
 * - inkSoft    secondary text
 * - inkMuted   tertiary text
 * - line       hairline borders
 * - amber      chart/accent amber (used on `paper`)
 * - amberSoft  light amber (used on `navyDeep`)
 * - success    positive state
 * - danger     destructive state
 */
const palette = {
  navy: "#0E1F3A",
  navyDeep: "#081327",
  amber: "#F59E0B",
  amberSoft: "#FCD34D",
  cream: "#FAF7F2",
  paper: "#FFFFFF",
  ink: "#0F172A",
  inkSoft: "#475569",
  inkMuted: "#94A3B8",
  line: "#E5E1D8",
  success: "#059669",
  danger: "#DC2626",
};

const colors = {
  ...palette,
  primary: "#0E1F3A",
  onPrimary: "#FAF7F2",
  brand: "#117342",
  brandText: "#117342",
  light: {
    text: palette.ink,
    background: palette.cream,
    tint: palette.navy,
    tabIconDefault: palette.inkMuted,
    tabIconSelected: palette.navy,
  },
};

export type ThemeColors = typeof colors;

export default colors;

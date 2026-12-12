---
name: Oogiri System
colors:
  surface: '#fcf8f9'
  surface-dim: '#dcd9da'
  surface-bright: '#fcf8f9'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f6f3f4'
  surface-container: '#f0edee'
  surface-container-high: '#eae7e8'
  surface-container-highest: '#e5e2e3'
  on-surface: '#1b1b1c'
  on-surface-variant: '#4d4732'
  inverse-surface: '#303031'
  inverse-on-surface: '#f3f0f1'
  outline: '#7e775f'
  outline-variant: '#d0c6ab'
  surface-tint: '#705d00'
  primary: '#705d00'
  on-primary: '#ffffff'
  primary-container: '#ffd700'
  on-primary-container: '#705e00'
  inverse-primary: '#e9c400'
  secondary: '#0041c9'
  on-secondary: '#ffffff'
  secondary-container: '#0356ff'
  on-secondary-container: '#e4e7ff'
  tertiary: '#c0000a'
  on-tertiary: '#ffffff'
  tertiary-container: '#ffcfc8'
  on-tertiary-container: '#c2000a'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffe16d'
  primary-fixed-dim: '#e9c400'
  on-primary-fixed: '#221b00'
  on-primary-fixed-variant: '#544600'
  secondary-fixed: '#dce1ff'
  secondary-fixed-dim: '#b6c4ff'
  on-secondary-fixed: '#001551'
  on-secondary-fixed-variant: '#0039b3'
  tertiary-fixed: '#ffdad5'
  tertiary-fixed-dim: '#ffb4aa'
  on-tertiary-fixed: '#410001'
  on-tertiary-fixed-variant: '#930005'
  background: '#fcf8f9'
  on-background: '#1b1b1c'
  surface-variant: '#e5e2e3'
typography:
  display-lg:
    fontFamily: Anton
    fontSize: 96px
    fontWeight: '400'
    lineHeight: 100px
    letterSpacing: 0.02em
  display-lg-mobile:
    fontFamily: Anton
    fontSize: 48px
    fontWeight: '400'
    lineHeight: 52px
  headline-md:
    fontFamily: Anton
    fontSize: 48px
    fontWeight: '400'
    lineHeight: 56px
  headline-md-mobile:
    fontFamily: Anton
    fontSize: 32px
    fontWeight: '400'
    lineHeight: 36px
  body-lg:
    fontFamily: Bricolage Grotesque
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
  body-sm:
    fontFamily: Bricolage Grotesque
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  label-bold:
    fontFamily: Space Grotesk
    fontSize: 14px
    fontWeight: '700'
    lineHeight: 20px
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 8px
  gutter-desktop: 32px
  margin-desktop: 64px
  gutter-mobile: 16px
  margin-mobile: 20px
  border-width: 4px
---

## Brand & Style

This design system is built for high-energy, competitive social gaming. The brand personality is **exuberant, loud, and decisive**, mirroring the quick-thinking nature of an early-morning quiz show. It is specifically optimized for school club environments where high visibility and immediate legibility are paramount.

The design style is **High-Contrast / Bold**, utilizing a "Neo-Brutalism Lite" approach. It features thick, high-contrast borders, solid shadows with no blur, and a vibrant color palette that cuts through environmental glare. The visual language is intentionally "unrefined" to lower the barrier to entry, making the app feel accessible and fun rather than overly precious or corporate.

## Colors

The palette is derived from classic "Primary" signals to ensure maximum clarity on projectors and mobile screens.

- **Primary (Electric Yellow):** Used for the main interactive surface and highlighted answers. It provides the highest energy and immediate focus.
- **Secondary (Stadium Blue):** Used for secondary actions and participant identifiers. It offers a strong contrast against the Primary Yellow.
- **Tertiary (Action Red):** Reserved for "Incorrect" states, timers, and high-urgency alerts.
- **Neutral (Ink Black):** Used for all borders, shadows, and body text. We avoid soft greys to maintain the high-impact aesthetic.
- **Background:** Pure white is used to ensure the UI "pops" when projected in semi-lit school rooms.

## Typography

Typography is treated as a graphic element. For the Japanese context, use **Zen Kaku Gothic Antique (Black)** or **M PLUS 1p (ExtraBold)** as the primary counterparts to the English fonts listed.

- **Headlines:** Use **Anton** for impact. It is a condensed, heavy sans-serif that allows for long question strings even at large sizes.
- **Body & Inputs:** **Bricolage Grotesque** adds a hint of quirky personality while remaining highly readable at size.
- **Metadata:** **Space Grotesk** is used for labels and technical data (timer, player counts) to provide a "functional" look.

All text should have a high-contrast relationship with its background. Avoid thin weights entirely.

## Layout & Spacing

The layout uses a **Fluid Grid** for mobile devices and a **Strict Fixed Grid** for projector views.

- **Projector View (Desktop):** A 12-column grid with wide gutters (32px). Content should be centered and maximized. Margin zones (64px) are kept clear to account for projector overscan or screen edges in classrooms.
- **Participant View (Mobile):** A 4-column grid with tight margins. Focus is on vertical stackability of large touch targets.
- **Rhythm:** All spacing is based on an 8px baseline. Use 16px for internal card padding and 32px for section separation.

## Elevation & Depth

This design system rejects blurred shadows and traditional Z-axis depth. Instead, it uses **Hard-Edge Displacement**:

- **Hard Shadows:** Elements use a solid Black (#1A1A1B) shadow offset by 4px or 8px (bottom-right). This creates a "sticker" or "comic book" feel.
- **Bold Borders:** Every interactive component must have a 4px solid Black border.
- **No Blurs:** Background blurs and soft gradients are strictly forbidden. Use flat color fills or 45-degree hatch patterns for "textured" areas.
- **Active State:** When an element is pressed, the shadow offset goes to 0px, visually "pushing" the element into the page.

## Shapes

The shape language is **Soft-Brutalist**. We use slight rounding to prevent the UI from feeling dangerously sharp or aggressive, maintaining the "fun" game atmosphere.

- **Primary Elements:** 0.25rem (4px) corner radius for most cards and buttons.
- **Large Containers:** 0.75rem (12px) for the main projector board containers.
- **Pills:** Used only for "Status" or "Category" tags to differentiate them from actionable buttons.

## Components

### Buttons
- **Primary:** Yellow background, 4px Black border, 4px Black hard shadow. Text is Anton, Uppercase.
- **Active State:** On tap, the shadow disappears and the button shifts 4px down and 4px right.
- **Size:** Minimum height on mobile is 64px to ensure "fat-finger" friendliness during fast gameplay.

### Cards (Answers & Questions)
- **Container:** White background, 4px Black border, 8px hard shadow.
- **Header:** Question text in Primary Yellow or Stadium Blue block at the top of the card.
- **Projector Scale:** Answer cards on the projector should be large enough to be read from the back of a 10-meter room.

### Input Fields
- **Style:** White background, 4px Black border, no shadow (until focused).
- **Focus State:** Gains the 4px Yellow hard shadow to indicate it is ready for typing.

### Game Timer
- **Visual:** A thick horizontal bar using Action Red. As time runs out, the bar doesn't just shrink; it pulses between Red and Yellow.

### Participant Chips
- **Style:** Small 4px rounded boxes with the participant's chosen color, featuring a 2px border.
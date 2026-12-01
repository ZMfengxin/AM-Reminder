# Product

## Register

product

## Users

Sedentary knowledge workers, software engineers, designers, and students using Windows desktops during work/study sessions and Android phones on the move. They work in long focus blocks and often lose track of time, skip breaks, or close intrusive apps outright.

## Product Purpose

AM提醒器 (AM Reminder) helps users build sustainable focus-and-recovery rhythms without breaking their flow. It pairs an unobtrusive Apple-widget-inspired interface with reliable break enforcement—tray persistence, floating mini widget, gentle break overlay, idle/lock awareness, and accurate Android background scheduling—so users actually stand up, rest their eyes, and track daily focus consistency.

## Brand Personality

- **Quiet precision**: Crisp tabular typography, restrained surfaces, zero clutter or noise.
- **Native craft**: Feels like a first-party macOS/iOS desktop widget—calm, proportional, effortless.
- **Respectful persistence**: Gentle yet dependable reminders with smart DND, idle pause, and snooze controls instead of nagware.

## Anti-references

- Legacy v1.2 clunky template UI (generic Tailwind card stacks, dashed placeholder boxes, fake guest-mode badges, forced legal disclaimer popups).
- Decorative "bilingual quote cards" or irrelevant motivational filler that adds visual noise.
- Loud neon SaaS gradients, gratuitous frosted-glass blur, or bloated modal dialogs for routine controls.

## Design Principles

1. **Glanceable first**: Primary timer state, remaining time, and next action must be legible within 1 second—whether in the full window, floating mini widget, or break overlay.
2. **State-driven calm**: Neutral surfaces carry 90%+ of the screen; semantic color appears strictly to signal focus, rest, pause/DND, or destructive actions.
3. **Truthful timekeeping**: All timers compute elapsed/remaining time from monotonic wall-clock timestamps (`Date.now()`), never fragile counter decrements.
4. **Desktop-native ergonomics**: System tray residence, floating mini widget, screen-lock/idle detection, and break overlays behave like a real desktop utility.
5. **Cross-platform honesty**: Desktop-only controls stay hidden on Android; mobile background notifications and safe-area layouts are treated as first-class citizens.

## Accessibility & Inclusion

- Target WCAG AA contrast (`>= 4.5:1` for body/muted text, `>= 3:1` for large numerals and UI boundaries; `>= 7:1` for primary reading text).
- Full keyboard navigation (`Space` play/pause, `R` reset, `S` skip, `Esc` close/dismiss) with clear focus-visible rings.
- Respect `prefers-reduced-motion: reduce` across all transitions and ring animations.
- Support both Light and Dark themes (plus Follow System).

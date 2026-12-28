# Backlog

Things we've decided not to do in V1. Roughly in the order we'd pick them up.

## Accounts and reminders
- **Sign in with Apple.** Needs an Apple Developer account ($99 a year). Add it when we ship to the App Store, or earlier if iPhone users ask.
- **Email reminders.** Pick a provider (Resend or SendGrid), keep the key in Secret Manager, add an unsubscribe link to every email. Same backoff as push.
- **Text message reminders.** Needs an SMS provider and number verification.
- **Sign-in emails from WCS Trainer.** Sign-in and email-change emails say "Davids Stuff" and come from noreply@claude-code-484803.firebaseapp.com. Set the project's public-facing name to "WCS Trainer" (Firebase console > Project settings > General), set the sender name in Authentication > Templates, and use "Customize domain" so they come from noreply@trainwcs.com (needs the DNS records Firebase lists, added in Squarespace). Consider moving the templates into Terraform (`google_identity_platform_config`) so they don't drift.

## Content and people
- **Real names** for the coaches, the local dance and the townspeople, with each person's or organizer's permission. A data change in `scripts/seed/`.
- **Pick your studio dance move.** Let each dancer choose the move their sprite does in their studio (and on their dance card), from a small set of moves.
- **More regions by train.** The Metro station is off the map for now; the fog out at sea says "More regions coming soon". When other regions open, bring the station back and let dancers ride the train to them.
- **Learn WCS for existing dancers.** Offer the four Learn WCS circuits on Train to dancers who joined before the question was asked (or said "I already dance").
- **A realistic left side pass** (and other patterns) in the side-view animation. The first storyboard on the canvas isn't realistic yet.

## Training
- **Delete from the library.** Library rows can be edited but not removed there (the content view's Save toggle removes an item); add a Remove on the edit screens.
- **Custom drill animations.** Let people make an animation for a drill: their dancer (or a pair) doing the move, step by step on the counts, shown in the drill player instead of text alone. Likely a simple pose-per-count editor built on the existing sprite poses, saved with the drill item.

## Platform
- **Separate dev and prod GCP projects** once real users are on the app.
- **Store builds** with Capacitor: Google Play first, then the App Store.

## After V1 (from PLAN.md)
- Competition results from SwingDancer (need to check they allow it) and competitive progress over time.
- Real event calendar, travel to other regions, location-based seasonal events.
- Money, a shop, outfits and studio upgrades.
- Routines and choreography with your sprite, DJ mini-game.

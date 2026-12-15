// WS-LAUNCH: /privacy and /terms in plain, cozy words. This is stand-in text
// for a lawyer to review before launch; the banner on each page says so.
import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Screen } from '../../ui/Screen.tsx'
import '../block/block.css'

const UPDATED = 'December 2026'

function LegalPage({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  const navigate = useNavigate()
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate('/'))
  return (
    <Screen name={name} title={title} action={<button type="button" className="btn" onClick={back}>Back</button>}>
      <p className="lx-standin" data-testid="standin">
        Stand-in text, waiting for a lawyer’s review. It says what the app does today, in plain words.
      </p>
      <article className="lx-prose">{children}</article>
      <p className="muted">Last updated {UPDATED}.</p>
      <div className="lx-links">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/settings">Settings</Link>
      </div>
    </Screen>
  )
}

export function Privacy() {
  return (
    <LegalPage name="privacy" title="Privacy">
      <p>8 Bit WCS is a small, friendly place to practise West Coast Swing. We keep as little about you as we can, and here is all of it.</p>

      <h2>Where you are</h2>
      <ul>
        <li><b>We never store exact coordinates.</b> Not on our servers, not in our database.</li>
        <li>When you tap <i>I’m here</i> at a dance, your phone sends its location once so we can check you’re at the venue. We keep only that you checked in, and it clears itself after the night.</li>
        <li>When you turn on <i>Share my studio nearby</i>, we keep an area about 1 km wide (never the spot), and only for <b>3 hours</b>. Then it’s deleted automatically and sharing turns off.</li>
        <li>We only ask for your location on those taps, never in the background.</li>
      </ul>

      <h2>What other people can see</h2>
      <ul>
        <li><b>Anyone with your link:</b> your dancer name and handle, your pixel dancer, your catchphrase, your studio room, and how many things are in your studio.</li>
        <li><b>Anyone signed in:</b> things you share as <i>Public</i>, and your name, dancer and training days on the leaderboards.</li>
        <li><b>Your friends only:</b> things you share as <i>Friends</i>, your studio, and whether you checked in tonight.</li>
        <li>Your email, your reminder settings and who you blocked are only ever visible to you.</li>
      </ul>

      <h2>What we keep to make it work</h2>
      <ul>
        <li>Your sign-in (Google or an email link), so you can come back to your dancer.</li>
        <li>What you add: videos, songs, notes, circuits and your library.</li>
        <li>Your training minutes and days, for your progress and the boards. Nothing ever decays or runs out.</li>
        <li>A push token, only if you turn reminders on.</li>
      </ul>

      <h2>Analytics</h2>
      <p>
        To make the app better we record what happens in it (which screens open, which buttons are tapped). These records are
        pseudonymous: they’re tied to a random id, not your name or email, and we never record what you type, only how long it is.
      </p>

      <h2>Reports and blocks</h2>
      <p>If you report something, a small team of moderators sees the report and what it points at. If you block someone, they aren’t told.</p>

      <h2>Deleting your account</h2>
      <p>
        Go to Settings → Delete my account. It removes your dancer, studio, everything you shared,
        your library, training days, friendships and sign-in straight away. Reports you sent stay with the moderators.
      </p>
      <Link to="/settings/delete" className="btn btn-block">Delete my account</Link>

      <h2>Questions</h2>
      <p>Ask the organisers at your dance, or use the Report button anywhere in the app.</p>
    </LegalPage>
  )
}

export function Terms() {
  return (
    <LegalPage name="terms" title="Terms">
      <p>A few house rules, so everyone has a good time.</p>

      <h2>Be kind</h2>
      <ul>
        <li>No harassment, hate or anything that makes the floor feel unsafe.</li>
        <li>Only add people you’ve actually met, and respect a no.</li>
        <li>You need to be 13 or older to make a dancer.</li>
      </ul>

      <h2>Your stuff is yours</h2>
      <ul>
        <li>What you share stays yours. You let us show it to the people you chose (friends or everyone) so the app can work.</li>
        <li>Share links to videos and songs rather than copies, and only share what you’re allowed to.</li>
      </ul>

      <h2>Keeping it cozy</h2>
      <ul>
        <li>Anyone can report something or block someone. Our moderators may hide things that break these rules.</li>
        <li>We may pause accounts that keep breaking them.</li>
      </ul>

      <h2>The small print</h2>
      <ul>
        <li>The app is free and offered as it is. We do our best to keep it running and your data safe.</li>
        <li>Practise safely: warm up, and listen to your body. Drills are suggestions, never orders.</li>
        <li>If these terms change, we’ll say so in the app.</li>
      </ul>
      <Link to="/privacy" className="btn btn-block">Read the privacy page</Link>
    </LegalPage>
  )
}

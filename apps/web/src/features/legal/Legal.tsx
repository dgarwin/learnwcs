// /privacy and /terms. Adapted from the Basecamp open-source policies
// (CC BY 4.0, https://github.com/basecamp/policies), rewritten to say what
// 8 Bit WCS actually does. If the app changes what it collects, change this.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Screen } from '../../ui/Screen.tsx'
import '../block/block.css'

const UPDATED = 'December 26, 2026'
/** Who runs the app and where to write. Change both before launch if they differ. */
export const OPERATOR = '8 Bit WCS'
export const CONTACT = 'privacy@8bitwcs.com'

const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>

function LegalPage({ name, title, children }: { name: string; title: string; children: ReactNode }) {
  return (
    <Screen name={name} title={title} back="/">
      <p className="muted">Last updated {UPDATED}</p>
      <article className="lx-prose">{children}</article>
      <p className="muted lx-attribution" data-testid="legal-attribution">
        Adapted from the <a href="https://github.com/basecamp/policies">Basecamp open-source policies</a> /{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      </p>
    </Screen>
  )
}

export function Privacy() {
  return (
    <LegalPage name="privacy" title="Privacy">
      <p>
        This policy says what data {OPERATOR} (“we”, “us”) collects and why, how it’s handled, and your rights over it.
        It covers the 8 Bit WCS app and website at 8bitwcs.com. <b>We never sell your data, and we don’t show ads.</b>
      </p>

      <h2>What we collect and why</h2>
      <p>Our guiding principle is to collect only what we need to run the app. In practice:</p>

      <h3>Identity and access</h3>
      <p>
        When you make a dancer, you get an account straight away without giving us anything. Signing in is optional. If you don’t
        sign in, your account is a random id kept on this device, and we have no email or other contact details for you. If you
        sign in, with Google or an email link, we keep your email address and sign-in id so you can come back on any phone. Either
        way, we keep the dancer name and handle you choose. We use your email only for signing in. We don’t send newsletters or
        marketing.
      </p>

      <h3>Your dancer, studio and what you share</h3>
      <p>
        We store what you make and add: your pixel dancer, catchphrase, studio, and the videos, songs, playlists, notes, drills and
        collections you share or save to your library, with their tags. Links to videos and songs are stored as links. We keep this
        while your account exists.
      </p>

      <h3>Friends, pokes and check-ins</h3>
      <p>
        We keep who you’re friends with and how you met (for example, by scanning a code), the pokes you send and receive, the
        events you’ve added, and your check-ins (“I’m here” or “dancing from home”). Check-ins clear themselves after the night.
      </p>

      <h3>Training</h3>
      <p>
        We keep your training sessions (when, how long, what you practised) and the drills and collections in your library. From those we work out your training days and drills for your calendar and the leaderboards.
      </p>

      <h3>Location</h3>
      <ul>
        <li><b>We never store exact coordinates.</b> Not on our servers, not in our database.</li>
        <li>
          When you tap <i>I’m here</i> at a dance, your phone sends its location once so we can check you’re at the venue. We keep
          only that you checked in.
        </li>
        <li>
          When you turn on <i>Share my studio nearby</i>, we keep an area about 1 km wide (never the spot), and only for{' '}
          <b>3 hours</b>. Then it’s deleted automatically and sharing turns off.
        </li>
        <li>
          When you set a location (Settings › Location, or <i>Use my location</i> on the Friends map), we keep an area about 40 km wide
          (never the spot) until you remove it. Only you can see it; it puts you on the Local board of people within 100 miles
          who also set one, and puts the nearest dance on your map. The app names the area (“Newark, NJ”) itself, from place names by
          GeoNames (geonames.org, CC BY 4.0): it isn’t sent anywhere to be looked up.
        </li>
        <li>We only ask for your location when you tap one of those, never in the background.</li>
      </ul>

      <h3>Notifications</h3>
      <p>
        If you turn reminders on, we keep a push token for your device and your reminder settings. Reminders point at something new
        in your world, come less and less often, and stop on their own. Turn them off any time in Settings.
      </p>

      <h3>Product analytics and feedback</h3>
      <p>
        To learn what helps people get started, we record a few steps in the app (for example, “made a dancer”, “first visit to a
        studio”, “came back a week later”) and which kind of link brought you in. To learn how the app is used, we also record
        when you open it, which screen you’re on (by name, like “Practice”), when you start and finish practice (how long, how many
        drills), how you rate a drill, and when you save a drill or collection, add a friend or share a link. These records are
        pseudonymous: they’re tied to your random account id, not your name or email, and never include your location or anything
        you type. We keep them for about 13 months. If you answer the one-question feedback prompt, we keep your answer and any
        note you add.
      </p>

      <h3>Anti-bot checks</h3>
      <p>
        We use Google’s reCAPTCHA Enterprise through Firebase App Check to make sure requests come from the real app, not
        automated programs. It looks at signals from your browser and device and gives us a score; we don’t see the signals.
      </p>

      <h3>Cookies and storage on your device</h3>
      <p>
        We don’t use advertising or tracking cookies. The app stores a few things on your device so it works: your sign-in, a draft of
        your dancer while you make it, and small preferences (like a card you dismissed). The app works offline using your browser’s
        storage. Clearing your browser data signs you out on that device. If you never signed in, it also loses your dancer for
        good: there’s no sign-in to bring it back.
      </p>

      <h3>Reports and correspondence</h3>
      <p>
        When you report something, we keep the report, who sent it, and what it points at, so moderators can review it. When you
        email us, we keep the correspondence so we have the history if you write again.
      </p>

      <h3>Device permissions</h3>
      <p>
        The app asks before using your camera (to scan codes), your location (only on the taps above) or notifications. Saying no
        is always fine. The rest of the app keeps working, though some features won’t.
      </p>

      <h2>What other people can see</h2>
      <ul>
        <li>
          <b>Anyone with your link:</b> your dancer name and handle, your pixel dancer, your catchphrase, your studio room, and how many
          things are in your studio.
        </li>
        <li><b>Anyone signed in:</b> things you share as <i>Public</i>, and your name, dancer and training days on the leaderboards.</li>
        <li><b>Your friends:</b> things you share as <i>Friends</i>, your studio, whether you checked in tonight, and, only if you turn on <i>Share my practice history</i> in Settings, how your drills felt and when.</li>
        <li><b>Only you:</b> your email, your reminder settings, your library, who you blocked, and your practice history unless you share it.</li>
      </ul>

      <h2>When we access or disclose your information</h2>
      <ul>
        <li>
          <b>To run the app.</b> We use Google Cloud and Firebase (Google LLC) to host the app and store data, sign you in, send
          notifications and keep analytics, and Google reCAPTCHA for anti-bot checks. They process data for us under their data
          processing terms.
        </li>
        <li>
          <b>When you view shared media.</b> A drill’s link is shown from the site it is on: videos and songs in that site’s own
          player (for example YouTube, Instagram, TikTok, Vimeo, Google Drive or Spotify), and photos and files straight from
          where they are stored. When it loads or plays, that site receives information such as your IP address, under its own
          privacy policy.
        </li>
        <li>
          <b>When you import drills from a Google Sheets link.</b> Your phone fetches that sheet from Google, which receives
          information such as your IP address. What you paste or pick from a file stays on your phone until you import it.
        </li>
        <li><b>To share what you choose to share,</b> with the people you chose, as described above.</li>
        <li>
          <b>To keep the app safe.</b> Moderators see reports and what they point at. We look at an account only to investigate
          abuse, or with your permission to fix a problem you asked us about.
        </li>
        <li>
          <b>Aggregated data.</b> We may share totals that identify no one, like how many dancers trained this month.
        </li>
        <li>
          <b>When required by law.</b> We disclose data only when compelled by valid legal process, and we’ll tell you first unless
          we’re not allowed to.
        </li>
        <li>
          <b>If the app changes hands.</b> If 8 Bit WCS is ever transferred to someone else, we’ll tell you before your information
          moves or a different policy applies.
        </li>
      </ul>

      <h2>Your rights</h2>
      <p>Wherever you live, you can:</p>
      <ul>
        <li><b>Know and access</b> what we hold about you and how it’s used. This page lists it.</li>
        <li><b>Correct</b> it. Most of it you can edit in the app.</li>
        <li><b>Erase</b> it: delete your account in the app any time (below).</li>
        <li><b>Take it with you:</b> ask us for a copy of your data.</li>
        <li><b>Object to or restrict</b> how we use it, and <b>complain</b> to your data protection authority.</li>
        <li><b>Not be treated differently</b> for using any of these rights.</li>
      </ul>
      <p>
        Write to <Mail /> for anything you can’t do in the app. We may need to check it’s really you first, for example by asking you
        to write from the email you sign in with.
      </p>

      <h2>Children</h2>
      <p>
        You need to be 13 or older to make a dancer. If you believe a child under 13 has an account, write to <Mail /> and we’ll
        delete it.
      </p>

      <h2>How we secure your data</h2>
      <p>
        Everything travels over encrypted connections (TLS), and Google encrypts the data where it’s stored. Database rules mean
        each person can only read and change what they’re allowed to, and no service gets more access than it needs.
      </p>

      <h2>Deleting your account and data retention</h2>
      <p>
        Go to Settings → Delete my account. It removes your dancer, studio, everything you shared, your library, training days,
        friendships and sign-in from our live database straight away. Reports you sent stay with the moderators.
        Analytics records stay under your random id, which no longer leads to you once your account is gone.
      </p>
      <p>
        If you never signed in, we delete your account the same way, automatically, after <b>7 days</b> without you opening the
        app. Sign in (Settings › Save your progress) to keep it.
      </p>
      <p>
        Otherwise we keep your information while your account exists, and only as long as we need it for the purposes above or
        to meet legal obligations.
      </p>

      <h2>Where your data lives</h2>
      <p>
        The app runs on Google Cloud in the United States. If you use it from elsewhere, including the EU or UK, your information
        is transferred to and stored in the United States. Google provides Standard Contractual Clauses for these transfers.
      </p>

      <h2>Changes and questions</h2>
      <p>
        If we change this policy in a way that matters, we’ll update the date at the top and tell you in the app. Questions or
        concerns? Write to <Mail />.
      </p>
    </LegalPage>
  )
}

export function Terms() {
  return (
    <LegalPage name="terms" title="Terms">
      <p>
        When you use 8 Bit WCS, you agree to these Terms of Service (“Terms”). If you break them, we may, at our discretion, suspend
        or close your account. We may update these Terms; if the changes matter, we’ll update the date at the top and tell you in
        the app.
      </p>

      <h2>Definitions</h2>
      <p>
        “We”, “us” and “our” mean {OPERATOR}. The “Service” means the 8 Bit WCS app and website at 8bitwcs.com. “You” means the
        person using the Service.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You need to be 13 or older to make a dancer.</li>
        <li>One account per person. Accounts must belong to a human; ones made by bots or automated methods aren’t allowed.</li>
        <li>You’re responsible for keeping your sign-in (your Google account or email) secure, and for what happens on your account.</li>
        <li>
          Signing in is optional. A dancer you haven’t signed in with lives only on your device: we can’t recover it if you lose the
          device or clear its data, and it’s deleted after 7 days without opening the app (see the Privacy Policy).
        </li>
        <li>You’re responsible for what you post and share.</li>
      </ul>

      <h2>House rules</h2>
      <p>8 Bit WCS is for meeting dancers in real life. To keep it cozy, don’t:</p>
      <ul>
        <li>harass, threaten, bully or demean anyone, or post hateful or sexual content;</li>
        <li>add people you haven’t met, keep contacting someone who said no, or use check-ins or nearby to follow someone;</li>
        <li>pretend to be someone else, or post anything that isn’t yours to share;</li>
        <li>spam, scrape, overload, or try to break into the Service or other people’s accounts.</li>
      </ul>
      <p>
        Anyone can report something or block someone. We don’t pre-screen content, but we may remove anything, or suspend accounts,
        that break these rules.
      </p>

      <h2>It’s free</h2>
      <p>The Service is free. We don’t ask for payment details and we don’t sell your data.</p>

      <h2>Closing your account</h2>
      <ul>
        <li>You can delete your account any time in Settings → Delete my account. What happens next is in the Privacy Policy.</li>
        <li>
          We may suspend or close accounts and refuse service to anyone, for any reason, at any time. We’ll try to tell you why
          unless that would put someone at risk.
        </li>
      </ul>

      <h2>Changes to the Service</h2>
      <p>
        We may change, pause or stop any part of the Service, temporarily or for good, with or without notice. If we ever shut the
        Service down, we’ll give you notice in the app where we can.
      </p>

      <h2>Uptime, security and privacy</h2>
      <ul>
        <li>
          You use the Service at your own risk. We provide it “as is” and “as available”. We do our best to keep it running and your
          data safe, but we don’t promise it will always be available or free of errors.
        </li>
        <li>We use Google Cloud and Firebase to run the Service.</li>
      </ul>
      <p>
        We process your data as described in our <Link to="/privacy">Privacy Policy</Link> and for no other purpose. We look at an
        account only to investigate abuse, to fix a problem you asked us about, or when required by law.
      </p>

      <h2>Your content</h2>
      <ul>
        <li>
          What you share stays yours. You give us a limited license to store it and show it to the people you chose, only so the
          Service can work.
        </li>
        <li>
          Share links to videos and songs rather than copies, and only share what you’re allowed to. Shared media plays in its
          provider’s player under that provider’s terms. To report something that infringes your copyright, write to us.
        </li>
        <li>
          The 8 Bit WCS name, pixel art and design belong to us or our licensors. Please ask before using them.
        </li>
      </ul>

      <h2>Dance safely</h2>
      <p>
        Dancing is physical. Warm up, listen to your body, and stop if something hurts. Drills and collections are suggestions, not
        instruction or medical advice, and you practise them at your own risk. Events listed in the app are run by their organisers,
        not by us.
      </p>

      <h2>Liability</h2>
      <p>
        To the extent the law allows, we’re not liable to you or anyone else for damages of any kind that come from using the
        Service, from not being able to use it or reach your data, from unauthorized access to your account or data, or from what
        other people do on or off the Service.
      </p>

      <h2>Questions</h2>
      <p>
        Questions about these Terms? Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>
    </LegalPage>
  )
}

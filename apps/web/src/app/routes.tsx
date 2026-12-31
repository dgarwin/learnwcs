// Every route in TECH_DESIGN.md section 5. Routes in a tabbed area sit under
// TabLayout and name their tab in `handle`; the rest are full-screen.
import { createBrowserRouter, createMemoryRouter, Navigate, type RouteObject } from 'react-router'
import { Home } from '../features/home/Home.tsx'
import { KeepQuery } from './KeepQuery.tsx'
import { Library } from '../features/library/Library.tsx'
import { LeaderboardFull, Leaderboards, RanksIndex } from '../features/ranks/Ranks.tsx'
import { Reminders } from '../features/reminders/Reminders.tsx'
import { EventAdded } from '../features/social/EventAdded.tsx'
import { EventScreen } from '../features/social/EventScreen.tsx'
import { FindOthers } from '../features/social/FindOthers.tsx'
import { StudioScreen } from '../features/studio/StudioScreen.tsx'
import { Train } from '../features/training/Train.tsx'
import { BareLayout, TabLayout, type RouteHandle } from './Layouts.tsx'
import { NotFound } from './NotFound.tsx'
import { RouteError } from './RouteError.tsx'

const tab = (t: RouteHandle['tab']): RouteHandle => ({ tab: t })
const members = (t: RouteHandle['tab']): RouteHandle => ({ tab: t, members: true })

// WS-ONBOARD: the landing and onboarding screens, one lazy chunk.
const onboarding = (name: 'Landing' | 'Start' | 'LogIn') => () =>
  import('../features/onboarding/index.ts').then((m) => ({ Component: m[name] }))

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteError />,
    children: [
      {
        element: <TabLayout />,
        children: [
          { index: true, element: <Home /> },
          { path: 'friends', lazy: () => import('../features/map/MapScreen.tsx').then((m) => ({ Component: m.MapScreen })), handle: members('friends') },
          // The map was renamed Friends: old links (and notifications) still land there.
          { path: 'map', element: <KeepQuery to="/friends" /> },
          { path: 'find', element: <FindOthers />, handle: members('friends') },
          { path: 's/:uid', element: <StudioScreen />, handle: tab('friends') },
          { path: 'e/:eventId', element: <EventScreen />, handle: tab('friends') },
          { path: 'train', element: <Train />, handle: members('train') },
          { path: 'library', element: <Library />, handle: members('library') },
          { path: 'discover', lazy: () => import('../features/discover/Discover.tsx').then((m) => ({ Component: m.Discover })), handle: members('discover') },
          { path: 'ranks', element: <RanksIndex />, handle: members('history') },
          { path: 'ranks/me', element: <Navigate to="/ranks" replace />, handle: members('history') },
          { path: 'leaderboards', element: <Leaderboards />, handle: members('history') },
          { path: 'leaderboards/:board', element: <LeaderboardFull />, handle: members('history') },
          { path: 'ranks/log', lazy: () => import('../features/ranks/PracticeLog.tsx').then((m) => ({ Component: m.PracticeLog })), handle: members('history') },
          // WS-LAUNCH: settings (a tab), loaded on demand; its inner pages are full-screen.
          { path: 'settings', lazy: () => import('../features/settings/Settings.tsx').then((m) => ({ Component: m.Settings })), handle: members('settings') },
        ],
      },
      {
        element: <BareLayout />,
        children: [
          // WS-ONBOARD: S1–S8 and S13, loaded on demand (the QR code and scanner libraries stay off the first load).
          { path: 'u/:handle', lazy: onboarding('Landing') },
          { path: 'start', lazy: onboarding('Start') },
          { path: 'login', lazy: onboarding('LogIn') },
          { path: 'start/:step', lazy: onboarding('Start') },
          { path: 'scan', lazy: () => import('../features/scan/Scan.tsx').then((m) => ({ Component: m.Scan })) },
          { path: 'e/code/:code', element: <EventAdded /> },
          // WS-TRAIN: choosing what to practice, the drill player (S16–S18) and the circuit editor (S21), loaded on demand.
          { path: 'train/practice', lazy: () => import('../features/training/Practice.tsx').then((m) => ({ Component: m.Practice })) },
          { path: 'train/smart', lazy: () => import('../features/training/SmartTraining.tsx').then((m) => ({ Component: m.SmartTraining })) },
          { path: 'train/play', lazy: () => import('../features/training/DrillPlay.tsx').then((m) => ({ Component: m.DrillPlay })) },
          { path: 'friends/search', lazy: () => import('../features/map/MapSearch.tsx').then((m) => ({ Component: m.MapSearch })) },
          { path: 'map/search', element: <KeepQuery to="/friends/search" /> },
          // WS-STUDIO: S20 add/edit content and the S7 content view, loaded on demand.
          { path: 'library/import', lazy: () => import('../features/import/ImportDrills.tsx').then((m) => ({ Component: m.ImportDrills })) },
          { path: 'library/playlist', lazy: () => import('../features/library/AddPlaylist.tsx').then((m) => ({ Component: m.AddPlaylist })) },
          { path: 'library/add', lazy: () => import('../features/library/AddContent.tsx').then((m) => ({ Component: m.AddContent })) },
          { path: 'c/:itemId', lazy: () => import('../features/content/ContentView.tsx').then((m) => ({ Component: m.ContentView })) },
          { path: 'circuits/new', lazy: () => import('../features/training/CircuitNew.tsx').then((m) => ({ Component: m.CircuitNew })) },
          // A shared drill or collection: opens for anyone, signed in or not.
          { path: 'shared/:shareId', lazy: () => import('../features/shared/SharedView.tsx').then((m) => ({ Component: m.SharedView })) },
          { path: 'circuits/:circuitId', lazy: () => import('../features/training/CircuitView.tsx').then((m) => ({ Component: m.CircuitView })) },
          // WS-RANKS: S24 share board, loaded on demand.
          { path: 'share/board', lazy: () => import('../features/ranks/ShareBoard.tsx').then((m) => ({ Component: m.ShareBoard })) },
          { path: 'share/:kind', lazy: () => import('../features/share/Share.tsx').then((m) => ({ Component: m.Share })) },
          // Share a drill or a collection: its picture, Share and Save image. Sharing your own makes it public.
          { path: 'share/:kind/:id', lazy: () => import('../features/share/ShareThing.tsx').then((m) => ({ Component: m.ShareThing })) },
          { path: 'settings/reminders', element: <Reminders /> },
          // WS-LAUNCH: settings, blocked list, account, legal pages and moderation, loaded on demand.
          { path: 'settings/blocked', lazy: () => import('../features/block/Blocked.tsx').then((m) => ({ Component: m.Blocked })) },
          { path: 'settings/location', lazy: () => import('../features/settings/Location.tsx').then((m) => ({ Component: m.Location })) },
          { path: 'settings/smart', lazy: () => import('../features/settings/SmartSettings.tsx').then((m) => ({ Component: m.SmartSettings })) },
          { path: 'settings/ai', lazy: () => import('../features/settings/ConnectAI.tsx').then((m) => ({ Component: m.ConnectAI })) },
          { path: 'settings/bug', lazy: () => import('../features/bugs/ReportBug.tsx').then((m) => ({ Component: m.ReportBug })) },
          // A dancer kept only on this phone signs in to keep it (the same account, linked).
          { path: 'settings/save', lazy: () => import('../features/settings/SaveProgress.tsx').then((m) => ({ Component: m.SaveProgress })) },
          { path: 'settings/email', lazy: () => import('../features/settings/ChangeEmail.tsx').then((m) => ({ Component: m.ChangeEmail })) },
          { path: 'settings/delete', lazy: () => import('../features/settings/DeleteAccount.tsx').then((m) => ({ Component: m.DeleteAccount })) },
          { path: 'privacy', lazy: () => import('../features/legal/Legal.tsx').then((m) => ({ Component: m.Privacy })) },
          { path: 'terms', lazy: () => import('../features/legal/Legal.tsx').then((m) => ({ Component: m.Terms })) },
          { path: 'admin', lazy: () => import('../features/admin/AdminHome.tsx').then((m) => ({ Component: m.AdminHome })) },
          { path: 'admin/events', lazy: () => import('../features/admin/AdminEvents.tsx').then((m) => ({ Component: m.AdminEvents })) },
          { path: 'admin/people', lazy: () => import('../features/admin/AdminPeople.tsx').then((m) => ({ Component: m.AdminPeople })) },
          { path: 'admin/reports', lazy: () => import('../features/admin/AdminReports.tsx').then((m) => ({ Component: m.AdminReports })) },
          { path: 'admin/bugs', lazy: () => import('../features/admin/AdminBugs.tsx').then((m) => ({ Component: m.AdminBugs })) },
        ],
      },
      { path: 'dev/pixel', lazy: () => import('../features/dev/DevPixel.tsx').then((m) => ({ Component: m.DevPixel })) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)

/** For tests: the same routes in memory, starting at `path`. */
export const createTestRouter = (path = '/') => createMemoryRouter(routes, { initialEntries: [path] })

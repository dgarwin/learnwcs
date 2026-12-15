// Every route in TECH_DESIGN.md section 5. Routes in a tabbed area sit under
// TabLayout and name their tab in `handle`; the rest are full-screen.
import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router'
import { Home } from '../features/home/Home.tsx'
import { Library } from '../features/library/Library.tsx'
import { Landing } from '../features/onboarding/Landing.tsx'
import { Start } from '../features/onboarding/Start.tsx'
import { Ranks } from '../features/ranks/Ranks.tsx'
import { RanksMe } from '../features/ranks/RanksMe.tsx'
import { Reminders } from '../features/reminders/Reminders.tsx'
import { Share } from '../features/share/Share.tsx'
import { EventAdded } from '../features/social/EventAdded.tsx'
import { EventScreen } from '../features/social/EventScreen.tsx'
import { FindOthers } from '../features/social/FindOthers.tsx'
import { Scan } from '../features/social/Scan.tsx'
import { StudioScreen } from '../features/studio/StudioScreen.tsx'
import { Train } from '../features/training/Train.tsx'
import { BareLayout, TabLayout, type RouteHandle } from './Layouts.tsx'
import { NotFound } from './NotFound.tsx'
import { RouteError } from './RouteError.tsx'

const tab = (t: RouteHandle['tab']): RouteHandle => ({ tab: t })

export const routes: RouteObject[] = [
  {
    path: '/',
    errorElement: <RouteError />,
    children: [
      {
        element: <TabLayout />,
        children: [
          { index: true, element: <Home />, handle: tab('home') },
          { path: 'map', lazy: () => import('../features/map/MapScreen.tsx').then((m) => ({ Component: m.MapScreen })), handle: tab('map') },
          { path: 'find', element: <FindOthers />, handle: tab('map') },
          { path: 's/:uid', element: <StudioScreen />, handle: tab('map') },
          { path: 'e/:eventId', element: <EventScreen />, handle: tab('map') },
          { path: 'train', element: <Train />, handle: tab('train') },
          { path: 'library', element: <Library />, handle: tab('train') },
          { path: 'ranks', element: <Ranks />, handle: tab('ranks') },
          { path: 'ranks/me', element: <RanksMe />, handle: tab('ranks') },
        ],
      },
      {
        element: <BareLayout />,
        children: [
          { path: 'u/:handle', element: <Landing /> },
          { path: 'start', element: <Start /> },
          { path: 'start/:step', element: <Start /> },
          { path: 'scan', element: <Scan /> },
          { path: 'e/code/:code', element: <EventAdded /> },
          // WS-TRAIN: the drill player (S16–S18) and the circuit builder (S21), loaded on demand.
          { path: 'train/play', lazy: () => import('../features/training/DrillPlay.tsx').then((m) => ({ Component: m.DrillPlay })) },
          { path: 'map/search', lazy: () => import('../features/map/MapSearch.tsx').then((m) => ({ Component: m.MapSearch })) },
          // WS-STUDIO: S20 add/edit content and the S7 content view, loaded on demand.
          { path: 'library/add', lazy: () => import('../features/library/AddContent.tsx').then((m) => ({ Component: m.AddContent })) },
          { path: 'c/:itemId', lazy: () => import('../features/content/ContentView.tsx').then((m) => ({ Component: m.ContentView })) },
          { path: 'circuits/new', lazy: () => import('../features/training/CircuitNew.tsx').then((m) => ({ Component: m.CircuitNew })) },
          // WS-RANKS: S24 share board, loaded on demand.
          { path: 'share/board', lazy: () => import('../features/ranks/ShareBoard.tsx').then((m) => ({ Component: m.ShareBoard })) },
          { path: 'share/:kind', element: <Share /> },
          { path: 'settings/reminders', element: <Reminders /> },
        ],
      },
      { path: 'dev/pixel', lazy: () => import('../features/dev/DevPixel.tsx').then((m) => ({ Component: m.DevPixel })) },
      { path: 'dev/media', lazy: () => import('../features/dev/media/DevMedia.tsx').then((m) => ({ Component: m.DevMedia })) },
      { path: '*', element: <NotFound /> },
    ],
  },
]

export const createAppRouter = () => createBrowserRouter(routes)

/** For tests: the same routes in memory, starting at `path`. */
export const createTestRouter = (path = '/') => createMemoryRouter(routes, { initialEntries: [path] })

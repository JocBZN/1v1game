import { useCallback, useEffect, useState } from 'react';
import { prefetchHeavyModes } from './modes/registry';
import { api, ApiError, clearToken, getToken, setToken, type Me } from './lib/api';
import { closeSocket } from './lib/socket';
import { DuelProvider, useDuel } from './state/duel';
import { AuthScreen } from './screens/AuthScreen';
import { HomeScreen } from './screens/HomeScreen';
import { SearchingScreen } from './screens/SearchingScreen';
import { FoundScreen, IntroScreen } from './screens/IntroScreen';
import { RoundScreen } from './screens/RoundScreen';
import { RoundEndScreen } from './screens/RoundEndScreen';
import { ResultScreen } from './screens/ResultScreen';
import { LeaderboardScreen } from './screens/LeaderboardScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { FriendScreen, RoomScreen } from './screens/FriendScreen';
import { SelectGameScreen } from './screens/SelectGameScreen';
import { PremiumScreen } from './screens/PremiumScreen';
import { DailyScreen } from './screens/DailyScreen';
import { ChallengeScreen } from './screens/ChallengeScreen';
import { useDaily } from './lib/daily';
import { LimitSheet } from './components/LimitSheet';
import { RewardGate, nextFriendGameNeedsAd } from './components/RewardGate';
import { interstitial, warmUpAds } from './lib/h5ads';
import { AdBlockGate } from './components/AdBlockGate';
import { useAdBlock } from './lib/adblock';
import { useConfig } from './lib/config';
import { BanSheet } from './components/BanSheet';
import { ConsentBanner } from './components/ConsentBanner';
import { pageview, track, identifyUser, resetUser } from './lib/analytics';
import { play } from './lib/sound';
import { getBackground } from '../../server/src/premium';

export type Route = 'home' | 'leaderboard' | 'profile' | 'signup' | 'login' | 'friend' | 'games' | 'premium' | 'daily';

const HASH: Record<Route, string> = { home: '/', leaderboard: '/clasament', profile: '/profil', signup: '/signup', login: '/login', friend: '/friend', games: '/select-game', premium: '/premium', daily: '/daily' };

function routeFromHash(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('clasament')) return 'leaderboard';
  if (h.startsWith('profil')) return 'profile';
  if (h.startsWith('signup')) return 'signup';
  if (h.startsWith('login')) return 'login';
  if (h.startsWith('friend')) return 'friend';
  if (h.startsWith('select-game')) return 'games';
  if (h.startsWith('premium')) return 'premium';
  if (h.startsWith('daily')) return 'daily';
  return 'home';
}

function useRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(routeFromHash);
  useEffect(() => {
    const on = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((r: Route) => {
    location.hash = HASH[r];
  }, []);
  return [route, go];
}

/** A player's first duels start straight away: no ban-a-game menu until they know the games. */
const WELCOME_DUELS = 3;
const isNewPlayer = (me: Me) => (me.duels ?? WELCOME_DUELS) < WELCOME_DUELS;

/** Every Play goes through the ban-a-game menu first (after the welcome duels). */
function BanSheetHost({ open, onClose }: { open: boolean; onClose: () => void }) {
  const duel = useDuel();
  if (!open) return null;
  return (
    <BanSheet
      onClose={onClose}
      onPlay={(ban) => {
        onClose();
        duel.play(ban);
      }}
    />
  );
}

function Game(props: Parameters<typeof GameScreens>[0]) {
  const duel = useDuel();
  const [route, go] = useRoute();
  // The "limit reached" sheet belongs to the moment Play was pressed: any navigation closes it.
  useEffect(() => {
    if (duel.limit) duel.clearLimit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);
  // Free players with an ad blocker get a friendly ask (never mid-duel; Premium, sign-up and login stay reachable).
  const cfg = useConfig();
  const blocked = useAdBlock(!!cfg?.ads?.client && !props.me.user.premium);
  const calm = duel.state.phase === 'idle' || duel.state.phase === 'result';
  // Never before the first duel is over: a new visitor plays first, then gets asked.
  const gate = blocked && calm && !props.me.user.premium && (props.me.duels ?? 1) >= 1 && !['premium', 'signup', 'login'].includes(route);
  useEffect(() => { if (gate) track('adblock_gate'); }, [gate]);
  return (
    <>
      <GameScreens {...props} />
      {gate && <AdBlockGate onPremium={() => { track('adblock_premium_click'); go('premium'); }} />}
      {duel.limit && !props.me.user.premium && (
        <LimitSheet
          limit={duel.limit}
          onClose={duel.clearLimit}
          onPremium={() => { duel.clearLimit(); track('limit_premium_click'); go('premium'); }}
          onFriend={() => { duel.clearLimit(); go('friend'); }}
          onPractice={() => { duel.clearLimit(); go('games'); }}
          onExtraDuel={() => { duel.clearLimit(); duel.play(null); }}
        />
      )}
    </>
  );
}

function GameScreens({ me, refreshMe, onAuthDone, onLogout, setBanOpen }: {
  setBanOpen: (open: boolean) => void;
  me: Me;
  refreshMe: () => void;
  onAuthDone: (me: Me) => void;
  onLogout: () => void;
}) {
  const duel = useDuel();
  const { state } = duel;
  const [route, go] = useRoute();
  const [friendGate, setFriendGate] = useState(false);
  const { daily, reload: reloadDaily } = useDaily();

  // The homepage text below the app (index.html, #about) is hidden while a duel is on screen.
  useEffect(() => {
    document.body.classList.toggle('in-duel', state.phase !== 'idle');
    return () => document.body.classList.remove('in-duel');
  }, [state.phase]);

  // Fetch the big cube/chess code in the background so those rounds start instantly.
  useEffect(() => prefetchHeavyModes(), []);

  // A room link that didn't work (wrong or full room): show the error on the friend screen.
  useEffect(() => {
    if (duel.roomError && route !== 'friend' && state.phase === 'idle') go('friend');
  }, [duel.roomError, route, state.phase, go]);

  // "Select game" is a link in the footer below the app: bring the app back into view.
  useEffect(() => {
    if (route === 'games') window.scrollTo({ top: 0 });
  }, [route]);

  // Refresh ratings (and the daily challenge) when a duel ends.
  useEffect(() => {
    if (state.phase === 'result') refreshMe();
    if (state.phase === 'result' || state.phase === 'idle') reloadDaily();
  }, [state.phase, refreshMe, reloadDaily]);

  // Analytics: one virtual page per screen, plus the duel funnel as events.
  const screen = state.phase === 'idle' ? route : state.phase === 'searching' ? 'searching' : state.phase === 'result' ? 'result' : 'duel';
  useEffect(() => {
    pageview(screen === 'home' ? '/' : `/${screen}`, `Duel · ${screen}`);
  }, [screen]);
  useEffect(() => {
    const who = me.user.guest ? 'guest' : 'member';
    if (state.phase === 'searching') track('duel_search', { who });
    if (state.phase === 'found' && state.found) track('duel_found', { opponent: state.found.opponent.async ? 'async' : 'live', who });
    if (state.phase === 'roundEnd' && state.roundEnd) {
      track('round_end', { topic: state.roundEnd.domain, outcome: state.roundEnd.winner === 'you' ? 'won' : state.roundEnd.winner === 'opponent' ? 'lost' : 'tie' });
    }
    if (state.phase === 'result' && state.result) {
      play(state.result.result === 'win' ? 'win' : state.result.result === 'loss' ? 'lose' : 'draw');
      track('duel_end', { result: state.result.result, forfeit: state.result.forfeit ?? 'none', opponent: state.result.opponent.async ? 'async' : 'live', who });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  if (state.replaced) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-xl font-semibold">You’re playing in another tab</div>
        <p className="text-sm text-muted">You can only play from one place at a time.</p>
        <button className="btn btn-primary mt-2 px-6 py-3" onClick={() => location.reload()}>Play here</button>
      </div>
    );
  }

  switch (state.phase) {
    case 'searching':
      return (
        <SearchingScreen
          me={me}
          since={state.searchSince ?? Date.now()}
          onCancel={() => {
            track('search_cancel', { wait_s: Math.round((Date.now() - (state.searchSince ?? Date.now())) / 1000) });
            duel.cancel();
          }}
        />
      );
    case 'found':
      return state.found ? <FoundScreen found={state.found} /> : null;
    case 'intro':
      return state.found && state.domain ? (
        <IntroScreen found={state.found} index={state.roundIndex} domain={state.domain} roundWins={state.roundWins} />
      ) : null;
    case 'playing':
      return <RoundScreen />;
    case 'roundEnd':
      return state.found && state.roundEnd ? <RoundEndScreen found={state.found} data={state.roundEnd} /> : null;
    case 'result':
      if (friendGate) return <RewardGate onDone={() => { setFriendGate(false); duel.rematch(); }} />;
      return state.result ? (
        <ResultScreen
          me={me}
          found={state.found}
          result={state.result}
          room={state.result.friendly ? duel.room : null}
          onAgain={() => {
            track('result_action', { action: 'again', result: state.result!.result });
            if (state.result!.daily) {
              duel.reset();
              return go('daily');
            }
            if (state.result!.practice) return duel.practice(state.result!.practice);
            if (state.result!.friendly && duel.room) {
              // Every 3rd friend game today comes after a short rewarded ad (never for Premium).
              if (!me.user.premium && nextFriendGameNeedsAd()) return setFriendGate(true);
              return duel.rematch();
            }
            // A friend duel whose room is gone: back to "Play a friend", never a random opponent or a bot.
            if (state.result!.friendly && !state.result!.challenge) {
              duel.reset();
              return go('friend');
            }
            // A natural pause between two ranked duels: the only place a full-screen ad may appear.
            void interstitial('next_duel', !!me.user.premium).then(() => (isNewPlayer(me) ? duel.play(null) : setBanOpen(true)));
          }}
          onLeaderboard={() => {
            track('result_action', { action: 'leaderboard', result: state.result!.result });
            duel.reset();
            go('leaderboard');
          }}
          onHome={() => {
            track('result_action', { action: 'home', result: state.result!.result });
            if (state.result!.friendly && !state.result!.practice) duel.leaveRoom();
            duel.reset();
            go('home');
          }}
          onSignup={() => {
            duel.reset();
            go('signup');
          }}
        />
      ) : null;
  }

  // A friend's "beat my exact duel" link.
  if (duel.challenge) {
    return (
      <ChallengeScreen
        code={duel.challenge.code}
        socketError={duel.challenge.error}
        connected={state.connected}
        onPlay={duel.playChallenge}
        onHome={() => {
          duel.closeChallenge();
          go('home');
        }}
      />
    );
  }
  if (duel.room && (route === 'home' || route === 'friend')) {
    return (
      <RoomScreen
        room={duel.room}
        onRematch={duel.rematch}
        onGames={duel.setRoomGames}
        onLeave={() => {
          duel.leaveRoom();
          go('home');
        }}
      />
    );
  }
  if (route === 'games') {
    return (
      <SelectGameScreen
        connected={state.connected}
        onPick={(d) => {
          track('practice_start', { topic: d });
          duel.practice(d);
        }}
        onBack={() => go('home')}
      />
    );
  }
  if (duel.joining) return <div className="flex h-full items-center justify-center text-muted">Joining the room…</div>;
  if (route === 'friend') {
    return (
      <FriendScreen
        connected={state.connected}
        error={duel.roomError}
        onCreate={duel.createRoom}
        onJoin={duel.joinRoom}
        onBack={() => {
          duel.clearRoomError();
          go('home');
        }}
      />
    );
  }

  const toSignup = () => go('signup');
  const toLogin = () => go('login');
  if (route === 'signup' || route === 'login') {
    return (
      <AuthScreen
        mode={route}
        me={me}
        onBack={() => history.length > 1 ? history.back() : go('home')}
        onSwitch={(m) => go(m)}
        onDone={(m, how) => {
          track(how === 'login' ? 'login' : 'sign_up', { method: how });
          onAuthDone(m);
          go('home');
        }}
      />
    );
  }
  if (route === 'daily') {
    return (
      <DailyScreen
        me={me}
        daily={daily}
        connected={state.connected}
        onPlay={() => {
          track('daily_start', { streak: daily?.streak.current ?? 0 });
          duel.daily();
        }}
        onBack={() => go('home')}
      />
    );
  }
  if (route === 'premium') return <PremiumScreen me={me} onBack={() => go('home')} onSignup={toSignup} />;
  if (route === 'leaderboard') return <LeaderboardScreen me={me} onBack={() => go('home')} onSignup={toSignup} onLogin={toLogin} />;
  if (route === 'profile') return <ProfileScreen me={me} onBack={() => go('home')} onSignup={toSignup} onLogin={toLogin} onLogout={onLogout} onMeChange={onAuthDone} />;
  return <HomeScreen me={me} daily={daily} connected={state.connected} onPlay={() => (isNewPlayer(me) ? duel.play(null) : setBanOpen(true))} onNavigate={go} onMeChange={onAuthDone} />;
}

export default function App() {
  /** The ban-a-game menu, opened by every Play. */
  const [banOpen, setBanOpen] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  const refreshMe = useCallback(() => {
    api.me().then(setMe).catch(() => {});
  }, []);

  // Page background (chosen under Profile → Background), painted behind the whole site. The server
  // only sends one the player may use (free ones always, Premium ones while Premium lasts).
  const bgId = me?.user.bg ?? null;
  const pageBg = getBackground(bgId);
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('has-scene', !!pageBg?.scene);
    // the app's own faint decorations (home icons, floating shapes) belong to the classic page only
    document.documentElement.classList.toggle('has-bg', !!pageBg && pageBg.id !== 'default');
  }, [pageBg]);

  // Analytics: browser events belong to the same person as the server's game events.
  useEffect(() => {
    if (me) warmUpAds(!!me.user.premium);
    if (me) identifyUser(me.user, { rating: Math.round(me.ratings.general.rating), league: me.league.id, games: me.ratings.general.games });
  }, [me]);

  /** Anyone can play right away: no token → a fresh guest account. */
  const startGuest = useCallback(async () => {
    const { token, ...m } = await api.guest();
    setToken(token);
    setMe(m);
    track('guest_start');
  }, []);

  const boot = useCallback(async () => {
    setFailed(false);
    try {
      if (getToken()) {
        try {
          setMe(await api.me());
          return;
        } catch (e) {
          if (!(e instanceof ApiError && e.status === 401)) throw e;
          clearToken(); // unknown token (e.g. database reset): start over as a guest
        }
      }
      await startGuest();
    } catch {
      track('boot_failed');
      setFailed(true);
    }
  }, [startGuest]);

  useEffect(() => {
    void boot();
  }, [boot]);

  // Back from the payment page (Stripe redirects to /?premium=thanks#/premium): the webhook
  // usually lands within seconds, so check /me a few times until Premium is on.
  useEffect(() => {
    if (!me || me.user.premium || new URLSearchParams(location.search).get('premium') !== 'thanks') return;
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      api.me().then((m) => {
        setMe(m);
        if (m.user.premium || tries >= 30) {
          clearInterval(t);
          if (m.user.premium) track('premium_activated');
          history.replaceState(null, '', '/' + location.hash);
        }
      }).catch(() => {});
    }, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.user.id]);

  const logout = useCallback(() => {
    track('logout');
    resetUser();
    closeSocket();
    clearToken();
    setMe(null);
    void startGuest().catch(() => setFailed(true));
  }, [startGuest]);

  const content = failed ? (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <div className="text-lg font-semibold">Can’t reach the game server right now</div>
      <button className="btn btn-secondary px-6 py-2.5" onClick={() => void boot()}>Try again</button>
      <p className="text-sm text-muted">
        Meanwhile, warm up with the <a className="underline" href="/quiz">free quizzes with answers</a>.
      </p>
    </div>
  ) : !me ? (
    <div className="flex h-full items-center justify-center text-muted">Loading…</div>
  ) : (
    <DuelProvider key={me.user.id}>
      <Game me={me} refreshMe={refreshMe} onAuthDone={setMe} onLogout={logout} setBanOpen={setBanOpen} />
      <BanSheetHost open={banOpen} onClose={() => setBanOpen(false)} />
    </DuelProvider>
  );

  return (
    <>
      {pageBg && pageBg.id !== 'default' && (
        // fixed layer behind everything (body backgrounds can't stay put on phones)
        pageBg.svg ? (
          // animated scenes are drawn inline, so only their moving parts repaint
          <div aria-hidden className="page-bg">
            <div className="page-bg-art" dangerouslySetInnerHTML={{ __html: narrow ? pageBg.svg.replace('xMidYMid slice', 'xMinYMid slice') : pageBg.svg }} />
            <div className="page-bg-veil" />
          </div>
        ) : (
          <div aria-hidden className="page-bg" style={{ background: pageBg.css }}>
            {pageBg.scene && <div className="page-bg-veil" />}
          </div>
        )
      )}
      {content}
      {/* the cookie banner waits until the first duel is over */}
      {me && (me.duels ?? 1) >= 1 && <ConsentBanner />}
    </>
  );
}

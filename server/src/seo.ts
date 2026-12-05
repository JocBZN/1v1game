/**
 * SEO for a single-page game: crawlable landing pages per topic, robots.txt, sitemap.xml, structured data
 * and the runtime values injected into the client's index.html (public URL, analytics IDs).
 */
import { APP, posthogUiHost } from './analytics';
import { TOPICS } from './contact';
import { FREE_DAILY_DUELS, PREMIUM_PRICE } from './premium';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import { scriptHash } from './security';
import { FLAG_REGION_PAGES } from './seo-quiz-content';
import { hasPack, hreflangTags } from './seo-pack';

export const SITE = {
  name: 'Duel',
  title: '1v1game – Free 1v1 Games Online: Trivia, Flags & Chess',
  description:
    '1v1game is a free 1v1 quiz game in your browser: trivia duels, a flag quiz, chess puzzles, a 3D cube, mini golf, timeline and color games. No sign-up.',
  themeColor: '#ffeecc',
};

export const DEPLOYED_AT = new Date().toISOString().slice(0, 10);

/** Public base URL, without trailing slash. */
export function publicUrl(): string {
  const explicit = process.env.PUBLIC_URL?.replace(/\/+$/, '');
  if (explicit) return explicit;
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return `http://localhost:${process.env.PORT ?? 3001}`;
}

/** Analytics/config values the client reads at runtime (no rebuild needed to change them). */
export function clientConfig() {
  return {
    publicUrl: publicUrl(),
    ga4: process.env.GA4_ID || null, // e.g. G-XXXXXXX
    clarity: process.env.CLARITY_ID || null, // Microsoft Clarity project id
    // PostHog: the project key is public by design; the browser sends events to /ingest (our proxy).
    posthog: process.env.POSTHOG_KEY ? { key: process.env.POSTHOG_KEY, apiHost: '/ingest', uiHost: posthogUiHost(), app: APP } : null,
    umami: process.env.UMAMI_WEBSITE_ID
      ? { src: process.env.UMAMI_SRC || 'https://cloud.umami.is/script.js', websiteId: process.env.UMAMI_WEBSITE_ID }
      : null,
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface TopicPage {
  slug: string;
  name: string;
  title: string;
  description: string;
  h1: string;
  intro: string;
  how: string[];
  /** Longer explanation of the game (a few paragraphs). */
  about?: string[];
  tips?: string[];
  faq: [string, string][];
}

/** The 16 games, in the order they are usually listed. Keep in sync with server/src/modes. */
const GAMES_SENTENCE =
  'trivia, flags, chess puzzles, a 3D Rubik’s Cube, split the shape, guess the color, mini golf, timeline, an estimation game, guess the year, guess the price, guess the followers, pin the country on a globe, date the photo, name the vehicle and guess the country from a photo';

/** FAQ entries shared by every game page. */
const COMMON_FAQ: [string, string][] = [
  ['Is it free, and do I need an account?', 'It is completely free and runs in the browser on phone, tablet or PC. You get a guest nickname and can play immediately; create a free account (nickname and password, no email) to keep your rating and appear on the leaderboard.'],
  ['Who do I play against?', 'Play looks for a live player of similar rating. If nobody is free within about five seconds you play a ghost (a replay of a real player’s round with their original timing) or a computer opponent, so you never wait. To play someone you know, create a private room and send them the 5-character code or the link.'],
];

export const TOPIC_PAGES: TopicPage[] = [
  {
    slug: 'trivia',
    name: 'Trivia',
    title: 'Trivia Quiz Online – 1v1 General Knowledge Duels',
    description:
      'Play a 1v1 trivia quiz online: 1,400+ hand-checked questions in 12 categories, 10 seconds per question, harder questions worth more. Free, no download.',
    h1: '1v1 trivia duels',
    intro:
      'Five questions from five different categories, ten seconds each, against an opponent answering the same questions at the same time. Duel has more than 1,200 hand-checked general knowledge questions on history, geography, science, sport, football, film & music, TV shows, medicine, maths, technology, beauty and famous people.',
    how: [
      '5 questions per round, each from a different category, 10 seconds each.',
      'Every question has a difficulty from 1 to 5 stars: a correct answer is worth 350 points for 1 star up to 950 for 5 stars.',
      'Answering fast adds up to 50 % on top, so a quick 5-star answer can score 1,425.',
      'You see your opponent’s score move while you play.',
      'A trivia round is one of three rounds in a duel: win 2 of 3 to win the duel.',
    ],
    about: [
      'Most online quizzes are solo: you answer, get a score and leave. Here the quiz is a race. Both players get exactly the same five questions in the same order, so the result depends only on what you know and how quickly you trust your answer.',
      'The star rating of each question is not a guess. It starts from a hand-set difficulty and is then recalculated from the real share of players who answer it correctly, so a question that turns out to be easier than expected loses stars and pays less.',
      'Categories are mixed on purpose. A round never has two questions from the same category, so a football expert still needs some science and history to win, and nobody can farm a single favourite topic.',
    ],
    tips: [
      'If you are sure, answer at once: speed is up to half of the score.',
      'If you are not sure, take a second to eliminate the two most unlikely options; a wrong answer scores 0 no matter how fast it was.',
      'Harder questions are worth almost three times as much as easy ones, so one good guess on a 5-star question can turn a round.',
      'Warm up with the free practice quizzes; their questions are never used in ranked rounds.',
    ],
    faq: [
      ['How many questions are there?', 'More than 1,400 questions in 12 categories, with at least 90 per category, and new ones are added regularly.'],
      ['Are the questions the same for both players?', 'Yes. Both players get the same questions in the same order with the same time limit.'],
      ['What happens if neither player answers?', 'An unanswered question scores 0 for that player. The round is decided by the total score of the five questions.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'chess-puzzles',
    name: 'Chess puzzles',
    title: 'Chess Puzzles Online – 1v1 Mate in 1 and 2 Races',
    description:
      'Race an opponent on chess puzzles: mate in 1, mate in 2 and winning material. Five puzzles in 30 seconds, one wrong move loses the puzzle. Free in your browser.',
    h1: 'Chess puzzle races, 1v1',
    intro:
      'Solve as many of the five chess puzzles as you can in 30 seconds while your opponent works through the same puzzles. Every move is checked on the server, so the board is always fair and nobody can use an engine in another tab to gain time.',
    how: [
      'Puzzles are mate in 1, mate in 2 and short tactics that win material.',
      'Each solved puzzle is worth 1,000 points plus a small speed bonus of up to 100.',
      'One wrong move and the puzzle is lost: the board shows the right move and the next puzzle starts.',
      'Both players get the same puzzles in the same order.',
      'Drag or tap the pieces; it works well on a phone.',
    ],
    about: [
      'Puzzle rush is the fastest way to train tactics: you see many positions in a short time and learn the patterns that keep coming back, like back-rank mates, forks and pins. Playing it against an opponent adds pressure, and pressure is when tactical mistakes happen in real games.',
      'Because a wrong move ends the puzzle, accuracy matters more than raw speed. Two careful solves beat three rushed attempts with one mistake, so the best players look for every check and capture before they move.',
      'Your chess rating on Duel is tracked separately from your overall rating, so you can see how your tactics improve over time.',
    ],
    tips: [
      'Always look at checks first, then captures, then threats.',
      'In mate in 2 puzzles the first move is often a quiet move or a sacrifice, not the obvious check.',
      'If the position looks equal, look for a piece that is attacked twice and defended once.',
    ],
    faq: [
      ['Is any checkmate accepted?', 'Yes. If you find a different move that also gives mate, it counts as solved.'],
      ['Where do the puzzles come from?', 'Every puzzle is checked move by move on the server, and each one has a single clear winning line, so there is no doubt about the answer.'],
      ['Do I need to know chess well?', 'Knowing how the pieces move is enough to start. The puzzles get easier to spot with practice.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'split-the-shape',
    name: 'Split the shape',
    title: 'Split the Shape – Cut It 50/50, 1v1 Online',
    description:
      'One cut, two halves: split pixel aliens, rockets, hearts and more as close to 50/50 as you can. Five shapes, 10 seconds each. Free 1v1 game.',
    h1: 'Split the shape, 50/50',
    intro:
      'A shape appears. Draw one cut across it with your finger or mouse, straight or curved. The closer the two parts are to 50 % each, the more points you get. Five shapes per round, ten seconds each, against an opponent cutting the same shapes.',
    how: [
      'A perfect 50/50 cut scores 1,000 points, 45/55 scores 750, 40/60 scores 500 and 30/70 or worse scores 0.',
      'Shapes are rotated and mirrored every time, so you cannot memorise a cut.',
      'Each shape has its own 10-second timer.',
      'Works with a finger or a mouse.',
    ],
    about: [
      'Splitting a shape exactly in half sounds easy until the shape is a pixel alien with antennae or a heart with a bite taken out. The game trains your sense of area: judging how much space irregular shapes really take, which is harder than it looks because the eye overrates long thin parts.',
      'The score is measured on the actual area of each part, down to the pixel, so the result is exact and both players are judged the same way.',
    ],
    tips: [
      'Cut through the widest part of the shape: small angle mistakes cost less there.',
      'A cut through the centre of mass gets close to 50/50 for most shapes; long arms and antennae pull that centre towards them.',
      'You do not have to cut horizontally or vertically. Diagonal cuts are often easier on asymmetrical shapes.',
    ],
    faq: [
      ['What shapes are there?', 'Pixel aliens, an arcade ghost, rockets, crowns, hearts, falling blocks, a game controller and more.'],
      ['Does the cut have to go through the whole shape?', 'No. Draw your cut with a finger or the mouse, straight or curved; if it stops early, the game extends it in the direction you were drawing and splits the shape along it.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'color-game',
    name: 'Guess the color',
    title: 'Guess the Color – RGB Color Matching Game, 1v1',
    description:
      'See a color, rebuild it with red, green and blue sliders in 15 seconds. Scored on how close you get. A free 1v1 color guessing game for your eyes.',
    h1: 'Guess the color, against an opponent',
    intro:
      'A color sample appears. Mix it yourself with three sliders (red, green, blue) before the 15 seconds run out. Four colors per round, and the closer your mix, the more points you score.',
    how: [
      'Scored by perceptual distance (ΔE), the way the human eye sees color, so close shades still earn points.',
      'Your color is locked in automatically when time runs out.',
      'The hex code of the target and of your guess is shown after each color.',
      'Four colors per round, the same for both players.',
    ],
    about: [
      'Colors on screens are made from red, green and blue light. Rebuilding a shade by hand teaches you how they mix: yellow is red plus green, a dusty pink needs all three channels high with red on top, and dark colors are all about keeping every channel low.',
      'Scoring with perceptual distance means the game judges you like an eye would: being slightly off in blue matters less than being off in green, because our eyes are less sensitive to blue.',
    ],
    tips: [
      'Get the lightness right first by moving all three sliders together, then adjust the hue.',
      'Greys and pastels have all three channels close to each other.',
      'If the color looks muddy, one channel is too high; if it looks too bright, lower the strongest one.',
    ],
    faq: [
      ['Is it good practice for designers?', 'Yes. It trains your eye for hue, saturation and lightness, the same skill used when matching colors by hand.'],
      ['Can I type a hex code?', 'No, only the sliders: the point is to train your eye, not to know the code.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'mini-golf',
    name: 'One-shot golf',
    title: 'Mini Golf Online – 1v1 One-Shot Golf in Your Browser',
    description:
      'Pull back, aim and shoot like in pool. Three holes, walls in the way, up to three shots each. Fewer shots or closer to the hole wins. Free 1v1 mini golf.',
    h1: 'One-shot mini golf, 1v1',
    intro:
      'A hole with one or two walls in the way. Pull back from the ball to set direction and power, then let go. Walls and edges bounce the ball. Three holes per round, up to three shots each.',
    how: [
      'In with the first shot: 1,000 points; second shot: 650; third shot: 400.',
      'Not in after three shots: up to 300 points for finishing close to the hole.',
      'Each hole has a 25-second timer.',
      'The physics run on the server, so both players get exactly the same bounces.',
    ],
    about: [
      'Every hole is a small geometry puzzle: the direct line is usually blocked, so you either go around the wall with the right power or bank the ball off it. A hole in one is worth more than twice a hole in three, so a planned bank shot pays off.',
      'Both players see the same course. Because the ball path is computed on the server with deterministic physics, the same shot always gives the same result, which makes the game fair and lets good players repeat what works.',
    ],
    tips: [
      'For a bank shot, aim at the point on the wall where the angle in equals the angle out, like in pool.',
      'Too much power is the most common mistake: the ball rolls over the hole if it is too fast.',
      'If the first shot is hard, play it safe to set up an easy second shot instead of forcing a hole in one.',
    ],
    faq: [
      ['Can I bank shots off the walls?', 'Yes. Walls and the edges of the course bounce the ball.'],
      ['Is it the same course for both players?', 'Yes, the same three holes in the same order.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'timeline-game',
    name: 'Timeline',
    title: 'Timeline Game – Put History, Games and Movies in Order',
    description:
      'Four events, one order: drag historical events, video game and movie releases from oldest to newest. Three sets per round. Free 1v1 timeline quiz.',
    h1: 'Timeline: what came first?',
    intro:
      'Four events appear: moments from history, video game releases, films and tech launches. Drag them into order, oldest at the top. Three sets per round, 25 seconds each.',
    how: [
      'Scored on how many pairs are in the right order: all six pairs right is 1,000 points.',
      'The years are revealed after each set.',
      'Events in a set are always at least 3 years apart.',
      'Both players get the same events.',
    ],
    about: [
      'Timeline games test something different from a normal quiz: you rarely need the exact year, only which of two things came first. That makes them fun even when you are unsure, because partial order still scores.',
      'Each set has four events and six possible pairs. Getting the first and last event right already secures part of the points, so start with what you are sure of and place the others around them.',
    ],
    tips: [
      'Anchor the set with the event you know best, then place the others before or after it.',
      'Technology and video games are easier to date by generation: think of which console or phone was around.',
      'If two events feel close, remember they are at least 3 years apart.',
    ],
    faq: [
      ['What kind of events are included?', 'History from the fall of Rome to the euro, video games from Pong to Elden Ring, classic and modern films, and tech launches.'],
      ['Do I need to know the exact years?', 'No, only the order. The years are shown afterwards so you learn them as you play.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'estimation-game',
    name: 'Opinion',
    title: 'Estimation Game – Wild Guessing Questions, 1v1',
    description:
      'How many tennis balls fit in a room? How many ants live on Earth? Guess, and the closest answer wins. 380+ estimation questions, free 1v1 online.',
    h1: 'Opinion: the wild estimation game',
    intro:
      'Questions nobody knows the answer to, but everyone has an opinion about. Type or slide your guess: the closer you get, the more points you score. Four questions per round, 20 seconds each.',
    how: [
      'Scored by how many times off you are, so the right order of magnitude still pays.',
      'The answer and the assumption behind it are shown after each question.',
      'Type numbers like 2.5m, 40k or 3 billion, or use the slider.',
      'More than 380 questions: facts and “how many fit in” puzzles worked out from real sizes.',
    ],
    about: [
      'These are Fermi questions, named after the physicist who liked to estimate things he could not look up. Nobody knows how many ping-pong balls fit in a bus, but you can get close by breaking it down: how big is a bus, how big is a ball, and how tightly do round things pack.',
      'Because the score is based on the ratio between your guess and the answer, being twice too high costs the same as being half too low. That rewards thinking in orders of magnitude rather than lucky exact numbers.',
    ],
    tips: [
      'Break the question into parts you can estimate, then multiply.',
      'Round things only fill about two thirds of a box when packed.',
      'When in doubt, the middle of the plausible range on a logarithmic scale is a safe guess.',
    ],
    faq: [
      ['How are the answers decided?', 'Packing questions are worked out from real sizes with realistic packing; the rest are published estimates and facts.'],
      ['Is there one exact answer?', 'Each question has a reference answer, and you score by how close you are to it, so nobody needs to be exact.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'guess-the-year',
    name: 'Release year',
    title: 'Guess the Year – Movie, Game and Song Year Quiz',
    description:
      'What year was it? Guess the year of films, video games, hit songs, inventions and history, from ancient Egypt to today. Free 1v1 year guessing game.',
    h1: 'Guess the release year',
    intro:
      'A film, a game, a song, an invention or a moment in history appears. Slide to the year (or type it, BC included): the exact year scores the most. Five questions per round, 15 seconds each.',
    how: [
      'Exact year: 1,000 points; 3 years off: 750; 12 or more years off: 0. For ancient history the margin grows, up to 60 years.',
      'Anything from the pyramids (about 2560 BC) to today; BC years are typed or picked with the BC button.',
      'Five titles per round, the same for both players.',
      'The real year is shown after each answer.',
    ],
    about: [
      'Guessing release years is a test of pop-culture memory: you probably remember where you were when a song was everywhere or which console you played a game on, and that is often enough to land within a year or two.',
      'Points drop gradually, so being close still pays. Over a round, a player who is always within two or three years beats one who nails one exact year and misses the rest badly.',
    ],
    tips: [
      'Link the title to something in your own life: your school year, your first phone, a console generation.',
      'Sequels and remakes are traps: check whether it is the original or a later version.',
      'If you have no idea, choose the middle of the decade the style belongs to.',
    ],
    faq: [
      ['What is included?', 'Films, TV series, video games from Pac-Man to Baldur’s Gate 3, hit songs and albums, inventions and launches, and history from antiquity to today.'],
      ['Which release date counts?', 'The first public release, for example the original theatrical release of a film or the first platform release of a game.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'price-guessing-game',
    name: 'The right price',
    title: 'Price Guessing Game – Guess the Price, 1v1 Online',
    description:
      'From a Big Mac to a Bugatti: guess the price of everyday things, gadgets and luxury items. The closest guess wins. A free 1v1 price guessing game online.',
    h1: 'The right price, 1v1',
    intro:
      'An item appears, from a banana to a jumbo jet. Guess its typical price in US dollars. The closer you are, the more points you get. Five items per round, 15 seconds each.',
    how: [
      'Scored by how close you are in ratio, not by going over: there is no penalty for guessing high.',
      'Typical US prices; for consoles and phones, the launch price.',
      'Five items per round, the same for both players.',
      'The real price is shown after each answer.',
    ],
    about: [
      'Unlike the TV show, you do not lose for going over. What counts is how many times off you are, so guessing 1,200 dollars for a 1,000-dollar phone scores the same as guessing about 830.',
      'Items range from a few cents to hundreds of millions of dollars, which makes the game more about sense of scale than about knowing exact shop prices.',
    ],
    tips: [
      'Think of the category first (snack, gadget, car, house, aircraft), then refine.',
      'Luxury items usually cost much more than people expect, cheap everyday items a bit less.',
      'For gadgets, remember the launch price, not today’s discounted price.',
    ],
    faq: [
      ['Which prices are used?', 'Typical US retail or list prices; for consoles and phones, the launch price.'],
      ['Which currency is used?', 'US dollars, so everyone plays with the same reference prices.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'followers-game',
    name: 'Followers',
    title: 'Followers Game – Guess Subscribers, Views and Players',
    description:
      'How many subscribers does MrBeast have? How many views does Despacito have? Guess followers, views and Steam player peaks. A free 1v1 guessing game.',
    h1: 'Guess the followers',
    intro:
      'A famous channel, account, video or game appears. Guess the number of subscribers, followers, views or players. Close guesses score big. Five questions per round, 15 seconds each.',
    how: [
      'A log-scale slider covers everything from thousands to hundreds of billions.',
      'Scored by how many times off you are, so the right order of magnitude still pays.',
      'Numbers are approximate and refreshed over time.',
      'Five questions per round, the same for both players.',
    ],
    about: [
      'Internet numbers are hard to feel: the gap between a million and a billion is a thousand times, but both just sound like “a lot”. This game trains that sense of scale with YouTube channels, Instagram and TikTok accounts, most-viewed videos and record Steam player peaks.',
      'Because the slider is logarithmic, moving it a little near the top changes the number a lot. Being within a factor of two is already a good score.',
    ],
    tips: [
      'The biggest YouTube channels are in the hundreds of millions of subscribers; the most-viewed videos in the billions of views.',
      'Steam player peaks are much smaller than follower counts: even huge games peak in the hundreds of thousands or low millions.',
      'Decide the order of magnitude first, then fine-tune.',
    ],
    faq: [
      ['Are the numbers exact?', 'They are rounded, approximate figures (2025), since follower counts change every day.'],
      ['Which platforms are included?', 'YouTube, Instagram, TikTok, X, Spotify, Twitch and Steam.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'flag-quiz',
    name: 'Flags',
    title: 'Flag Quiz Online – Guess the Country, 1v1',
    description:
      'Guess the flags of 194 countries in a 1v1 duel. 8 flags, 6 seconds each, wrong answers from the same region. Free flag quiz game, plus flag lists.',
    h1: 'Flag quiz duels',
    intro:
      'Eight flags, six seconds each. The wrong options always come from the same region, so you really need to know your flags, from Europe to Oceania. Your opponent sees the same flags at the same time.',
    how: [
      '194 countries from every continent: the 193 UN member states plus Vatican City.',
      'At most 3 lesser-known flags per round.',
      'Wrong options come from the same region, so Chad is compared with Romania and Andorra, not with Japan.',
      'Like trivia, harder flags are worth more and fast answers score a bonus.',
    ],
    about: [
      'Many flags share the same colors and layout: Indonesia and Monaco, Chad and Romania, Ireland and Ivory Coast, the Nordic crosses. Because the options in each question are neighbours, you have to notice the details, like the order of the stripes, the shade of blue or the emblem in the middle.',
      'Learn the flags continent by continent on the study pages below, then test yourself in a duel. Your flag rating is tracked separately, so you can watch it climb.',
    ],
    tips: [
      'Learn the look-alike pairs first; they decide most rounds.',
      'Vertical stripes are common in Europe and Africa, horizontal ones everywhere: check the order of the colors, not just the colors.',
      'Stars and crescents narrow it down quickly to a few regions.',
    ],
    faq: [
      ['Which countries are included?', 'Every country in Europe, Asia, Africa, the Americas and Oceania, 194 in total.'],
      ['Can I learn the flags first?', 'Yes. The flag pages list every flag of each continent with the country name.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'rubiks-cube',
    name: 'Rubik’s Cube',
    title: 'Rubik’s Cube Online – Solve a Real 3D Cube, 1v1',
    description:
      'Solve a real 3D Rubik’s Cube online against an opponent: build one full face or a cross of a given color in 3 minutes. Drag a row to turn it. Free.',
    h1: 'A real Rubik’s Cube, online, 1v1',
    intro:
      'A genuine 3×3 cube rendered in 3D. Drag a row or column with your finger or mouse to turn it, and drag outside the cube to look around. Both players get the same scramble and three minutes to build one full face or a cross of a given color.',
    how: [
      'The goal is either one full face or a cross, in the color shown at the start.',
      'You score for progress while you work: every correct piece of the goal counts.',
      'Completing the goal scores 2,000 points plus up to 1,500 for speed.',
      'Every turn is checked on the server: no shortcuts.',
    ],
    about: [
      'You do not need to know how to solve a whole Rubik’s Cube. One face or a cross is something most people can learn in an evening, and partial progress already scores, so beginners can win rounds against players who freeze.',
      'When you hold a row, it lights up and turns with your finger; let go before a third of a turn and it snaps back, so a slip does not cost you a move.',
    ],
    tips: [
      'For a cross, first find the centre of the goal color: it never moves, and the edges must line up with it.',
      'Bring one edge at a time to the top, then turn it down into place.',
      'Rotate the view often: most mistakes come from missing a sticker on a hidden side.',
    ],
    faq: [
      ['Do I need to know how to solve it?', 'No. Partial progress scores points, so beginners can still win a round.'],
      ['Is it a real cube or a simplified one?', 'A real 3×3 cube with the same moves and the same scramble for both players.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'map-quiz',
    name: 'Pin the country',
    title: 'Map Quiz Online – Pin the Country on a Globe, 1v1',
    description:
      'A country name appears; drop a pin on a 3D globe with no borders. Inside the country scores 1,000, closer scores more. Free 1v1 world map quiz in your browser.',
    h1: 'Map quiz: pin the country on the globe',
    intro:
      'A country name appears and you get a 3D globe with no borders and no labels, only coastlines. Spin it, zoom in and drop your pin where you think the country is. Five countries per round, 30 seconds each.',
    how: [
      'A pin anywhere inside the country: 1,000 points.',
      'Outside it, points fall with the distance to the country’s nearest border, down to 0 at 1,500 km.',
      'After each pin the real borders light up, so you see exactly how far off you were.',
      'Both players get the same five countries, and the borders come from Natural Earth map data.',
    ],
    about: [
      'Most map quizzes show you the borders and ask you to click a shape. Here the borders are gone, so you have to know where a country really is: its coastline, its neighbours, its latitude. It is the closest thing to drawing the world map from memory.',
      'Big countries are easy points; the fun starts with Malawi, Bhutan, Suriname or Eswatini, where knowing the region is not enough and a few hundred kilometres decide the round.',
    ],
    tips: [
      'Use the coastlines: lakes, gulfs and peninsulas are the landmarks that are still on the globe.',
      'If you are unsure, aim for the middle of the region you know it is in. A pin 300 km away still scores most of the points.',
      'Small countries next to the sea (Togo, Benin, Gambia) are easiest to find from the shape of the coast.',
    ],
    faq: [
      ['Are there borders or names on the globe?', 'No. Only land, sea and coastlines, so you place the country from memory.'],
      ['Which countries can come up?', 'Any of the world’s 194 recognised countries, from Russia to Nauru.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'guess-the-country',
    name: 'Guess the country',
    title: 'Guess the Country From a Photo – Free 1v1 Geography Game',
    description:
      'A real street, town or landscape photo from somewhere in the world, four countries to pick from. Spot the clues and answer first. Free 1v1 geo guessing game.',
    h1: 'Guess the country from a photo',
    intro:
      'You see a photo taken somewhere in the world: a street, a village, a building, a landscape. Pick the country it was taken in from four options. Five photos per round, 30 seconds each, and faster right answers score more.',
    how: [
      'A right answer scores up to 1,000 points, more the faster you are; a wrong answer scores nothing.',
      'Photos come from all 194 countries, up to 24 different places per country.',
      'Every photo was taken in 2000 or later, so cars, signs and buildings look like today.',
      'The photo’s file name is hidden, so the only clues are in the picture itself.',
    ],
    about: [
      'It is a quick, multiple-choice take on the street-view guessing games: no map to zoom, just one photo and four countries. The skill is reading small clues fast, the side of the road cars drive on, the alphabet on a sign, the style of the roofs, the colour of the soil.',
      'All photos are free-licensed pictures from Wikimedia Commons, each linked to a real place on Wikidata, with the photographer credited when the answer is shown.',
    ],
    tips: [
      'Look at the writing first: Cyrillic, Arabic, Thai or Hangul script narrows it down at once.',
      'Driving on the left points to the UK, Ireland, Japan, India, much of southern and eastern Africa, Australia and New Zealand.',
      'Architecture and vegetation help when there is no text: palm trees, pine forest, red tile roofs, concrete blocks.',
    ],
    faq: [
      ['Is this like GeoGuessr?', 'It is the same idea with one photo instead of a street view and four countries to choose from, so a round takes seconds. It is free and 1v1.'],
      ['Where do the photos come from?', 'From Wikimedia Commons, under free licences, each one tied to a real town or place in that country.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'history-photo-quiz',
    name: 'Photo year',
    title: 'Guess the Year of the Photo – History Photo Quiz, 1v1',
    description:
      'Famous and everyday historical photos from the 1830s to today: guess the year each was taken. Exact year scores 1,000. Free 1v1 history photo quiz.',
    h1: 'History photo quiz: guess the year',
    intro:
      'A photo appears, from the first daguerreotypes of the 1830s to recent news events. Guess the year it was taken with a slider. Three photos per round, up to 60 seconds each.',
    how: [
      'The exact year scores 1,000 points; points fall the further off you are, down to 0 at 20 years.',
      'More than 460 photos: famous photographs, historical events, streets, people and machines.',
      'Every year was checked against the archive or museum that holds the photo.',
      'The answer shows the year, what the photo shows and who took it.',
    ],
    about: [
      'Dating a photo is detective work: clothes, cars, hairstyles, the photo’s colour and grain, the shape of a telephone or a shop sign. Famous pictures you may simply know; the everyday ones are where the clues matter.',
      'The photos come from Wikimedia Commons, mostly from national archives, libraries and museums. Only photos with a precise, documented year were kept: no “circa”, no date ranges.',
    ],
    tips: [
      'Colour film became common in the 1960s and 70s; black and white with sharp detail often means the 1930s to 50s.',
      'Cars are the best clock in a street photo: their shape changes almost every decade.',
      'If you recognise the event (a moon landing, a fallen wall), the year follows directly.',
    ],
    faq: [
      ['How old are the photos?', 'From the 1830s, the start of photography, to recent years.'],
      ['How close do I need to be?', 'Exact is 1,000 points; within a few years still scores well; 20 or more years off scores nothing.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'car-quiz',
    name: 'Vehicles',
    title: 'Car Quiz – Guess the Car, Plane, Ship or Motorbike, 1v1',
    description:
      'A photo of a car, aircraft, motorcycle or ship: name the model or brand from four options, or guess what it cost. Free 1v1 vehicle quiz in your browser.',
    h1: 'Vehicle quiz: name that car, plane or ship',
    intro:
      'A photo of a vehicle appears: a sports car, a classic, an airliner, a fighter jet, a motorcycle, a famous ship. Name the model, the brand or the kind of vehicle from four options, or now and then guess its price. Five vehicles per round, 30 seconds each.',
    how: [
      'Multiple choice: right answers score up to 1,000 points, more the faster you answer.',
      'Price questions use a slider: the closer to the documented launch, list or auction price, the more points.',
      'More than 860 vehicles, each photo taken from the same Wikidata record as its name, so picture and answer always match.',
      'The photo’s file name is hidden, because it usually spells out the answer.',
    ],
    about: [
      'Car spotters, plane spotters and ship nerds finally have a 1v1. The quiz mixes famous models everyone knows with ones only enthusiasts get right, so it rewards both quick recognition and real knowledge.',
      'Price questions are the wild card: a 1960s Ferrari at auction or a new hypercar, where knowing the market matters as much as knowing the car.',
    ],
    tips: [
      'Look at the grille and the headlights first: they are a brand’s signature.',
      'For aircraft, count the engines and look at the tail; for ships, the funnels and the era of the photo.',
      'On price questions, remember that classic cars at auction often sell for far more than they cost new.',
    ],
    faq: [
      ['Is it only cars?', 'No. Cars, aircraft, motorcycles, ships and other kinds of vehicles all come up.'],
      ['Where do the photos and prices come from?', 'Photos from Wikimedia Commons via Wikidata; prices from documented launch, list or auction records, with their year.'],
      ...COMMON_FAQ,
    ],
  },
];

const HOW_TO_PLAY: TopicPage = {
  slug: 'how-to-play',
  name: 'How to play',
  title: 'How to Play Duel – Rules, Leagues and Ratings',
  description:
    'Duel rules: 3 rounds on random games, best of 3 wins. 16 games, Glicko-2 ratings overall and per game, leagues from Bronze to Legend, private rooms.',
  h1: 'How Duel works',
  intro:
    'Press Play and you are matched with a real player of similar rating. If nobody is free within about five seconds you play a ghost (a recorded round of a real player) or a computer opponent, so you never wait. The server picks three different games; win two rounds to win the duel.',
  how: [
    `16 games: ${GAMES_SENTENCE}.`,
    'Each duel has three rounds on three different games. Win two to win the duel.',
    'Before each duel you can ban one game you don’t want; your opponent’s ban counts too.',
    'The Rubik’s Cube only comes up in private rooms, in about 1% of duels there.',
    'Leagues: Bronze, Silver (1300), Gold (1500), Platinum (1700), Diamond (1900), Legend (2100).',
    'Ratings use the Glicko-2 system, like many chess sites, with a small bonus for win streaks and one-sided wins.',
    'Leaving or being disconnected for more than 15 seconds counts as a loss.',
    'Private rooms: share a 5-character code or a link to play a friend, with no rating change. The room owner chooses which games are on, even just one.',
  ],
  about: [
    'Your overall rating changes after every duel, and you also have a separate rating for each game, so you can see which ones you are best at. New players move quickly; after a few dozen duels the rating settles and moves less.',
    'The leaderboard shows registered players. Guests can play everything and keep their rating in that browser; creating a free account (nickname and password) keeps everything they have earned and puts them on the leaderboard.',
  ],
  faq: [
    ['Is Duel free?', 'Yes, completely free. It runs in the browser and can be installed on your phone’s home screen.'],
    ['What is a ghost?', 'When nobody is online, you play a replay of a real player’s round, with their real timing and score. If there is no recording for a game yet, a computer opponent plays it.'],
    ['Can I choose the game?', 'Not in ranked duels: the server picks three different games at random, so all-round players do best. Each game has a practice page with the rules.'],
    ['How do I play with a friend?', 'Open “Play a friend”, create a room and send the code or the link. Your friend can join as a guest, no sign-up needed.'],
  ],
};

/**
 * Pages for broad searches ("1v1 games", "2 player games", "quiz games"…). Each one answers its own
 * intent with specific content and links into the game and the quizzes, rather than repeating the homepage.
 */
export const KEYWORD_PAGES: TopicPage[] = [
  {
    slug: '1v1-games',
    name: '1v1 games',
    title: '1v1 Games Online – 16 Free Brain Game Duels',
    description:
      'Free 1v1 games in your browser: trivia, flags, chess puzzles, a 3D Rubik’s Cube, mini golf, timeline and more. Three rounds, best of three, no download.',
    h1: '1v1 games online: 16 brain games, one opponent',
    intro:
      'Duel is a 1v1 game where every match mixes three different brain games. You don’t pick the game: the server draws three at random from sixteen, so you need to be good at a bit of everything to win consistently. It runs in any browser, on phone or PC, and a match takes about five minutes.',
    how: [
      'Press Play: you are matched with a live player of similar rating, or a recorded duel of a real player (or a computer opponent) if nobody is online within a few seconds.',
      `Three rounds on three different games, drawn from: ${GAMES_SENTENCE}.`,
      'Win two rounds to win the duel. Every duel changes your Glicko-2 rating, overall and per game.',
      'Climb the leagues from Bronze to Legend and appear on the leaderboard once you create a free account.',
      'Want to beat someone you know? Create a private room and send the link.',
    ],
    about: [
      'Most 1v1 games online are shooters or fighting games. Duel is a 1v1 for your head: knowledge, logic, precision and speed. Both players always get exactly the same questions, puzzles or courses, so the better player wins, not the one with the better device or connection.',
      'Because the games change every match, a duel never feels the same twice. One round you are racing through chess puzzles, the next you are guessing the price of a Bugatti.',
    ],
    faq: [
      ['Is this the shooter game 1v1.LOL?', 'No. Duel (1v1game.net) is a 1v1 brain game: knowledge, logic and speed instead of building and shooting. It is free and runs in the browser.'],
      ['Do I need to download anything?', 'No. Open 1v1game.net and press Play. You can install it on your phone’s home screen like an app if you want.'],
      ['Which 1v1 games are included?', 'A trivia quiz with 1,400+ questions, a flag quiz with 194 countries, chess puzzles, a real 3D Rubik’s Cube, split the shape, guess the color, mini golf, a timeline game, an estimation game, guess the year, guess the price, guess the followers, a map quiz on a 3D globe, a history photo quiz, a vehicle quiz and guess the country from a photo.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: '2-player-games',
    name: '2 player games',
    title: '2 Player Games Online – Free Quiz and Puzzle Duels',
    description:
      'Free 2 player games online: trivia, flags, chess puzzles, a Rubik’s Cube, mini golf and more. Play a stranger or send a friend a link. Phone or PC.',
    h1: '2 player games online, in your browser',
    intro:
      'Every match on Duel is a two-player game: you and one opponent, the same questions or puzzles at the same moment, and you see their score move while you play. It is built for short sessions (one duel takes about five minutes) and works the same on a phone, a tablet or a laptop.',
    how: [
      'Both players get exactly the same content in each round, so the faster and more accurate player wins.',
      'Scores update live on both screens during the round.',
      'Rounds are short: 10 seconds per trivia question, 6 seconds per flag, 30 seconds for five chess puzzles, 3 minutes for the cube.',
      'Play a friend in a private room: send a 5-character code or a link, and they can join without signing up.',
      'If nobody else is online, you play a recorded duel of a real player, so you never wait.',
    ],
    about: [
      'Two-player games are better when they are fair. On Duel nothing depends on luck of the draw between players: the server generates one set of questions, puzzles or courses per round and both of you play it, then compares the scores.',
      `You get variety without choosing: each duel draws three of the games (${GAMES_SENTENCE}).`,
    ],
    faq: [
      ['Can I play with a friend?', 'Yes. Choose “Play a friend”, create a room and send the code or the link. Friend duels do not change your rating, and you can ask for a rematch at the end.'],
      ['Can we play on the same device?', 'No, each player uses their own phone or computer, even when you are in the same room.'],
      ['Is it free?', 'Yes. Duel is free, with no download and no sign-up needed to start.'],
      COMMON_FAQ[1],
    ],
  },
  {
    slug: 'quiz-games',
    name: 'Quiz games',
    title: 'Quiz Games Online – Free Multiplayer Quiz, 1v1',
    description:
      'Free online quiz games: 1v1 trivia duels with 1,400+ questions in 12 categories, a flag quiz and free practice quizzes with answers. No sign-up.',
    h1: 'Quiz games online: play the quiz against someone',
    intro:
      'Most online quizzes are solo: you answer, you get a score, you leave. On Duel the quiz is a match: an opponent answers the same questions at the same time, and speed matters as much as knowledge. Warm up on the free quizzes with answers, then put it to the test in a 1v1.',
    how: [
      'Trivia rounds: 5 questions from 5 different categories, 10 seconds each.',
      'Each question has 1 to 5 stars; harder questions are worth more, and fast answers add up to 50 %.',
      'Flag quiz rounds: 8 flags, 6 seconds each, with wrong answers from the same region.',
      'Guessing quizzes: estimate numbers, release years, prices and follower counts.',
      'Free practice quizzes with answers on history, geography, science, sports, football, films, TV and more.',
    ],
    about: [
      'A quiz duel rewards two things: knowing the answer and trusting it quickly. That is why the same question can be worth 950 points to one player and 1,400 to another.',
      'If you just want to read questions and answers, the practice quizzes are free and organised by topic and in nine languages. There is also a quiz of the day with ten new questions every day.',
    ],
    faq: [
      ['What kind of quiz questions are there?', 'General knowledge in 12 categories: history, geography, science, sport, football, film & music, TV shows, medicine, maths, technology, beauty and famous people.'],
      ['Are the practice questions the same as in the game?', 'No. The questions published on the practice pages are never used in ranked rounds, so reading them doesn’t give anyone an unfair edge.'],
      ['Can I play a quiz with friends?', 'Yes. Create a private room and send the link; your friend joins as a guest.'],
      COMMON_FAQ[0],
    ],
  },
  {
    slug: 'trivia-games',
    name: 'Trivia games',
    title: 'Trivia Games Online – Free Trivia, 1,400+ Questions',
    description:
      'Play free trivia games online: 1,400+ hand-checked questions in 12 categories, 1v1 trivia duels and trivia questions with answers. Phone and PC.',
    h1: 'Trivia games online, free and fast',
    intro:
      'Duel’s trivia is built for quick, fair games: every question is checked by hand, each round mixes five categories so nobody can rely on one specialty, and fast correct answers score more. Play a 1v1 trivia duel, or browse the trivia questions and answers by topic.',
    how: [
      '1,400+ questions, at least 90 per category, rated from 1 to 5 stars.',
      'Each trivia round takes about a minute: 5 questions, 10 seconds each.',
      'Trivia is one of 16 games in random duels, so a duel can also include flags, chess puzzles, mini golf or a guessing game , pinning a country on a globe, dating an old photo or naming a car or plane. The Rubik’s Cube is played in private rooms.',
      'A daily quiz of the day with 10 new questions to keep your streak going.',
    ],
    about: [
      'The star rating of every question is recalculated from real answers, so “hard” really means that most players get it wrong. A correct 5-star answer is worth almost three times a 1-star one.',
      'Twelve categories mean a lot of variety: from the Roman Empire to the Champions League, from the human body to Netflix series.',
    ],
    faq: [
      ['Is there a daily trivia quiz?', 'Yes: the quiz of the day has 10 new general knowledge questions every day, with a score you can share.'],
      ['Which trivia categories are there?', 'History, geography, science, sports, football, film & music, TV shows, medicine, maths, technology, beauty and famous people.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'brain-games',
    name: 'Brain games',
    title: 'Brain Games Online – Free Brain Training Duels',
    description:
      'Free brain games for adults: general knowledge, flags, chess puzzles, a 3D Rubik’s Cube, estimation and precision games, played as short 1v1 duels.',
    h1: 'Brain games online, played against an opponent',
    intro:
      'Brain training works better when there is something at stake. Duel turns sixteen brain games (knowledge, visual recognition, logic, spatial reasoning, estimation, precision and timing) into short duels against an opponent, with a rating that shows whether you are actually improving.',
    how: [
      'Knowledge: trivia questions from 12 categories.',
      'Visual memory: recognise the flags of 194 countries.',
      'Logic: chess puzzles, mate in 1 and mate in 2.',
      'Precision: split a shape 50/50 with one cut, match a color by eye, or sink a mini golf shot.',
      'Estimation: guess numbers, prices, release years and follower counts.',
      'Chronology: put four events in order on a timeline.',
      'Spatial reasoning: a real 3D Rubik’s Cube you turn with your finger or mouse.',
    ],
    about: [
      'Each game has its own rating, so you can see your strong and weak spots: maybe your trivia is excellent but your estimation is way off. Playing all sixteen keeps the training varied, which is more fun than repeating one exercise.',
    ],
    faq: [
      ['Is it suitable for adults and teenagers?', 'Yes. The content is general-audience and the difficulty adapts through matchmaking: you mostly play people of a similar rating.'],
      ['How long does a game take?', 'About five minutes for a full duel of three rounds.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'geography-games',
    name: 'Geography games',
    title: 'Geography Games Online – Flag and Capital Quiz Duels',
    description:
      'Free geography games: guess the flags of 194 countries, world capitals and geography trivia in 1v1 duels, plus flag lists by continent to learn from.',
    h1: 'Geography games: flags, capitals and countries',
    intro:
      'Geography on Duel comes in two forms: the flag quiz, where you recognise 194 country flags against the clock, and geography trivia: capitals, rivers, mountains, deserts and borders. Learn with the flag lists by continent and the capitals quiz, then test yourself in a duel.',
    how: [
      'Flag rounds: 8 flags, 6 seconds each; the wrong options come from the same region.',
      'Geography trivia: capitals, rivers, mountains, oceans and record holders.',
      'Study pages: all flags of Europe, Asia, Africa, the Americas and Oceania, with names.',
      'A world capitals quiz with answers to practise before you play.',
    ],
    about: [
      'Geography is the category where studying pays off fastest. There are only 194 flags and capitals to learn, and the look-alikes (Chad and Romania, Monaco and Indonesia, Slovenia and Slovakia) decide most rounds.',
    ],
    faq: [
      ['How many countries are in the flag quiz?', 'All 194: the 193 UN member states plus Vatican City, grouped by continent.'],
      ['Can I learn the flags first?', 'Yes. The flag pages list every flag of each continent with the country name.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'multiplayer-games',
    name: 'Multiplayer games',
    title: 'Free Multiplayer Browser Games – Live 1v1 Brain Duels',
    description:
      'Free multiplayer games in your browser, no download: play live 1v1 against real people in trivia, flags, chess puzzles, map quiz and 12 more brain games.',
    h1: 'Free multiplayer games in your browser',
    intro:
      'Duel is a real-time multiplayer game: you are matched with another person in seconds and play three short brain games against each other, live. It works on any phone, tablet or computer with a browser.',
    how: [
      'Press Play to be matched with a live player of similar rating, usually within seconds.',
      `Three rounds on three different games, drawn from: ${GAMES_SENTENCE}.`,
      'Both players get exactly the same questions at the same time, and the server keeps the score.',
      'Win two rounds to win the duel and climb the rating and the leagues.',
    ],
    about: [
      'Many browser multiplayer games are shooters or io games. Duel is a multiplayer game for your head: quick to learn, never the same twice, and fair, because nobody gets an easier question.',
      'Want to play someone you know instead of a stranger? Create a private room and send the link: you can play as many games as you like together.',
    ],
    faq: [
      ['Do I play against real people?', 'Yes. Play looks for a live player first. If nobody of your level is free within a few seconds, you play a recorded round of a real player or a computer opponent, and the game tells you which.'],
      ['Does it work on mobile?', 'Yes, on any modern phone, tablet or PC browser, and you can add it to your home screen like an app.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'games-to-play-with-friends',
    name: 'Games to play with friends',
    title: 'Online Games to Play With Friends – Free, No Download',
    description:
      'Send a link and play a friend live: trivia, flags, chess puzzles, map quiz, mini golf and more. Free online games to play with friends, on phone or PC.',
    h1: 'Online games to play with friends',
    intro:
      'Create a private room, send the link to a friend on WhatsApp, Discord or anywhere, and play each other live in short brain games. No download, no account needed, and friend games never count toward the daily limit.',
    how: [
      'Open 1v1game.net, choose Play a friend and create a room.',
      'Share the link or the 5-character code; your friend joins straight from the browser.',
      'Each game is three rounds on three random games; the room keeps the running score between you.',
      'Rematch as many times as you like.',
    ],
    about: [
      'It works as a quick party game or a long-distance one: you can be in the same room or on different continents. Because the games change every time, you test each other on trivia, geography, logic and precision, not just one skill.',
      'Every result can be shared, so the loser can demand a rematch in the group chat.',
    ],
    faq: [
      ['Does my friend need an account?', 'No. They open the link and play as a guest straight away.'],
      ['Is it free?', 'Yes. Friend games are free and unlimited.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'daily-quiz',
    name: 'Daily quiz',
    title: 'Daily Quiz Challenge – Same 3 Games for Everyone, Every Day',
    description:
      'A new daily challenge every day: the same three brain games for every player, one try, a streak to keep and a daily leaderboard. Free, in your browser.',
    h1: 'The daily quiz challenge',
    intro:
      'Every day a new challenge appears: three games, the same for every player in the world. You get one try, your score goes on the day’s leaderboard, and playing every day builds your streak.',
    how: [
      'Open the Daily card on the home screen and play the day’s three games against the clock.',
      'Everyone gets the same questions, so the daily leaderboard compares you with every other player.',
      'One attempt per day; come back tomorrow for a new one and keep your streak alive.',
      'The daily challenge is free and never counts toward the daily limit of ranked duels.',
    ],
    about: [
      'Like the word games that everyone plays once a day, the daily challenge is short, the same for everybody and easy to compare: send your score to friends and see who did better on the same questions.',
    ],
    faq: [
      ['When does the new challenge start?', 'Every day at midnight, Romanian time (22:00 UTC in winter, 21:00 UTC in summer).'],
      ['Can I play it again?', 'No, one try per day, so every score on the leaderboard is a first try.'],
      ...COMMON_FAQ,
    ],
  },
  {
    slug: 'free-online-games',
    name: 'Free online games',
    title: 'Free Online Games, No Download – 16 Quick Brain Games',
    description:
      'Free online games that run in any browser with nothing to install: trivia, flag quiz, map quiz, chess puzzles, Rubik’s Cube, mini golf and more, 1v1.',
    h1: 'Free online games, no download',
    intro:
      'Sixteen quick brain games in one free site: no download, no install, no sign-up needed. Open the page, press Play and you are in a live 1v1 duel within seconds, on phone or PC.',
    how: [
      `The games: ${GAMES_SENTENCE}.`,
      'Each duel is three rounds of about a minute and a half; a whole game takes around five minutes.',
      'Guests can play right away; a free account (nickname and password, no email) keeps your rating.',
      'Ads keep it free; there is an optional one-time Premium with no ads and unlimited ranked duels.',
    ],
    about: [
      'Short sessions are the point: one duel fits in a coffee break, and because the three games are drawn at random, each one feels different. If you only like one kind of game, practice mode lets you play it alone, and private rooms let you play friends.',
    ],
    faq: [
      ['Do I need to install anything?', 'No. Everything runs in the browser; you can optionally add it to your home screen.'],
      ['Are the games really free?', 'Yes. Five ranked duels a day are free, and friend games, practice and the daily challenge are free and unlimited.'],
      ...COMMON_FAQ,
    ],
  },
];

const ALL_PAGES = [...TOPIC_PAGES, HOW_TO_PLAY, ...KEYWORD_PAGES];

const PAGE_CSS = `
*{box-sizing:border-box}body{margin:0;background:#ffeecc;color:#46425e;font:16px/1.6 Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
a{color:#15788c}main,header,footer{max-width:720px;margin:0 auto;padding:0 20px}
header{display:flex;align-items:center;justify-content:space-between;padding-top:20px}
.logo{font-weight:800;font-size:22px;letter-spacing:-.03em;color:#46425e;text-decoration:none}
.dots{display:inline-flex;gap:5px;margin-right:8px;vertical-align:middle}.dots i{width:9px;height:9px;border-radius:50%;display:block}
h1{font-size:clamp(32px,7vw,48px);line-height:1.1;letter-spacing:-.03em;margin:40px 0 16px}
h2{font-size:20px;margin:36px 0 8px;letter-spacing:-.01em}.lead{font-size:18px;color:#5e5a75}
.cta{display:inline-block;background:#15788c;color:#ffeecc;text-decoration:none;font-weight:600;padding:14px 28px;border-radius:16px;margin:24px 0}
.cta:hover{background:#11606f}ul{padding-left:20px}li{margin:6px 0}
.card{background:#fff8e6;border:1px solid #ecd9b4;border-radius:20px;padding:4px 20px;margin-top:12px}
.topics{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:12px}
.topics a{background:#fff8e6;border:1px solid #ecd9b4;border-radius:16px;padding:14px;text-decoration:none;color:#46425e;font-weight:600}
.topics a:hover{border-color:#dcc59a}footer{color:#67637d;font-size:14px;padding:48px 20px 32px}
details{border-top:1px solid #ecd9b4;padding:12px 0}details:first-child{border-top:0}summary{font-weight:600;cursor:pointer}
header{flex-wrap:wrap;gap:8px}nav.top{display:flex;gap:16px;align-items:center;font-size:14px;font-weight:600}nav.top a{color:#5e5a75;text-decoration:none}nav.top a.play{color:#d94a55}
footer nav.foot{display:flex;flex-wrap:wrap;gap:4px 12px;margin-bottom:10px}footer nav.foot a{color:#67637d}footer nav.foot strong{color:#5e5a75;margin-right:4px}
.crumbs{font-size:13px;color:#67637d;margin-top:28px}.crumbs a{color:#67637d}
ol.qs{padding-left:0;list-style:none;counter-reset:q}ol.qs>li{counter-increment:q;background:#fff8e6;border:1px solid #ecd9b4;border-radius:16px;padding:14px 16px;margin:10px 0}
ol.qs>li h3{font-size:16px;margin:0 0 8px;line-height:1.4}ol.qs>li h3::before{content:counter(q) ". ";color:#67637d}
ol.opts{list-style:upper-alpha;margin:0 0 6px;padding-left:22px;color:#5e5a75}ol.opts li{margin:2px 0}
.diff{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#c8705f;margin-left:6px}
ol.qs details{border:0;padding:4px 0 0}ol.qs summary{color:#15788c;font-size:14px}.ans{font-weight:700;color:#15788c}
.flags{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:12px}
.flags div{background:#fff8e6;border:1px solid #ecd9b4;border-radius:14px;padding:10px;display:flex;align-items:center;gap:10px;font-weight:600;font-size:14px}
img.flag{width:44px;height:33px;border-radius:5px;object-fit:cover;box-shadow:0 0 0 1px rgb(0 0 0 / .1)}`;

function pageHtml(p: TopicPage): string {
  const base = publicUrl();
  const url = `${base}/${p.slug}`;
  const others = ALL_PAGES.filter((o) => o.slug !== p.slug);
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '1v1game', item: `${base}/` },
        { '@type': 'ListItem', position: 2, name: p.name, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];
  const quizHub =
    ['trivia', 'quiz-games', 'trivia-games', '1v1-games', 'brain-games', '2-player-games', 'timeline-game', 'estimation-game'].includes(p.slug)
      ? `<h2>Practice quizzes with answers</h2><p>Warm up with free quizzes by topic: <a href="/quiz">all quizzes</a>, <a href="/general-knowledge-questions/">general knowledge</a>, <a href="/quiz/history">history</a>, <a href="/quiz/geography">geography</a>, <a href="/quiz/science">science</a>, <a href="/quiz/football">football</a>, <a href="/quiz/world-capitals/">world capitals</a>, <a href="/quiz/space/">space</a> and more, or the <a href="/quiz-of-the-day/">quiz of the day</a>.</p>`
      : ['flag-quiz', 'geography-games'].includes(p.slug)
        ? `<h2>Flags by continent</h2><nav class="topics">${FLAG_REGION_PAGES.map((r) => `<a href="/flag-quiz/${r.id}">Flags of ${esc(r.name)}</a>`).join('')}${hasPack() ? '<a href="/flag-quiz/north-america/">Flags of North America</a><a href="/flag-quiz/south-america/">Flags of South America</a>' : ''}</nav>`
        : '';
  const body = `<h1>${esc(p.h1)}</h1>
<p class="lead">${esc(p.intro)}</p>
<a class="cta" href="/">Play now — it’s free</a>
<h2>How it works</h2>
<ul>${p.how.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
${p.about?.length ? `<h2>About ${esc(p.name)}</h2>${p.about.map((a) => `<p>${esc(a)}</p>`).join('')}` : ''}
${p.tips?.length ? `<h2>Tips to win</h2><ul>${p.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
${quizHub}
<h2>Questions</h2>
<div class="card">${p.faq.map(([q, a]) => `<details open><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div>
<h2>More ways to duel</h2>
<nav class="topics">${others.map((o) => `<a href="/${o.slug}">${esc(o.name)}</a>`).join('')}</nav>`;
  return shell({ path: `/${p.slug}`, title: p.title, description: p.description, bodyHtml: body, jsonLd: ld });
}

/** Shared HTML template for all crawlable pages: meta, social cards, nav, footer with internal links. */
export function shell(o: {
  path: string;
  title: string;
  description: string;
  bodyHtml: string;
  jsonLd?: object[];
  extraCss?: string;
  brand?: boolean;
}): string {
  const base = publicUrl();
  const url = `${base}${o.path}`;
  // Google shows ~60 characters: add the brand only when it still fits.
  const title = o.brand === false || o.title.length + ' | 1v1game'.length > 60 ? o.title : `${o.title} | 1v1game`;
  const ld = o.jsonLd?.length ? `<script type="application/ld+json">${JSON.stringify(o.jsonLd).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(o.description)}">
<link rel="canonical" href="${url}">
${hreflangTags(o.path)}
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="theme-color" content="${SITE.themeColor}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="1v1game">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${base}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${base}/og.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap" rel="stylesheet">
<style>${PAGE_CSS}${o.extraCss ?? ''}</style>
${ld}
</head>
<body>
<header><a class="logo" href="/"><span class="dots"><i style="background:#00b9be"></i><i style="background:#ffb0a3"></i><i style="background:#ff6973"></i></span>Duel</a>
<nav class="top"><a href="/quiz">Quizzes</a><a href="/flag-quiz">Flags</a><a href="/how-to-play">How to play</a><a href="/" class="play">Play free →</a></nav></header>
<main>
${o.bodyHtml}
</main>
<footer>
${hasPack() ? FOOTER_LANG_LINKS : ''}
<nav class="foot"><strong>Games</strong> <a href="/trivia">Trivia duel</a> <a href="/chess-puzzles">Chess puzzles</a> <a href="/flag-quiz">Flag quiz</a> <a href="/rubiks-cube">Rubik’s Cube</a> <a href="/split-the-shape">Split the shape</a> <a href="/color-game">Guess the color</a> <a href="/mini-golf">Mini golf</a> <a href="/timeline-game">Timeline</a> <a href="/estimation-game">Estimation game</a> <a href="/guess-the-year">Guess the year</a> <a href="/price-guessing-game">Price game</a> <a href="/followers-game">Followers game</a> <a href="/map-quiz">Map quiz</a> <a href="/guess-the-country">Guess the country</a> <a href="/history-photo-quiz">History photo quiz</a> <a href="/car-quiz">Car quiz</a></nav><p>© ${new Date().getFullYear()} Duel on 1v1game.net · 1v1 brain games in your browser · <a href="/about">About</a> · <a href="/contact">Contact</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p>
</footer>
</body>
</html>`;
}

const FOOTER_LANG_LINKS = `<nav class="foot" aria-label="Languages"><strong>Languages</strong> <a href="/" hreflang="en" lang="en">English</a> <a href="/es/" hreflang="es" lang="es">Español</a> <a href="/pt/" hreflang="pt" lang="pt">Português</a> <a href="/fr/" hreflang="fr" lang="fr">Français</a> <a href="/de/" hreflang="de" lang="de">Deutsch</a> <a href="/it/" hreflang="it" lang="it">Italiano</a> <a href="/ro/" hreflang="ro" lang="ro">Română</a> <a href="/pl/" hreflang="pl" lang="pl">Polski</a> <a href="/tr/" hreflang="tr" lang="tr">Türkçe</a></nav>`;

export function homeJsonLd(): string {
  const base = publicUrl();
  const ld = [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: '1v1game', alternateName: ['1v1 game', '1v1game.net', 'Duel'], url: `${base}/`, description: SITE.description },
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: '1v1game',
      url: `${base}/`,
      logo: `${base}/icon-512.png`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'VideoGame',
      name: '1v1game',
      alternateName: SITE.name,
      url: `${base}/`,
      description: SITE.description,
      image: `${base}/og.png`,
      genre: ['Trivia', 'Puzzle', 'Educational'],
      gamePlatform: ['Web browser', 'Android', 'iOS'],
      playMode: 'MultiPlayer',
      applicationCategory: 'GameApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
  ];
  return JSON.stringify(ld).replace(/</g, '\\u003c');
}

/**
 * client/dist/index.html with the public URL, structured data and runtime config filled in, plus the
 * sha256 of the inline config script so the Content-Security-Policy can allow exactly that script.
 */
const adsenseMeta = () => {
  const c = process.env.ADSENSE_CLIENT;
  return c && /^ca-pub-\d+$/.test(c) ? `<meta name="google-adsense-account" content="${c}">` : '';
};

export function makeIndexRenderer(distDir: string): () => { html: string; inlineScriptHash: string } {
  let cached: { html: string; inlineScriptHash: string } | null = null;
  return () => {
    if (cached) return cached;
    const tpl = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
    const configScript = `window.__DUEL__=${JSON.stringify(clientConfig()).replace(/</g, '\\u003c')}`;
    const html = tpl
      .replaceAll('__PUBLIC_URL__', publicUrl())
      .replace('<!--HOME_JSONLD-->', `${hreflangTags('/')}\n<script type="application/ld+json">${homeJsonLd()}</script>`)
      .replace('<!--DUEL_CONFIG-->', `<script>${configScript}</script>`)
      // AdSense site ownership (the ad script itself loads later, only for players who see ads).
      .replace('</head>', adsenseMeta() + '</head>');
    cached = { html, inlineScriptHash: scriptHash(configScript) };
    return cached;
  };
}

/** The About, Contact, Privacy and Terms pages: plain server-rendered HTML in the same style as the game pages. */
function legalPage(p: string, title: string, desc: string, body: string): string {
  const base = publicUrl();
  const nav = [['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy'], ['/terms', 'Terms']]
    .map(([h, t]) => (h === p ? `<b>${t}</b>` : `<a href="${h}">${t}</a>`)).join(' · ');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Duel, 1v1 brain games</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${base}${p}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website"><meta property="og:site_name" content="1v1game"><meta property="og:title" content="${title} | 1v1game"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${base}${p}"><meta property="og:image" content="${base}/og.png"><meta name="twitter:card" content="summary_large_image"><style>${PAGE_CSS}
.legal h2{margin-top:28px}.legal ul{padding-left:20px;line-height:1.6}.legal li{margin:4px 0}.legal table{border-collapse:collapse;width:100%;font-size:14px;margin-top:8px}.legal td,.legal th{border:1px solid #0002;padding:6px 8px;text-align:left;vertical-align:top}
.cform{display:grid;gap:12px;margin-top:16px}.cform label{display:grid;gap:4px;font-weight:600;font-size:14px}.cform input,.cform select,.cform textarea{font:inherit;padding:10px 12px;border-radius:12px;border:1px solid #0003;background:#fff;color:#14151a}
.cform button{font:inherit;font-weight:700;padding:12px 18px;border:0;border-radius:999px;background:#ff6973;color:#fff;cursor:pointer;justify-self:start}.hp{position:absolute;left:-9999px}.note{padding:12px 14px;border-radius:12px;background:#00b9be22}</style></head><body>
<header><a class="logo" href="/"><span class="dots"><i style="background:#00b9be"></i><i style="background:#ffb0a3"></i><i style="background:#ff6973"></i></span>Duel</a></header>
<main class="legal"><h1>${title}</h1>${body}
<p class="lead" style="font-size:14px;margin-top:32px">${nav}</p>
</main><footer>© ${new Date().getFullYear()} Duel on 1v1game.net · <a href="/">Play</a> · ${nav}</footer></body></html>`;
}

const UPDATED = '3 December 2026';
const sec = (h: string, ...ps: string[]) => `<h2>${h}</h2>` + ps.map((x) => (x.startsWith('<') ? x : `<p>${x}</p>`)).join('');
const ul = (...li: string[]) => `<ul>${li.map((x) => `<li>${x}</li>`).join('')}</ul>`;

function aboutHtml(): string {
  return legalPage('/about', 'About Duel', 'Duel (1v1game.net) is a free 1v1 brain game: guess the country, flags, trivia, chess puzzles and more against a real player, live, in your browser.', `
<p class="lead">Duel is a free, browser-based game where two people go head to head in short brain games, live. No download, no app store, nothing to install.</p>
${sec('How it works', 'You press Play and we match you with another player in seconds. A duel is best of three rounds; each round is a different mini game, picked at random from the ones in the game list. You can ban one game you do not like before the duel starts. Win and your rating goes up; climb through the leagues and onto the leaderboard.', 'If nobody is free at that moment, you may face a <b>ghost</b>, a real round another player recorded earlier and that replays move by move, or a bot, and the game always tells you which one it is. You can also challenge a friend with a link, play the daily challenge, or practise without affecting your rating.')}
${sec('The games', 'Geography (guess the country from a photo, pin it on the globe, flags), trivia in twelve categories, chess puzzles, a Rubik’s Cube race, mini golf, guess the year, timelines, estimates, price and follower guessing, colour matching and shape splitting. Questions and photos are checked by hand against reliable sources (Wikipedia and Wikimedia Commons, official statistics, record books). If you spot a mistake, <a href="/contact">tell us</a> and we fix it.')}
${sec('Free and Premium', `Duel is free to play: free accounts get ${FREE_DAILY_DUELS} ranked duels a day, and friend duels, the daily challenge and practice never count towards that. The game is paid for by ads: banners on the home and results screens, sometimes a full-screen ad between two duels, and optional short video ads you can choose to watch for an extra duel. Never during a round. Premium is an optional one-time purchase (${PREMIUM_PRICE}, no subscription) that removes ads and the daily limit and adds cosmetic extras. It never makes you stronger in a duel.`)}
${sec('Fair play', 'Everyone in a duel gets the same questions at the same time, and the server checks every answer and keeps the score, so the result cannot be changed from the browser. Accounts that cheat, abuse other players or use offensive nicknames are removed.')}
${sec('Who makes it', 'Duel is an independent project, built and run by a small independent developer in the European Union. It is not affiliated with any of the brands, people, films, games or organisations that appear in its questions. Photos come from Wikimedia Commons under their free licences, and flags and maps are public domain.')}
${sec('Get in touch', 'Ideas, bug reports, a wrong answer, or a business question: use the <a href="/contact">contact form</a>. We read every message.')}`);
}

function contactHtml(q: Record<string, unknown> = {}): string {
  const notice = q.sent ? '<p class="note">Thanks, your message was sent. If you left an email address, we will reply there.</p>'
    : q.error === 'limit' ? '<p class="note">Too many messages from your connection in the last hour. Please try again later.</p>'
    : q.error ? '<p class="note">Please write a message first.</p>' : '';
  return legalPage('/contact', 'Contact', 'Contact the Duel team: questions, bug reports, wrong answers, account deletion, Premium and business enquiries.', `
<p class="lead">Questions, a bug, a wrong answer in a quiz, or a request about your data: write to us here. We usually answer within a few days, and always within 30 days for privacy requests.</p>
${notice}
<form class="cform" method="post" action="/contact">
<label>Topic<select name="topic">${TOPICS.map((t) => `<option>${t}</option>`).join('')}</select></label>
<label>Your name or in-game nickname (optional)<input name="name" maxlength="80" autocomplete="nickname"></label>
<label>Email to reply to (optional; needed if you want an answer)<input name="reply_to" type="email" maxlength="200" autocomplete="email"></label>
<label>Message<textarea name="message" rows="7" maxlength="4000" required minlength="5"></textarea></label>
<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
<button type="submit">Send message</button>
</form>
<p style="font-size:14px;margin-top:12px">What you write here is stored on our server only to answer you, and deleted when it is no longer needed. See the <a href="/privacy">Privacy Policy</a>.</p>
${sec('Before you write', ul(
    '<b>Delete my account:</b> pick “Account or data deletion” and give your nickname. We delete the account, its ratings and its duels.',
    '<b>Wrong question or answer:</b> tell us the game and the question; we check the source and fix it.',
    '<b>Premium:</b> receipts and refunds are handled by Stripe, which sends the receipt by email; include the order number if you have it.',
  ))}`);
}

function privacyHtml(): string {
  return legalPage('/privacy', 'Privacy Policy', 'How Duel (1v1game.net) handles your data: nickname, game results, analytics, cookies, advertising with Google AdSense, payments and your rights under the GDPR.', `
<p class="lead">Short version: we store what the game needs to work, we measure how the game is used so we can improve it, we show ads to free players, and we never sell your data.</p>
<p>This policy covers the website and game at 1v1game.net (“Duel”, “we”). Duel is run by an independent developer in the European Union, who is the data controller. You can reach us through the <a href="/contact">contact form</a>. Last updated: ${UPDATED}.</p>
${sec('What we collect and why',
    `<table><tr><th>Data</th><th>Why</th><th>Legal basis (GDPR)</th></tr>
<tr><td>Nickname, avatar, a hashed password if you create an account (never the password itself)</td><td>Your account and showing you to opponents</td><td>Contract (providing the game)</td></tr>
<tr><td>Guest token saved in your browser</td><td>Letting you play without an account</td><td>Contract</td></tr>
<tr><td>Ratings, league, duel results, answers and moves</td><td>Matchmaking, scores, leaderboard, replays as a “ghost” opponent (shown with your nickname)</td><td>Contract</td></tr>
<tr><td>Game and page events (for example “duel finished”, with score and rating change), linked to your account number</td><td>Understanding which games people like and fixing problems</td><td>Legitimate interest</td></tr>
<tr><td>A one-way salted hash of your IP address and the country it belongs to</td><td>Counting unique visitors and countries, preventing abuse</td><td>Legitimate interest</td></tr>
<tr><td>Cookies for Google Analytics, Microsoft Clarity and session recordings</td><td>Detailed usage statistics</td><td>Consent (only if you accept)</td></tr>
<tr><td>Ad cookies and identifiers set by Google</td><td>Showing ads to free players</td><td>Consent where required (EU, EEA, UK, Switzerland)</td></tr>
<tr><td>Order number, amount and account of a Premium purchase</td><td>Unlocking Premium</td><td>Contract, legal obligation (accounting)</td></tr>
<tr><td>Messages sent through the contact form</td><td>Answering you</td><td>Legitimate interest</td></tr></table>`,
    'We do not ask for your real name, date of birth, address or phone number, and we never ask for your email address to play.')}
${sec('Guests', 'Guests get a random nickname and a token saved in their browser. Guest data stays on our server until it is cleaned up; guests never appear on the leaderboard.')}
${sec('Analytics and statistics',
    'We use these tools to see how the game is used. None of them receives your email address or password.',
    ul(
      '<b>Umami</b>: cookieless page and event counts, no personal data stored.',
      '<b>PostHog</b> (EU hosting): product analytics and error reports, sent through our own domain. Without your consent it keeps no cookie and nothing in your browser between visits. With consent it may also record anonymised sessions (what you tap on screen; everything you type is hidden).',
      '<b>Google Analytics 4</b> and <b>Microsoft Clarity</b>: only load after you accept them in the cookie banner.',
      '<b>Our own server statistics</b>: an internal, password-protected admin page shows totals only, such as people online, visits per day and hour, countries (from the IP hash above, looked up offline), duels per game and the top players. The raw IP address is never stored.',
    ),
    'You can withdraw consent at any time by clearing this site’s data in your browser; the banner then asks again.')}
${sec('Advertising (Google AdSense)',
    'Free players may see ads from Google AdSense: banners on the home and results screens, at most one full-screen ad every few minutes between two duels, rewarded video ads that the player chooses to watch for an extra free duel, and a short rewarded ad before every third game with a friend (if no ad is available, the game just starts). Never during a round, and never for Premium players. Google, as a third-party vendor, uses cookies to serve ads on this site. Google’s use of advertising cookies enables it and its partners to serve ads based on your visits to this and other websites.',
    'In the EU, EEA, UK and Switzerland, Google asks for your consent first through its own certified consent message; if you decline, only non-personalised or limited ads are shown. You can opt out of personalised advertising at <a href="https://adssettings.google.com" rel="nofollow">Google Ads Settings</a>, and learn more at <a href="https://policies.google.com/technologies/partner-sites" rel="nofollow">how Google uses information from sites that use its services</a> or opt out of third-party vendors at <a href="https://www.aboutads.info/choices/" rel="nofollow">aboutads.info</a>.')}
${sec('Cookies and browser storage', ul(
    '<b>Strictly necessary</b> (no consent needed): your login or guest token, sound and settings, and your cookie choice, kept in local storage; the admin login cookie (only for the site owner).',
    '<b>Analytics</b> (consent): Google Analytics, Microsoft Clarity and PostHog cookies.',
    '<b>Advertising</b> (consent where required): Google AdSense and its partners.',
  ))}
${sec('Premium and payments', 'Premium is a one-time purchase handled by Stripe, which acts as the seller (merchant of record): it collects your payment details, email and billing country and handles taxes, receipts and refunds under its own privacy policy. We only receive the order number, the amount and the account it was bought for. We never see your card number.')}
${sec('Who we share data with', 'Only with the services that run the game for us, each under its own data protection terms: Railway (hosting), PostHog, Umami, Google (Analytics and AdSense), Microsoft (Clarity) and Stripe (payments). Some of them may process data outside the EU under the European Commission’s standard contractual clauses or the EU–US Data Privacy Framework. We never sell or rent personal data.')}
${sec('How long we keep it', 'Account data is kept while the account exists. Guest data and IP hashes are cleaned up after a period of inactivity. Analytics events are kept for at most 2 years. Contact messages are deleted once they are no longer needed. Purchase records are kept as long as accounting law requires.')}
${sec('Your rights', 'Under the GDPR you can ask for a copy of your data, correct it, delete it, restrict or object to its use, and take it with you. Write to us through the <a href="/contact">contact form</a> (topic “Account or data deletion”) and we answer within 30 days. You can also complain to your local data protection authority; in Romania that is the ANSPDCP (dataprotection.ro). California residents: we do not sell or share personal information for money.')}
${sec('Children', 'Duel is a general-audience game, not directed at children under 13, and we do not knowingly collect personal data from them beyond a nickname. If you believe a child has given us personal data, contact us and we delete it.')}
${sec('Changes', 'If we change this policy we update the date at the top of this page; important changes are also announced in the game.')}`);
}

function termsHtml(): string {
  return legalPage('/terms', 'Terms of Service', 'The rules for using Duel (1v1game.net): accounts, fair play, Premium, ads, content and liability.', `
<p class="lead">By playing Duel at 1v1game.net you agree to these terms. They are written to be read, so please do.</p>
<p>Last updated: ${UPDATED}. Questions: <a href="/contact">contact form</a>.</p>
${sec('1. The service', 'Duel is a free online game where players compete in short 1v1 brain games. We may add, change or remove games, features and questions at any time, and the service may sometimes be unavailable for maintenance or because of problems outside our control.')}
${sec('2. Accounts', 'You can play as a guest or create an account with a nickname and password. Keep your password to yourself; you are responsible for what happens on your account. One person may not use several accounts to boost a rating. You must be old enough to agree to these terms where you live, or have a parent’s or guardian’s permission.')}
${sec('3. Fair play and behaviour', 'Do not:', ul(
    'cheat, use bots, scripts, search engines or other help during a duel, or deliberately lose to raise another account’s rating;',
    'pick nicknames that are offensive, hateful, sexual, impersonate someone or advertise something;',
    'attack, overload, reverse-engineer or scrape the service, or try to reach parts of it you are not allowed to (such as the admin pages);',
    'use the game to break any law.',
  ), 'We may reset ratings, rename, suspend or delete accounts that break these rules, without notice in serious cases.')}
${sec('4. Premium', `Premium is a one-time purchase (${PREMIUM_PRICE} or the local equivalent shown at checkout) sold and handled by Stripe as merchant of record, whose terms also apply to the payment. It unlocks unlimited ranked duels, no ads and cosmetic extras on the account it was bought for, for as long as Duel runs. It gives no advantage in a duel and is not transferable. If you are in the EU and Premium is unlocked straight away, you agree that it starts immediately and that the 14-day withdrawal right ends once it is unlocked; if something does not work, contact us and we will make it right or refund you. An account removed for cheating or abuse loses Premium without a refund.`)}
${sec('5. Ads', 'Free players see ads on some screens and between duels, provided by Google AdSense. Rewarded ads are optional: watching one to the end gives one extra ranked duel that day (limited per day); the reward has no monetary value. Blocking ads is your choice, but some features may ask you to allow them, because ads pay for the free game. We are not responsible for the content of third-party ads or the sites they link to.')}
${sec('6. Content', 'The game, its code, design and questions belong to Duel. Photos are used under their free licences (mostly Wikimedia Commons) and are credited where shown; flags and maps are public domain; trademarks and names in questions belong to their owners and appear only as quiz facts. You keep the rights to your nickname; by playing you allow us to show your nickname, results and recorded rounds to other players in the game.')}
${sec('7. Accuracy', 'We check questions and answers carefully, but facts change and mistakes happen. Results, ratings and leaderboards are for fun and have no monetary value. If you find an error, tell us and we fix it.')}
${sec('8. Liability', 'The game is provided “as is”. To the extent the law allows, we are not liable for indirect losses, lost data, lost ratings or interruptions of the service. Nothing in these terms limits rights you have as a consumer that cannot be limited by law.')}
${sec('9. Ending', 'You can stop playing and ask us to delete your account at any time through the contact form. We may close the service; if we do, we will announce it in the game first.')}
${sec('10. Law', 'These terms are governed by Romanian and European Union law. If you are a consumer, you also keep the protection of the mandatory laws of the country where you live, and you can use the EU’s online dispute resolution or your local courts.')}
${sec('11. Changes', 'We may update these terms; the date at the top shows the latest version. If you keep playing after a change, the new terms apply.')}`);
}

/**
 * IndexNow key (public by design: search engines fetch /<key>.txt to confirm we own the site).
 * Lets us notify Bing, Yandex, Seznam, Naver… the moment pages change (see server/scripts/indexnow.ts).
 */
export const INDEXNOW_KEY = process.env.INDEXNOW_KEY || '7c1e9f4a2b6d48e0a3f5c8d1e2b7a940';

/** Every crawlable page, for the sitemap and IndexNow. */
export function sitePaths(extra: string[] = []): { path: string; priority: string; changefreq: string }[] {
  return [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/quiz', priority: '0.9', changefreq: 'weekly' },
    ...extra.filter((p) => p !== '/quiz').map((p) => ({ path: p, priority: p.startsWith('/quiz/') ? '0.8' : '0.7', changefreq: 'weekly' })),
    ...ALL_PAGES.map((p) => ({ path: `/${p.slug}`, priority: '0.8', changefreq: 'monthly' })),
    { path: '/about', priority: '0.4', changefreq: 'monthly' },
    { path: '/contact', priority: '0.3', changefreq: 'yearly' },
    { path: '/privacy', priority: '0.2', changefreq: 'yearly' },
    { path: '/terms', priority: '0.2', changefreq: 'yearly' },
  ];
}

export function mountSeo(app: express.Express, extraPaths: () => string[] = () => []) {
  app.get('/privacy', (_req, res) => res.type('html').send(privacyHtml()));
  app.get('/terms', (_req, res) => res.type('html').send(termsHtml()));
  app.get('/about', (_req, res) => res.type('html').send(aboutHtml()));
  app.get('/contact', (req, res) => res.type('html').send(contactHtml(req.query)));
  app.get(`/${INDEXNOW_KEY}.txt`, (_req, res) => res.type('text/plain').send(INDEXNOW_KEY));

  // Digital Asset Links: lets the Google Play (TWA) version open full screen without a URL bar.
  // Set TWA_PACKAGE (e.g. app.duel.twa) and TWA_SHA256 (signing key fingerprint, comma-separated) on Railway.
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const pkg = process.env.TWA_PACKAGE;
    const fps = (process.env.TWA_SHA256 ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    res.json(
      pkg && fps.length
        ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fps } }]
        : [],
    );
  });

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\nAllow: /api/guest\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${publicUrl()}/sitemap_index.xml\nSitemap: ${publicUrl()}/sitemap.xml\n${hasPack() ? `Sitemap: ${publicUrl()}/sitemap-i18n.xml\n` : ''}Sitemap: ${publicUrl()}/sitemap-images.xml\n`);
  });

  app.get('/sitemap.xml', (_req, res) => {
    const base = publicUrl();
    // lastmod = when this version was deployed (content only changes with a deploy).
    const urls = sitePaths(extraPaths());
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
        .map((u) => `  <url><loc>${base}${u.path}</loc><lastmod>${DEPLOYED_AT}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`)
        .join('\n')}\n</urlset>\n`,
    );
  });

  for (const p of ALL_PAGES) {
    app.get(`/${p.slug}`, (_req, res) => {
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.type('html').send(pageHtml(p));
    });
  }
}

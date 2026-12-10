/* © 2026 Huba Rahman. All rights reserved. Do not copy, reuse or sell. */
// Talks to free public databases to look titles up and find suggestions.
// Only the words you search for are sent. Your list never leaves the device.
//   AniList  - anime, manga, manhwa, webtoon (free, no key)
//   TVmaze   - TV shows (free, no key, CC BY-SA)
//   TMDB     - movies, and TV suggestions (free personal key, typed in Settings)

const ANILIST_URL = 'https://graphql.anilist.co';
const TVMAZE_URL = 'https://api.tvmaze.com';
const TMDB_URL = 'https://api.themoviedb.org/3';
const TMDB_IMG = 'https://image.tmdb.org/t/p/w342';
const TMDB_KEY_STORE = STORE_KEY + '.tmdbKey';

class LookupError extends Error {}

function getTmdbKey() {
  try { return localStorage.getItem(TMDB_KEY_STORE) || ''; } catch (e) { return ''; }
}

function setTmdbKey(key) {
  try {
    if (key) localStorage.setItem(TMDB_KEY_STORE, key);
    else localStorage.removeItem(TMDB_KEY_STORE);
  } catch (e) {}
}

async function fetchJson(url, options, label) {
  let res;
  try {
    res = await fetch(url, options);
  } catch (e) {
    throw new LookupError(`Could not reach ${label}. Check your internet connection.`);
  }
  if (res.status === 429) throw new LookupError(`${label} says too many searches. Wait a minute and try again.`);
  if (res.status === 401) throw new LookupError(`${label} did not accept your key. Check it in Menu → Settings.`);
  if (!res.ok) throw new LookupError(`${label} had a problem (error ${res.status}). Try again later.`);
  return res.json();
}

// ---------- AniList ----------

const AL_FIELDS = 'id type format status genres episodes chapters volumes countryOfOrigin isAdult title{romaji english} coverImage{large} siteUrl startDate{year} description(asHtml:false)';

// Turn a short HTML blurb (from AniList or TVmaze) into plain text for the summary.
function stripHtml(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

const AL_FORMATS = { TV: 'TV series', TV_SHORT: 'Short series', MOVIE: 'Anime movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'Web series', MUSIC: 'Music', MANGA: 'Comic', NOVEL: 'Novel', ONE_SHOT: 'One shot' };

async function anilistQuery(query, variables) {
  const json = await fetchJson(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, variables }),
  }, 'AniList');
  if (!json.data) throw new LookupError('AniList had a problem. Try again later.');
  return json.data;
}

function fromAniList(m) {
  const isAnime = m.type === 'ANIME';
  const type = isAnime ? 'anime' : m.countryOfOrigin === 'KR' ? 'manhwa' : 'manga';
  const tags = [];
  if (m.countryOfOrigin === 'CN') tags.push(isAnime ? 'Donghua' : 'Manhua');
  const english = m.title.english || '';
  const romaji = m.title.romaji || '';
  return {
    name: english || romaji,
    altName: english && romaji && english.toLowerCase() !== romaji.toLowerCase() ? romaji : '',
    type,
    cover: m.coverImage?.large || '',
    total: (isAnime ? m.episodes : m.chapters) || null,
    ongoing: m.status === 'RELEASING',
    year: m.startDate?.year || '',
    extra: AL_FORMATS[m.format] || '',
    tags,
    genres: m.genres || [],
    volumes: isAnime ? null : m.volumes || null,
    synopsis: stripHtml(m.description || ''),
    source: { site: 'anilist', id: String(m.id), url: m.siteUrl },
  };
}

async function searchAniList(q, mediaType) {
  const data = await anilistQuery(
    `query($s:String,$t:MediaType){Page(perPage:10){media(search:$s,type:$t,sort:SEARCH_MATCH,isAdult:false){${AL_FIELDS}}}}`,
    { s: q, t: mediaType });
  return data.Page.media.map(fromAniList);
}

// Suggestions for several AniList titles in one request.
// Returns a Map: AniList id -> list of suggested items.
async function anilistRecs(ids) {
  const data = await anilistQuery(
    `query($ids:[Int]){Page(perPage:25){media(id_in:$ids){id recommendations(perPage:10,sort:RATING_DESC){nodes{mediaRecommendation{${AL_FIELDS}}}}}}}`,
    { ids: ids.map(Number) });
  const out = new Map();
  for (const m of data.Page.media) {
    const recs = (m.recommendations?.nodes || [])
      .map(n => n.mediaRecommendation)
      .filter(r => r && !r.isAdult)
      .map(fromAniList);
    out.set(String(m.id), recs);
  }
  return out;
}

// ---------- TVmaze ----------

const DRAMA_TAGS = { Korean: 'K-drama', Chinese: 'C-drama', Japanese: 'J-drama', Thai: 'Thai drama', Turkish: 'Turkish drama' };

function fromTvmaze(s) {
  const tags = [];
  if (s.type === 'Scripted' && DRAMA_TAGS[s.language]) tags.push(DRAMA_TAGS[s.language]);
  return {
    name: s.name,
    altName: '',
    type: 'tv',
    cover: ((s.image && (s.image.medium || s.image.original)) || '').replace(/^http:/, 'https:'),
    total: null,
    ongoing: s.status === 'Running' || s.status === 'In Development',
    year: (s.premiered || '').slice(0, 4),
    extra: [s.language, s.network?.name || s.webChannel?.name].filter(Boolean).join(' · '),
    tags,
    genres: s.genres || [],
    synopsis: stripHtml(s.summary || ''),
    source: { site: 'tvmaze', id: String(s.id), url: s.url, imdb: s.externals?.imdb || '' },
  };
}

async function searchTvmaze(q) {
  const list = await fetchJson(`${TVMAZE_URL}/search/shows?q=${encodeURIComponent(q)}`, {}, 'TVmaze');
  return list.slice(0, 10).map(r => fromTvmaze(r.show));
}

// Seasons, episodes per season, total episodes, genres and whether it's still running.
async function tvmazeDetails(id) {
  const s = await fetchJson(`${TVMAZE_URL}/shows/${encodeURIComponent(id)}?embed=episodes`, {}, 'TVmaze');
  const eps = (s._embedded && s._embedded.episodes) || [];
  const perSeason = new Map();
  for (const e of eps) if (e.season > 0) perSeason.set(e.season, (perSeason.get(e.season) || 0) + 1);
  const seasons = [...perSeason.keys()].sort((a, b) => a - b);
  return {
    genres: s.genres || [],
    total: eps.length || null,
    ongoing: s.status === 'Running' || s.status === 'In Development',
    seasonCount: seasons.length || null,
    seasonEps: seasons.map(n => perSeason.get(n)),
  };
}

// ---------- TMDB ----------

function tmdbRequest(path, params = {}) {
  const key = getTmdbKey();
  if (!key) return Promise.reject(new LookupError('Movie lookup needs your free TMDB key. Add it in Menu → Settings.'));
  const url = new URL(TMDB_URL + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const headers = { Accept: 'application/json' };
  // The long "API Read Access Token" goes in a header; the short "API key" goes in the address.
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;
  else url.searchParams.set('api_key', key);
  return fetchJson(url.toString(), { headers }, 'TMDB');
}

function fromTmdb(r, kind) {
  const isMovie = kind === 'movie';
  return {
    name: isMovie ? r.title : r.name,
    altName: '',
    type: isMovie ? 'movie' : 'tv',
    cover: r.poster_path ? TMDB_IMG + r.poster_path : '',
    total: null,
    ongoing: false,
    year: ((isMovie ? r.release_date : r.first_air_date) || '').slice(0, 4),
    extra: isMovie ? 'Movie' : 'TV show',
    tags: [],
    genres: tmdbGenres(r),
    synopsis: (r.overview || '').trim(),
    source: { site: 'tmdb', kind, id: String(r.id), url: `https://www.themoviedb.org/${kind}/${r.id}` },
  };
}

async function searchTmdbMovies(q) {
  const data = await tmdbRequest('/search/movie', { query: q, include_adult: 'false' });
  return (data.results || []).slice(0, 10).map(r => fromTmdb(r, 'movie'));
}

async function testTmdbKey() {
  await tmdbRequest('/configuration');
}

// Suggestions for one movie or TV show (TV shows found on TVmaze are matched through their IMDb id).
async function tmdbRecsFor(title) {
  const src = title.source;
  let kind = src.kind || (title.type === 'movie' ? 'movie' : 'tv');
  let id = src.site === 'tmdb' ? src.id : null;
  if (!id && src.imdb) {
    const found = await tmdbRequest(`/find/${encodeURIComponent(src.imdb)}`, { external_source: 'imdb_id' });
    const hit = (found.tv_results || [])[0];
    if (hit) { id = String(hit.id); kind = 'tv'; }
  }
  if (!id) return [];
  const data = await tmdbRequest(`/${kind}/${encodeURIComponent(id)}/recommendations`);
  return (data.results || []).slice(0, 10).map(r => fromTmdb(r, kind));
}

// ---------- One search for any type ----------

async function lookupTitles(q, type) {
  if (type === 'tv') return searchTvmaze(q);
  if (type === 'movie') return searchTmdbMovies(q);
  const results = await searchAniList(q, type === 'anime' ? 'ANIME' : 'MANGA');
  // Keep the type the owner picked for comics (e.g. Webtoon), since AniList can't tell them apart.
  if (type !== 'anime') results.forEach(r => { if (r.type !== 'anime') r.type = type === 'manga' && r.type === 'manhwa' ? 'manhwa' : type; });
  return results;
}

function sourceName(type) {
  return type === 'tv' ? 'TVmaze' : type === 'movie' ? 'TMDB' : 'AniList';
}

// ---------- Popular titles (for the swipe deck) ----------
// Each returns { items, more } for one page (pages start at 1).

async function popularAniList(pool, page) {
  const country = pool === 'manga' ? 'JP' : pool === 'manhwa' ? 'KR' : null;
  const vars = { p: page, t: pool === 'anime' ? 'ANIME' : 'MANGA' };
  if (country) vars.c = country;
  const data = await anilistQuery(
    `query($p:Int,$t:MediaType${country ? ',$c:CountryCode' : ''}){Page(page:$p,perPage:25){pageInfo{hasNextPage} media(type:$t,${country ? 'countryOfOrigin:$c,' : ''}sort:POPULARITY_DESC,isAdult:false){${AL_FIELDS}}}}`,
    vars);
  return {
    items: data.Page.media.filter(m => m.format !== 'NOVEL' && m.format !== 'MUSIC').map(fromAniList),
    more: Boolean(data.Page.pageInfo?.hasNextPage),
  };
}

async function popularTv(page) {
  if (getTmdbKey()) {
    const d = await tmdbRequest('/tv/popular', { page: String(page) });
    return { items: (d.results || []).map(r => fromTmdb(r, 'tv')), more: page < Math.min(d.total_pages || 1, 500) };
  }
  // Without a TMDB key: TVmaze lists shows in pages of 250; keep only the most popular ones.
  const list = await fetchJson(`${TVMAZE_URL}/shows?page=${page - 1}`, {}, 'TVmaze');
  const items = list.filter(s => s.weight >= 99 && s.image).sort((a, b) => b.weight - a.weight).map(fromTvmaze);
  return { items, more: list.length > 0 };
}

async function popularMovies(page) {
  const d = await tmdbRequest('/movie/popular', { page: String(page) });
  return { items: (d.results || []).map(r => fromTmdb(r, 'movie')), more: page < Math.min(d.total_pages || 1, 500) };
}

function popularTitles(pool, page) {
  if (pool === 'tv') return popularTv(page);
  if (pool === 'movie') return popularMovies(page);
  return popularAniList(pool, page);
}

// ---------- Genres ----------

// TMDB sends genre numbers in lists; these are TMDB's fixed genre names.
const TMDB_GENRES = {
  28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime', 99: 'Documentary',
  18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music',
  9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller',
  10752: 'War', 37: 'Western', 10759: 'Action', 10762: 'Kids', 10763: 'News', 10764: 'Reality',
  10765: 'Sci-Fi', 10766: 'Soap', 10767: 'Talk', 10768: 'War',
};

function tmdbGenres(r) {
  if (Array.isArray(r.genres)) return r.genres.map(g => g.name === 'Science Fiction' ? 'Sci-Fi' : g.name).filter(Boolean);
  return [...new Set((r.genre_ids || []).map(id => TMDB_GENRES[id]).filter(Boolean))];
}

// TV show details from TMDB: seasons, episodes per season, genres, still running.
async function tmdbDetails(kind, id) {
  const d = await tmdbRequest(`/${kind}/${encodeURIComponent(id)}`);
  if (kind === 'movie') return { genres: tmdbGenres(d) };
  const seasons = (d.seasons || []).filter(s => s.season_number > 0 && s.episode_count > 0);
  return {
    genres: tmdbGenres(d),
    total: d.number_of_episodes || null,
    ongoing: d.status === 'Returning Series' || d.status === 'In Production',
    seasonCount: d.number_of_seasons || seasons.length || null,
    seasonEps: seasons.map(s => s.episode_count),
  };
}

const pause = ms => new Promise(r => setTimeout(r, ms));

// Fresh info for titles that were looked up: genres, totals, seasons, volumes,
// and whether it's still coming out. Returns a Map: title id -> details.
// Titles typed by hand (no source) are skipped.
async function fetchDetailsFor(list) {
  const out = new Map();
  const problems = new Set();
  const ani = list.filter(t => t.source?.site === 'anilist');
  for (let i = 0; i < ani.length; i += 50) {
    const chunk = ani.slice(i, i + 50);
    try {
      const data = await anilistQuery('query($ids:[Int]){Page(perPage:50){media(id_in:$ids){id type status genres episodes chapters volumes}}}',
        { ids: chunk.map(t => Number(t.source.id)) });
      const byId = new Map(data.Page.media.map(m => [String(m.id), m]));
      for (const t of chunk) {
        const m = byId.get(t.source.id);
        if (!m) continue;
        const anime = m.type === 'ANIME';
        out.set(t.id, {
          genres: m.genres || [],
          total: (anime ? m.episodes : m.chapters) || null,
          ongoing: m.status === 'RELEASING',
          volumes: anime ? null : m.volumes || null,
        });
      }
    } catch (err) { problems.add(err.message); }
  }
  for (const t of list.filter(t => t.source?.site === 'tvmaze')) {
    try {
      out.set(t.id, await tvmazeDetails(t.source.id));
      await pause(400); // stay well inside TVmaze's limit
    } catch (err) { problems.add(err.message); }
  }
  const tm = list.filter(t => t.source?.site === 'tmdb');
  if (tm.length && !getTmdbKey()) problems.add('Movies and TMDB shows need your TMDB key (Menu → Settings).');
  else for (const t of tm) {
    try {
      out.set(t.id, await tmdbDetails(t.source.kind || (t.type === 'movie' ? 'movie' : 'tv'), t.source.id));
    } catch (err) { problems.add(err.message); }
  }
  return { details: out, problems: [...problems] };
}

// Applies fetched details to a title. Never lowers a total the owner already has.
function applyDetails(t, d) {
  if (!d) return false;
  let changed = false;
  if (d.genres && d.genres.length && !t.genres.length) { t.genres = cleanTags(d.genres); changed = true; }
  if (d.total && d.total !== t.total && (!t.total || d.total > t.total)) { t.total = d.total; changed = true; }
  if (typeof d.ongoing === 'boolean' && d.ongoing !== t.ongoing && t.type !== 'movie') { t.ongoing = d.ongoing; changed = true; }
  if (d.seasonCount && d.seasonCount !== t.seasonCount) { t.seasonCount = d.seasonCount; changed = true; }
  if (d.seasonEps && d.seasonEps.length && d.seasonEps.join() !== (t.seasonEps || []).join()) { t.seasonEps = d.seasonEps; changed = true; }
  if (d.volumes && d.volumes !== t.volumes) { t.volumes = d.volumes; changed = true; }
  return changed;
}

// ---------- Discovery by genre (for "For you") ----------

const ANILIST_GENRES = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mahou Shoujo', 'Mecha', 'Music',
  'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'];

// Different sites spell some genres differently; use one name for each.
function canonGenre(g) {
  const s = String(g).trim();
  const low = s.toLowerCase();
  if (low === 'science-fiction' || low === 'science fiction' || low === 'sci-fi & fantasy') return 'Sci-Fi';
  if (low === 'action & adventure') return 'Action';
  return s;
}

// Best-rated popular anime or comics in any of the given genres.
// pool: 'anime' | 'manga' (Japanese) | 'manhwa' (Korean)
async function anilistByGenres(genres, pool, page = 1) {
  const g = genres.map(canonGenre).filter(x => ANILIST_GENRES.includes(x));
  if (!g.length) return [];
  const country = pool === 'manga' ? 'JP' : pool === 'manhwa' ? 'KR' : null;
  const vars = { g, p: page, t: pool === 'anime' ? 'ANIME' : 'MANGA' };
  if (country) vars.c = country;
  const data = await anilistQuery(
    `query($g:[String],$p:Int,$t:MediaType${country ? ',$c:CountryCode' : ''}){Page(page:$p,perPage:30){media(genre_in:$g,type:$t,${country ? 'countryOfOrigin:$c,' : ''}sort:[SCORE_DESC],isAdult:false,popularity_greater:15000){${AL_FIELDS}}}}`,
    vars);
  return data.Page.media.filter(m => m.format !== 'NOVEL' && m.format !== 'MUSIC').map(fromAniList);
}

const TMDB_GENRE_IDS = {
  movie: { Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18, Family: 10751, Fantasy: 14,
    History: 36, Horror: 27, Music: 10402, Mystery: 9648, Romance: 10749, 'Sci-Fi': 878, Thriller: 53, War: 10752, Western: 37 },
  tv: { Action: 10759, Adventure: 10759, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99, Drama: 18, Family: 10751,
    Kids: 10762, Mystery: 9648, 'Sci-Fi': 10765, Fantasy: 10765, War: 10768, Western: 37 },
};

// Best-rated well-known movies or TV shows in any of the given genres (needs the TMDB key).
async function tmdbByGenres(genres, kind, page = 1) {
  const ids = [...new Set(genres.map(canonGenre).map(g => TMDB_GENRE_IDS[kind][g]).filter(Boolean))];
  if (!ids.length) return [];
  const d = await tmdbRequest(`/discover/${kind}`, {
    with_genres: ids.join('|'), sort_by: 'vote_average.desc', 'vote_count.gte': '400',
    include_adult: 'false', page: String(page),
  });
  return (d.results || []).slice(0, 20).map(r => fromTmdb(r, kind));
}

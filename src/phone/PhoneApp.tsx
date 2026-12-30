import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePhone, useWakeLock, vibrate } from './usePhone';
import { sipRows, type PublicPlayer, type PublicSpectator, type PublicState } from '../game/public';
import { DRINK_LEVELS, DRINK_LEVEL_NAMES, GOALS, LEVELS, LEVEL_NAMES, LEVEL_TOKENS, PLACE_TIMES, PLAYER_COLORS, drawProgress, drinkRules, gapNeighbours, validateEditName } from '../game/rules';
import type { Card, Level } from '../game/types';
import { Avatar, PCard, PBigCard, PMystery, ReactBar, Ring, YearWheel, useCountdown } from '../ui/components';
import { cleanCode } from '../net/messages';
import { netMode, supabaseConfigured } from '../net/channel';

type Send = ReturnType<typeof usePhone>['send'];
type Busy = Record<string, boolean | undefined>;
type Common = Omit<Parameters<typeof Shell>[0], 'children' | 'act'>;

// ---------------- schil ----------------

function Shell({
  me,
  all,
  goal,
  children,
  act,
  net,
  back,
  toast,
  style,
  onTop,
  onGear,
  sheet,
  frame,
  banner,
}: {
  me?: PublicPlayer | null;
  all?: PublicPlayer[];
  goal?: number;
  children: ReactNode;
  act?: ReactNode;
  net?: boolean;
  back?: boolean;
  toast?: string | null;
  style?: React.CSSProperties;
  onTop?: () => void;
  onGear?: () => void;
  sheet?: ReactNode;
  frame?: string;
  /** Bovenaan, bv. "Is dit Sanne?" voor de host. */
  banner?: ReactNode;
}) {
  return (
    <div className="phone app" style={style}>
      {net && <div className="netbar">Verbinding kwijt, bezig…</div>}
      {back && !net && <div className="netbar ok">Terug!</div>}
      {frame && <div style={{ position: 'absolute', inset: 0, boxShadow: `inset 0 0 0 4px ${frame}`, pointerEvents: 'none', zIndex: 5 }} />}
      {me && (
        <div className="ptop">
          <button
            onClick={onTop}
            style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 0, height: 48, textAlign: 'left' }}
            aria-label="Uitleg over je tokens"
            data-testid="bovenbalk"
          >
            <Avatar p={me} all={all} />
            <div className="nm">{me.name}</div>
            <div className="cnt num">
              {me.cards.length}/{goal}
            </div>
            <Coins n={me.tokens} />
          </button>
          {onGear && (
            <button className="gear" onClick={onGear} aria-label="Hostmenu" data-testid="tandwiel" style={{ width: 48, height: 48 }}>
              ⚙︎
            </button>
          )}
        </div>
      )}
      {banner}
      <div className="pbody">{children}</div>
      {act && <div className="pact">{act}</div>}
      {sheet}
      {toast && (
        <div className="toast" role="status" style={act ? undefined : { bottom: 24 }}>
          {toast}
        </div>
      )}
    </div>
  );
}

/** Munten in de bovenbalk; bij verandering springt de munt met "+1"/"−1" (CONCEPT 4.4). */
function Coins({ n }: { n: number }) {
  const prev = useRef(n);
  const [delta, setDelta] = useState<{ d: number; k: number }>({ d: 0, k: 0 });
  useEffect(() => {
    const d = n - prev.current;
    prev.current = n;
    if (d) setDelta((x) => ({ d, k: x.k + 1 }));
  }, [n]);
  return (
    <div className="coins" data-testid="mijn-tokens" data-tokens={n} style={{ position: 'relative' }}>
      {Array.from({ length: n }, (_, i) => (
        <i key={delta.d > 0 && i === n - 1 ? `j${delta.k}` : i} className={`coin ${delta.d > 0 && i === n - 1 ? 'jump' : ''}`} />
      ))}
      {delta.d !== 0 && (
        <b key={delta.k} className={`pdelta ${delta.d > 0 ? 'up' : 'down'}`} aria-hidden="true">
          {delta.d > 0 ? `+${delta.d}` : `−${-delta.d}`}
        </b>
      )}
    </div>
  );
}

function rangeLabel(years: number[], slot: number): string {
  const [l, r] = gapNeighbours(years, slot);
  if (l === null && r === null) return 'hier';
  if (l === null) return `vóór ${r}`;
  if (r === null) return `na ${l}`;
  return `${l} – ${r}`;
}

/** Verticale tijdlijn, oud boven. */
function PhoneTimeline({
  cards,
  slot,
  onPick,
  mysteryText,
  ownLabel,
  scrollToSlot,
  marks,
  guess,
}: {
  cards: Card[];
  slot: number | null;
  onPick?: (slot: number | null) => void;
  mysteryText?: string;
  ownLabel?: string;
  scrollToSlot?: boolean;
  /** Labels in gaten (bijv. "🟣 Mila steelt hier"). */
  marks?: Record<number, string>;
  /** Meegokken: eigen gok (gele stippelrand "jouw gok"). Dan is `onPick` de gok-tik. */
  guess?: number | null;
}) {
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    if (scrollToSlot && slot !== null) refs.current[slot]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [slot, scrollToSlot]);
  const years = cards.map((c) => c.year);
  const guessing = guess !== undefined;
  const out: ReactNode[] = [];
  for (let g = 0; g <= cards.length; g++) {
    const isGuess = guessing && guess === g;
    if (!guessing && slot === g && onPick) {
      out.push(
        <div key={`g${g}`} ref={(el) => void (refs.current[g] = el)}>
          <PMystery text={mysteryText ?? 'Dit nummer'} onClick={() => onPick(null)} />
        </div>,
      );
    } else if (slot === g && ownLabel) {
      out.push(
        <div
          key={`g${g}`}
          className={`pgap own ${guessing ? '' : 'locked'} ${isGuess ? 'both' : ''}`}
          ref={(el) => void (refs.current[g] = el)}
          role={guessing ? 'button' : undefined}
          data-testid={guessing ? `guess-gap-${g}` : undefined}
          onClick={guessing && onPick ? () => onPick(isGuess ? null : g) : undefined}
        >
          <span>{isGuess ? `${ownLabel} · jouw gok ✓` : ownLabel}</span>
        </div>,
      );
    } else {
      out.push(
        <div
          key={`g${g}`}
          ref={(el) => void (refs.current[g] = el)}
          className={`pgap ${onPick ? '' : 'locked'} ${marks?.[g] ? 'taken' : ''} ${isGuess ? 'guess' : ''}`}
          role={onPick ? 'button' : undefined}
          aria-label={onPick ? `Plek ${rangeLabel(years, g)}` : undefined}
          data-testid={onPick ? (guessing ? `guess-gap-${g}` : `gap-${g}`) : undefined}
          onClick={onPick ? () => onPick(guessing && isGuess ? null : g) : undefined}
        >
          <span>{isGuess ? 'jouw gok' : marks?.[g] ?? (onPick ? 'hier?' : '')}</span>
        </div>,
      );
    }
    if (g < cards.length) out.push(<PCard key={cards[g].songId} c={cards[g]} />);
  }
  return <div className="ptl">{out}</div>;
}

// ---------------- aanmelden ----------------

function CodeEntry({ initial, onJoin }: { initial: string | null; onJoin: (code: string) => Promise<boolean> }) {
  const [code, setCode] = useState(initial ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const go = async () => {
    if (code.length !== 4) return;
    setBusy(true);
    setErr(null);
    const ok = await onJoin(code);
    setBusy(false);
    if (!ok) setErr('Code niet gevonden. Klopt hij met de tv? Instappen met de code kan alleen in de lobby; scan anders de QR-code.');
  };
  return (
    <Shell
      act={
        <button className={`pbtn ${code.length === 4 && !busy ? '' : 'dis'}`} onClick={go} disabled={busy} data-testid="verder">
          {busy ? 'Zoeken…' : 'Verder'}
        </button>
      }
      toast={err}
    >
      <div style={{ textAlign: 'center', marginTop: 40 }}>
        <div className="ph1">Doe mee</div>
        <div className="ph2">Typ de 4 letters die op de tv staan</div>
      </div>
      <div className="codeboxes">
        {[0, 1, 2, 3].map((i) => (
          <input
            key={i}
            ref={(el) => void (inputs.current[i] = el)}
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={1}
            aria-label={`Letter ${i + 1}`}
            value={code[i] ?? ''}
            onChange={(e) => {
              const v = cleanCode(e.target.value);
              const next = (code.slice(0, i) + v + code.slice(i + 1)).slice(0, 4);
              setCode(cleanCode(next));
              if (v && i < 3) inputs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !code[i] && i > 0) inputs.current[i - 1]?.focus();
              if (e.key === 'Enter') void go();
            }}
          />
        ))}
      </div>
      <div className="ph2" style={{ textAlign: 'center', marginTop: 18 }}>
        Met de QR-code op de tv gaat het vanzelf.
      </div>
    </Shell>
  );
}

function NameColor({
  pub,
  send,
  busy,
  toast,
  myId,
}: {
  pub: PublicState | null;
  send: Send;
  busy: boolean;
  toast: string | null;
  myId: string;
}) {
  const teams = Boolean(pub?.settings.teams);
  const maxLen = teams ? 14 : 10;
  const [name, setName] = useState(() => localStorage.getItem('tt:name') ?? '');
  const [m1, setM1] = useState('');
  const [m2, setM2] = useState('');
  const [m3, setM3] = useState('');
  const [reclaim, setReclaim] = useState(false);
  const taken = new Set(pub?.players.map((p) => p.color) ?? []);
  const free = PLAYER_COLORS.filter((c) => !taken.has(c.hex));
  const [color, setColor] = useState<string | null>(null);
  const chosen = color && !taken.has(color) ? color : free[0]?.hex ?? PLAYER_COLORS[0].hex;
  const inLobby = pub?.phase === 'lobby' || pub?.phase === 'explain';
  const full = (pub?.players.length ?? 0) >= 10;
  const lateOk = Boolean(pub && !inLobby && pub.phase !== 'winner' && pub.round <= 2 && !full);
  const spectate = Boolean(pub && !inLobby && !lateOk);
  const ok = name.trim().length > 0 && Boolean(pub) && (!inLobby || !full);
  const pending = pub?.reclaims.find((r) => r.id === myId);
  if (pending && pub) {
    const who = pub.players.find((p) => p.id === pending.target);
    return (
      <Shell toast={toast}>
        <div className="full" data-testid="reclaim-wacht">
          <div style={{ fontSize: 52 }}>🔋</div>
          <div className="ph1" style={{ marginTop: 10 }}>
            Is dit {who?.name}?
          </div>
          <div className="ph2">De host bevestigt het met één tik. Daarna speel je verder met dezelfde kaarten en tokens.</div>
        </div>
      </Shell>
    );
  }
  if (reclaim && pub) {
    return (
      <Shell
        toast={toast}
        act={
          <button className="pbtn sec" style={{ flex: 1 }} onClick={() => setReclaim(false)}>
            Terug
          </button>
        }
      >
        <div className="ph1">Ik speelde al</div>
        <div className="ph2">Lege accu of andere telefoon? Tik je naam. De host bevestigt.</div>
        <div className="list" data-testid="ik-speelde-al-lijst">
          {pub.players.map((p) => (
            <button key={p.id} className="li" style={{ minHeight: 56, width: '100%', textAlign: 'left' }} onClick={() => send('reclaim', { target: p.id })}>
              <Avatar p={p} all={pub.players} />
              {p.name}
              <span className="r">{p.online ? 'nu online' : 'offline'}</span>
            </button>
          ))}
        </div>
      </Shell>
    );
  }
  return (
    <Shell
      me={{ id: 'x', name: name.trim() || '?', color: chosen, cards: [], tokens: LEVEL_TOKENS[pub?.settings.level ?? 'original'], online: true }}
      goal={pub?.settings.goal ?? 10}
      toast={toast}
      act={
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button
            className={`pbtn ${ok && !busy ? '' : 'dis'}`}
            style={{ flex: '0 0 64px' }}
            disabled={!ok || busy}
            data-testid="meedoen"
            onClick={() => {
              const trimmed = name.trim().slice(0, maxLen);
              localStorage.setItem('tt:name', trimmed);
              const members = teams ? [m1, m2, m3].map((x) => x.trim()).filter(Boolean) : [];
              send('join', members.length ? { name: trimmed, color: chosen, members } : { name: trimmed, color: chosen });
            }}
          >
            {busy ? 'Bezig…' : spectate ? 'Kijk mee' : inLobby ? (teams ? 'Team doet mee' : 'Ik doe mee') : 'Stap in'}
          </button>
          {pub && pub.players.length > 0 && (
            <button className="pbtn sec" style={{ flex: '0 0 52px', width: '100%' }} onClick={() => setReclaim(true)} data-testid="ik-speelde-al">
              🔋 Ik speelde al
            </button>
          )}
        </div>
      }
    >
      {!pub ? (
        <div className="ph2" style={{ marginTop: 30, textAlign: 'center' }}>
          Verbinden met de tv…
        </div>
      ) : (
        <>
          {!inLobby && (
            <div className="latebox" data-testid={spectate ? 'toeschouwer-uitleg' : 'laat-uitleg'}>
              {spectate
                ? 'Het spel is al ver. Je kunt meekijken: stiekem meegokken en reageren. Bij een volgend potje doe je gewoon mee.'
                : `Het spel is bezig. Je stapt in met 1 startkaart en ${LEVEL_TOKENS[pub.settings.level]} tokens, achteraan in het rondje.`}
            </div>
          )}
          <div className="ph1" style={{ marginTop: 6 }}>
            {teams ? 'Hoe heet jullie team?' : 'Hoe heet je?'}
          </div>
          {teams && (
            <div className="ph2" style={{ marginBottom: 4 }}>
              1 telefoon per team (2 of 3 spelers). Iedereen in het team drinkt mee!
            </div>
          )}
          <label className="input" style={{ position: 'relative' }}>
            <input
              className="input"
              style={{ border: 0, background: 'transparent', margin: 0, padding: 0, height: 56 }}
              value={name.slice(0, maxLen)}
              maxLength={maxLen}
              placeholder={teams ? 'Teamnaam, bv. De Hits' : 'Je naam'}
              autoComplete="given-name"
              data-testid="naam"
              onChange={(e) => setName(e.target.value.slice(0, maxLen))}
            />
            <span style={{ marginLeft: 'auto', fontSize: 14, color: 'var(--gedempt)' }}>
              {Math.min(name.length, maxLen)}/{maxLen}
            </span>
          </label>
          {teams && (
            <>
              <div className="ph2" style={{ marginTop: 14, fontWeight: 700, color: 'var(--creme)' }}>
                Teamleden (2 of 3 namen, optioneel)
              </div>
              <div className="teammem-grid">
                <input className="teammem-in" maxLength={12} placeholder="Speler 1" value={m1} onChange={(e) => setM1(e.target.value)} />
                <input className="teammem-in" maxLength={12} placeholder="Speler 2" value={m2} onChange={(e) => setM2(e.target.value)} />
                <input className="teammem-in" maxLength={12} placeholder="Speler 3" value={m3} onChange={(e) => setM3(e.target.value)} />
              </div>
            </>
          )}
          <div className="ph1" style={{ marginTop: 22, fontSize: 20 }}>
            Kies je kleur
          </div>
          <div className="colors">
            {PLAYER_COLORS.map((c) => (
              <button
                key={c.key}
                aria-label={c.name + (taken.has(c.hex) ? ' (bezet)' : '')}
                className={`${chosen === c.hex ? 'sel' : ''} ${taken.has(c.hex) ? 'x' : ''}`}
                style={{ background: c.hex }}
                disabled={taken.has(c.hex) && !spectate}
                onClick={() => setColor(c.hex)}
              />
            ))}
          </div>
          <div className="ph2" style={{ textAlign: 'center', marginTop: 12 }}>
            {inLobby && full ? 'Het spel zit vol (10 spelers).' : 'Doorgestreept = al gekozen'}
          </div>
        </>
      )}
    </Shell>
  );
}

// ---------------- lobby, uitleg ----------------

const LEVEL_INFO: Record<Level, string> = {
  original: '2 tokens · goede plek = kaart · titel + artiest = +1 token',
  pro: '5 tokens · kaart = goede plek + titel + artiest · stelen op zijn plek mag',
  expert: '3 tokens · kaart = plek + titel + artiest + exact jaar (jaarwiel)',
};

/** Korte uitleg van de straffen, met de aantallen van het gekozen drankniveau. */
function DrinkRules({ pub }: { pub: PublicState }) {
  const { drinkLevel, level } = pub.settings;
  return (
    <div className="drules" data-testid="drank-uitleg">
      <b>🍺 Drankspel: {DRINK_LEVEL_NAMES[drinkLevel]}</b>
      <div>
        {drinkRules(drinkLevel, level)
          .map((r) => `${r.label} ${r.text}`)
          .join(' · ')}{' '}
        · Verliezer trekt een bak!
      </div>
    </div>
  );
}

function Waiting({
  pub,
  me,
  send,
  busy,
  isHost,
  common,
}: {
  pub: PublicState;
  me: PublicPlayer;
  send: Send;
  busy: Busy;
  isHost: boolean;
  common: Common;
}) {
  const enough = pub.players.length >= 2;
  const [editing, setEditing] = useState<{
    name: string;
    color: string;
    members: [string, string, string];
    sent: { name: string; color: string; members?: string[] } | null;
  } | null>(null);
  const [err, setErr] = useState('');
  const prevToast = useRef(common.toast);

  // Sluit het formulier zodra de tv de nieuwe gegevens bevestigt.
  useEffect(() => {
    if (!editing?.sent) return;
    const s = editing.sent;
    const memMatch = !pub.settings.teams || JSON.stringify(me.members ?? []) === JSON.stringify(s.members ?? []);
    if (me.name === s.name && me.color === s.color && memMatch) {
      try {
        localStorage.setItem('tt:name', me.name);
      } catch {
        /* privémodus */
      }
      setEditing(null);
      setErr('');
    }
  }, [editing, me.name, me.color, me.members, pub.settings.teams]);

  // Weigert de tv alsnog (bv. race condition op naam/kleur), dan blijft het formulier open met de melding.
  useEffect(() => {
    if (common.toast && common.toast !== prevToast.current && editing?.sent) {
      setErr(common.toast);
      setEditing((cur) => (cur ? { ...cur, sent: null } : null));
    }
    prevToast.current = common.toast;
  }, [common.toast, editing]);

  const startEdit = () => {
    const m = me.members ?? [];
    setEditing({ name: me.name, color: me.color, members: [m[0] ?? '', m[1] ?? '', m[2] ?? ''], sent: null });
    setErr('');
  };

  const saveEdit = () => {
    if (!editing) return;
    const maxLen = pub.settings.teams ? 14 : 10;
    const { name, error } = validateEditName(editing.name, me.name, pub.players, me.id, maxLen);
    if (error) {
      setErr(error);
      return;
    }
    if (pub.players.some((p) => p.id !== me.id && p.color === editing.color)) {
      setErr('Die kleur is net gekozen. Kies een andere.');
      return;
    }
    const cleanMem = editing.members.map((x) => x.trim().slice(0, 12)).filter(Boolean);
    const sameMem = !pub.settings.teams || JSON.stringify(me.members ?? []) === JSON.stringify(cleanMem);
    if (name === me.name && editing.color === me.color && sameMem) {
      setEditing(null);
      setErr('');
      return;
    }
    setErr('');
    setEditing({ ...editing, sent: { name, color: editing.color, members: pub.settings.teams ? cleanMem : undefined } });
    send('join', {
      name,
      color: editing.color,
      ...(pub.settings.teams ? { members: editing.members } : {}),
    });
  };

  if (editing) {
    const taken = new Set(pub.players.filter((p) => p.id !== me.id).map((p) => p.color));
    const teams = pub.settings.teams;
    return (
      <Shell
        {...common}
        act={
          <>
            <button className="pbtn sec" onClick={() => { setEditing(null); setErr(''); }} data-testid="bewerk-annuleren">
              Annuleren
            </button>
            <button className="pbtn" onClick={saveEdit} disabled={Boolean(editing.sent)} data-testid="bewerk-opslaan">
              Opslaan
            </button>
          </>
        }
      >
        <div data-phase="lobby" data-testid="lobby-aanpassen">
          <div className="ph1">{teams ? 'Jullie team aanpassen' : 'Je naam aanpassen'}</div>
          <input
            className="input"
            value={editing.name}
            maxLength={teams ? 14 : 10}
            aria-label={teams ? 'Teamnaam' : 'Naam'}
            onChange={(e) => {
              setEditing({ ...editing, name: e.target.value, sent: null });
              if (err) setErr('');
            }}
            data-testid="bewerk-naam"
          />
          {err && (
            <div className="err" role="alert" data-testid="bewerk-fout">
              {err}
            </div>
          )}
          {teams && (
            <>
              <div className="ph2" style={{ marginTop: 16, fontWeight: 700, color: 'var(--creme)' }}>
                Teamleden
              </div>
              <div className="teammem-grid">
                {editing.members.map((val, i) => (
                  <input
                    key={i}
                    className="teammem-in"
                    value={val}
                    maxLength={12}
                    aria-label={`Speler ${i + 1}`}
                    placeholder={`Speler ${i + 1}`}
                    onChange={(e) => {
                      const next = [...editing.members] as [string, string, string];
                      next[i] = e.target.value;
                      setEditing({ ...editing, members: next, sent: null });
                    }}
                    data-testid={`bewerk-lid-${i}`}
                  />
                ))}
              </div>
            </>
          )}
          <div className="ph1" style={{ marginTop: 22, fontSize: 20 }}>
            Kleur
          </div>
          <div className="colors">
            {PLAYER_COLORS.map((c, i) => {
              const isTaken = taken.has(c.hex);
              return (
                <button
                  key={c.key}
                  aria-label={`Kleur ${i + 1}${isTaken ? ' (bezet)' : ''}`}
                  disabled={isTaken}
                  className={`${editing.color === c.hex ? 'sel' : ''} ${isTaken ? 'x' : ''}`}
                  style={{ background: c.hex }}
                  onClick={() => {
                    setEditing({ ...editing, color: c.hex, sent: null });
                    if (err) setErr('');
                  }}
                  data-testid={`bewerk-kleur-${c.key}`}
                />
              );
            })}
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell {...common}>
      <div data-phase="lobby">
        <div className="ph1">Je zit erin, {me.name}!</div>
        <div className="ph2">{isHost ? 'Jij bent de host: jij start het spel.' : 'Wacht tot de host start. Je scherm blijft aan.'}</div>
        <div className="list" data-testid="spelerslijst">
          {pub.players.map((p) => (
            <div key={p.id} className={`li ${p.id === me.id ? 'mine' : ''}`}>
              <Avatar p={p} all={pub.players} />
              <div style={{ minWidth: 0 }}>
                <div>{p.name}</div>
                {pub.settings.teams && p.members?.length ? (
                  <div style={{ fontSize: 14, color: 'var(--gedempt)', fontWeight: 600 }}>{p.members.join(' · ')}</div>
                ) : null}
              </div>
              {p.id === me.id ? (
                <button className="edit" onClick={startEdit} data-testid="aanpassen">
                  Aanpassen
                </button>
              ) : (
                <span className="r">{p.id === pub.hostId ? 'host' : '✓'}</span>
              )}
            </div>
          ))}
        </div>
        {!isHost && pub.settings.drinking && <DrinkRules pub={pub} />}
        {pub.settings.reactions && (
          <>
            <div className="ph2" style={{ marginTop: 16 }}>
              Stuur iets naar de tv:
            </div>
            <ReactBar onReact={(e) => send('react', { emoji: e })} />
          </>
        )}
        {isHost && (
          <>
            <div className="lbl">Niveau</div>
            <div className="seg" data-testid="niveau">
              {LEVELS.map((l) => (
                <button key={l} className={pub.settings.level === l ? 'on' : ''} onClick={() => send('settings', { level: l })}>
                  {LEVEL_NAMES[l]}
                </button>
              ))}
            </div>
            <div className="ph2" style={{ fontSize: 15 }}>
              {LEVEL_INFO[pub.settings.level]}
            </div>
            <div className="lbl">Doel (kaarten om te winnen){pub.players.length >= 8 ? ' · advies: 8' : ''}</div>
            <div className="seg">
              {GOALS.map((g) => (
                <button key={g} className={pub.settings.goal === g ? 'on' : ''} onClick={() => send('settings', { goal: g })}>
                  {g}
                </button>
              ))}
            </div>
            <div className="lbl">Tijd om te plaatsen</div>
            <div className="seg">
              {PLACE_TIMES.map((t) => (
                <button key={t} className={pub.settings.placeSeconds === t ? 'on' : ''} onClick={() => send('settings', { placeSeconds: t })}>
                  {t ? `${t} s` : 'geen'}
                </button>
              ))}
            </div>
            <div className="lbl">Speelwijze</div>
            <div className="seg">
              <button className={!pub.settings.teams ? 'on' : ''} onClick={() => send('settings', { teams: false })} data-testid="teams-uit">
                Individueel
              </button>
              <button className={pub.settings.teams ? 'on' : ''} onClick={() => send('settings', { teams: true })} data-testid="teams-aan">
                👥 Teams (2–3)
              </button>
            </div>
            {pub.settings.teams && (
              <div className="ph2" style={{ fontSize: 14 }}>
                1 telefoon per team van 2 of 3 spelers. Ideaal met 8–9 man!
              </div>
            )}
            <div className="lbl">Drankspel 🍺</div>
            <div className="seg four">
              <button className={!pub.settings.drinking ? 'on' : ''} onClick={() => send('settings', { drinking: false })} data-testid="drank-uit">
                Uit
              </button>
              {DRINK_LEVELS.map((l) => (
                <button
                  key={l}
                  className={pub.settings.drinking && pub.settings.drinkLevel === l ? 'on' : ''}
                  onClick={() => send('settings', { drinking: true, drinkLevel: l })}
                  data-testid={`drank-${l}`}
                >
                  {DRINK_LEVEL_NAMES[l]}
                </button>
              ))}
            </div>
            {pub.settings.drinking && <DrinkRules pub={pub} />}
            <div className="lbl">Wie begint</div>
            <div className="seg">
              <button className={pub.settings.starter === 'oldest' ? 'on' : ''} onClick={() => send('settings', { starter: 'oldest' })} data-testid="begint-oudste">
                Oudste kaart
              </button>
              <button className={pub.settings.starter === 'random' ? 'on' : ''} onClick={() => send('settings', { starter: 'random' })} data-testid="begint-willekeurig">
                🎲 Willekeurig
              </button>
            </div>
            <div className="lbl">Emoji-reacties op de tv</div>
            <div className="seg">
              <button className={pub.settings.reactions ? 'on' : ''} onClick={() => send('settings', { reactions: true })} data-testid="reacties-aan">
                Aan
              </button>
              <button className={!pub.settings.reactions ? 'on' : ''} onClick={() => send('settings', { reactions: false })} data-testid="reacties-uit">
                Uit
              </button>
            </div>
            <div style={{ height: 8 }} />
            <button
              className={`pbtn ${enough && !busy.start ? '' : 'dis'}`}
              style={{ width: '100%', marginTop: 16 }}
              disabled={!enough || busy.start}
              onClick={() => send('start')}
              data-testid="start"
            >
              {busy.start
                ? 'Bezig…'
                : enough
                  ? `Start het spel (${pub.players.length} ${pub.settings.teams ? 'teams' : 'spelers'})`
                  : `Wacht op minstens 2 ${pub.settings.teams ? 'teams' : 'spelers'}`}
            </button>
          </>
        )}
      </div>
    </Shell>
  );
}

function explainPhone({ pub, me, send, busy, isHost }: { pub: PublicState; me: PublicPlayer; send: Send; busy: Busy; isHost: boolean }) {
  const g = pub.settings.goal;
  const lv = pub.settings.level;
  const steps = [
    '1 · Luister naar het nummer op de tv',
    `2 · Tik waar hij in ${pub.settings.teams ? 'jullie' : 'jouw'} tijdlijn hoort${lv === 'expert' ? ' en kies het jaar' : ''}`,
    '3 · Vastzetten. Anderen mogen 10 s stelen',
    lv === 'original' ? '4 · Titel + artiest hardop goed = +1 token' : '4 · Titel + artiest hardop: verplicht om de kaart te houden',
    `5 · Eerste ${pub.settings.teams ? 'team ' : ''}met ${g} kaarten wint`,
    ...(pub.settings.teams ? ['👥 Teams (2–3): 1 telefoon per team · heel het team drinkt mee'] : []),
    ...(pub.settings.starter === 'random' ? ['🎲 Na het delen loot de tv wie begint'] : []),
  ];
  const ready = pub.explainReady.includes(me.id);
  return {
    body: (
      <div data-testid="uitleg-telefoon">
        <div className="ph1">Zo werkt het</div>
        <div className="ph2">Kijk mee op de tv. Hier nog even op een rij:</div>
        <div className="list">
          {steps.map((t) => (
            <div key={t} className="li" style={{ minHeight: 56 }}>
              {t}
            </div>
          ))}
        </div>
        {pub.settings.drinking && (
          <div style={{ marginTop: 18 }}>
            <div className="ph1">🍺 Drankspel: {DRINK_LEVEL_NAMES[pub.settings.drinkLevel]}</div>
            {pub.settings.teams && <div className="ph2">Heel je team drinkt het aantal dat er staat.</div>}
            <div className="legend" data-testid="drank-uitleg">
              {drinkRules(pub.settings.drinkLevel, lv).map((r) => (
                <div key={r.label}>
                  <span>{r.icon}</span>
                  <span>
                    {r.label}
                    <small>{r.when}</small>
                  </span>
                  <span>{r.amount}</span>
                </div>
              ))}
            </div>
            <div className="ph2" style={{ marginTop: 12, color: 'var(--creme)', fontWeight: 700 }}>
              Verliezer trekt een bak!
            </div>
          </div>
        )}
        <div className="ph2" style={{ marginTop: 14 }}>
          Huisregel: <b style={{ color: 'var(--creme)' }}>Shazam = je bent af</b>. Speel gewoon in Safari of Chrome (niet op het beginscherm zetten).
        </div>
      </div>
    ),
    act:
      isHost || !ready ? (
        <button
          className={`pbtn ${isHost ? '' : 'sec'}`}
          style={{ flex: 1 }}
          disabled={busy.understood}
          onClick={() => send('understood')}
          data-testid="begrepen"
        >
          {isHost ? 'Begrepen, start!' : 'Begrepen'}
        </button>
      ) : (
        <button className="pbtn dis" style={{ flex: 1 }}>
          ✓ Wacht op de host…
        </button>
      ),
  };
}

// ---------------- jouw beurt ----------------

function TurnStartMine({ pub, me, offset, send, busy }: { pub: PublicState; me: PublicPlayer; offset: number; send: Send; busy: Busy }) {
  const left = useCountdown(pub.deadline, offset) ?? 0;
  const total = Math.max(left, 6 * pub.settings.tempo);
  const bought = pub.turn?.bought;
  const canBuy = me.tokens >= 3 && !bought;
  const mp = me.cards.length === pub.settings.goal - 1;
  useEffect(() => vibrate([150, 100, 150]), []);
  return (
    <div className="phone app amber flash" style={{ background: 'var(--amber)', color: 'var(--inkt)' }} data-testid="jij-bent">
      <div className="full" style={{ paddingBottom: 190 }}>
        {mp && <div className="mpbadge">MATCH POINT · nog 1 kaart!</div>}
        <div style={{ fontSize: 64, fontWeight: 900, lineHeight: 1 }} className="disp">
          Jij bent!
        </div>
        <div style={{ fontSize: 19, fontWeight: 600, marginTop: 12 }}>
          {bought ? (
            <>
              Kaart gekocht ✓ Je hebt nu {me.cards.length} kaarten.
              <br />
              Het nummer start over {left} s.
            </>
          ) : canBuy ? (
            <>
              Je hebt {me.tokens} tokens. Koop je eerst een kaart?
              <br />
              Daarna speel je gewoon je beurt.
            </>
          ) : (
            <>
              Muziek start vanzelf over {left} s.
              <br />
              Kopen kan alleen nu, vóór de muziek.
            </>
          )}
        </div>
        <div style={{ width: '100%', height: 10, borderRadius: 5, background: 'rgba(0,0,0,.15)', marginTop: 22, overflow: 'hidden' }}>
          <i style={{ display: 'block', height: '100%', width: `${Math.min(100, (left / Math.max(1, total)) * 100)}%`, background: 'var(--inkt)', transition: 'width .25s linear' }} />
        </div>
      </div>
      <div className="pact" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'none', flexDirection: 'column' }}>
        <button className="pbtn" style={{ background: 'var(--inkt)', color: 'var(--amber)', flex: '0 0 64px' }} onClick={() => send('startSong')} disabled={busy.startSong} data-testid="start-nummer">
          {busy.startSong ? 'Bezig…' : '▶ Start nummer'}
        </button>
        {!bought &&
          (canBuy ? (
            <button className="pbtn v" style={{ flex: '0 0 64px' }} onClick={() => send('buy')} disabled={busy.buy} data-testid="kopen">
              {busy.buy ? 'Bezig…' : '🪙 Kaart kopen · 3 tokens'}
            </button>
          ) : (
            <div className="pbtn" style={{ background: 'rgba(0,0,0,.10)', color: 'rgba(26,21,48,.55)', flex: '0 0 56px', fontSize: 17 }}>
              Kaart kopen: 3 tokens nodig (je hebt er {me.tokens})
            </div>
          ))}
      </div>
    </div>
  );
}

function PlacingMine({ pub, me, offset, send, busy, common }: { pub: PublicState; me: PublicPlayer; offset: number; send: Send; busy: Busy; common: Common }) {
  const serverSlot = pub.turn?.slot ?? null;
  const [slot, setSlot] = useState<number | null>(serverSlot);
  const lastLocal = useRef(0);
  useEffect(() => {
    // Volg de tv, behalve vlak na een eigen tik.
    if (Date.now() - lastLocal.current > 1200) setSlot(serverSlot);
  }, [serverSlot]);
  const left = useCountdown(pub.deadline, offset);
  const total = pub.settings.placeSeconds;
  const warned = useRef(false);
  useEffect(() => {
    if (left !== null && left <= 10 && left > 0 && !warned.current) {
      warned.current = true;
      vibrate(80);
    }
  }, [left]);
  const pick = (g: number | null) => {
    lastLocal.current = Date.now();
    setSlot(g);
    vibrate(10);
    send('pickSlot', { slot: g });
  };
  const red = left !== null && left <= 10;
  const lv = pub.settings.level;
  const forced = lv !== 'original';
  const serverClaim = Boolean(pub.turn?.claim);
  const [claim, setClaim] = useState(serverClaim);
  const lastClaim = useRef(0);
  useEffect(() => {
    if (Date.now() - lastClaim.current > 1200) setClaim(serverClaim);
  }, [serverClaim]);
  const serverYear = pub.turn?.yearGuess ?? null;
  const [year, setYear] = useState<number | null>(serverYear);
  const lastYear = useRef(0);
  useEffect(() => {
    if (Date.now() - lastYear.current > 1200) setYear(serverYear);
  }, [serverYear]);
  const pickYear = (y: number) => {
    lastYear.current = Date.now();
    setYear(y);
    vibrate(10);
    send('yearPick', { year: y });
  };
  const canSkip = me.tokens >= 1 && pub.canSkipSong;
  const canLock = slot !== null && (lv !== 'expert' || year !== null);
  return (
    <Shell
      {...common}
      act={
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {lv === 'expert' && <YearWheel value={year} onChange={pickYear} />}
          <button
            className={`toggle ${forced ? 'forced' : ''}`}
            style={{ margin: 0, minHeight: 52, width: '100%' }}
            role="switch"
            aria-checked={forced || claim}
            aria-disabled={forced}
            data-testid="claim"
            onClick={() => {
              if (forced) return;
              lastClaim.current = Date.now();
              setClaim(!claim);
              send('claim', { on: !claim });
            }}
          >
            🎤 {forced ? 'Noem titel + artiest (verplicht)' : 'Ik noem titel + artiest (hardop)'}
            <div className={`sw ${forced || claim ? '' : 'off'}`} />
          </button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className={`pbtn sec ${canSkip && !busy.skip ? '' : 'dis'}`} disabled={!canSkip || busy.skip} onClick={() => send('skip')} data-testid="overslaan">
              {busy.skip ? 'Bezig…' : 'Overslaan · 1'}
            </button>
            <button className={`pbtn ${canLock && !busy.lock ? '' : 'dis'}`} disabled={!canLock || busy.lock} onClick={() => send('lock')} data-testid="vastzetten">
              {busy.lock ? 'Bezig…' : lv === 'expert' && slot !== null && year === null ? 'Kies een jaar' : 'Vastzetten'}
            </button>
          </div>
        </div>
      }
    >
      <div data-phase="placing">
        <div className="hasring">
          <div className="ph1">Waar hoort dit nummer?</div>
          <div className="ph2">{slot === null ? 'Tik een plek. Oud boven, nieuw onder.' : 'Tik een andere plek om te wisselen.'}</div>
        </div>
        {left !== null && (
          <div className="pring">
            <Ring sec={left} total={total * pub.settings.tempo} color={red ? 'var(--rood)' : 'var(--amber)'} size={54} stroke={6} />
            <b className="num" style={red ? { color: 'var(--rood)' } : undefined}>
              {left}
            </b>
          </div>
        )}
        <PhoneTimeline cards={me.cards} slot={slot} onPick={pick} scrollToSlot />
      </div>
    </Shell>
  );
}

// ---------------- andermans beurt: meegokken ----------------

function useGuess(pub: PublicState, myId: string, send: Send) {
  const [g, setG] = useState<number | null>(null);
  const lastTap = useRef(0);
  const turnKey = `${pub.turn?.playerId}:${pub.songsPlayed}`;
  const key = useRef(turnKey);
  if (key.current !== turnKey) {
    key.current = turnKey;
    if (g !== null) setG(null);
  }
  const server = pub.turn?.guessers.includes(myId) ?? false;
  // Gok verdwenen bij de tv (nieuw nummer na overslaan)? Dan hier ook weg.
  useEffect(() => {
    if (!server && g !== null && Date.now() - lastTap.current > 1500) setG(null);
  }, [server, g]);
  const pick = (slot: number | null) => {
    lastTap.current = Date.now();
    setG(slot);
    vibrate(10);
    send('guess', { slot });
  };
  return { guess: g, pick };
}

function OthersTurn({ pub, me, active, send, common, spectator }: { pub: PublicState; me: { id: string }; active: PublicPlayer; send: Send; common: Common; spectator?: boolean }) {
  const { guess, pick } = useGuess(pub, me.id, send);
  const placing = pub.phase === 'placing' && !pub.turn?.locked;
  const bought = pub.lastBuy?.playerId === active.id;
  const waiting = pub.turn?.waiting;
  const sub =
    pub.phase === 'turnStart'
      ? waiting
        ? `${active.name} is even offline. We wachten 20 s, daarna slaan we de beurt over.`
        : bought
          ? `${active.name} kocht een kaart. Het nummer begint zo.`
          : 'Het nummer begint zo. Kijk mee op de tv.'
      : 'Gok stiekem mee: tik waar jij denkt dat het hoort. Telt niet voor de score, wel voor “Beste oor”.';
  return (
    <Shell {...common} act={pub.settings.reactions ? <ReactBar onReact={(e) => send('react', { emoji: e })} /> : undefined}>
      <div data-phase={pub.phase} data-testid={spectator ? 'toeschouwer' : 'andermans-beurt'}>
        {spectator && <div className="specbadge">👀 Je kijkt mee</div>}
        <div className="ph1" style={{ color: active.color }}>
          {active.name} is aan de beurt
        </div>
        <div className="ph2">{sub}</div>
        {!spectator && pub.phase === 'turnStart' && <PhoneDrinkBanner pub={pub} me={me} send={send} />}
        <PhoneTimeline
          cards={active.cards}
          slot={pub.turn?.slot ?? null}
          ownLabel={`${active.name} legt hier`}
          guess={placing ? guess : undefined}
          onPick={placing ? pick : undefined}
        />
      </div>
    </Shell>
  );
}

// ---------------- drankspel-kaart (telefoon) ----------------

function PhoneDrinkBanner({
  pub,
  me,
  send,
}: {
  pub: PublicState;
  me: { id: string; members?: string[] };
  send?: Send;
}) {
  const drinking = pub.settings.drinking;
  const teams = pub.settings.teams;
  const list = drinking ? (pub.drinks ?? []).filter((d) => d.kind !== 'bak') : [];
  const forMe = list.filter(
    (d) =>
      (d.kind === 'all' && (!d.playerIds || d.playerIds.includes(me.id))) ||
      (d.kind === 'drink' && d.playerId === me.id) ||
      (d.kind === 'give' && (d.playerId === me.id || d.targetId === me.id)),
  );
  const myDrinkKey = forMe
    .filter((d) => d.kind === 'all' || d.kind === 'drink' || (d.kind === 'give' && d.targetId === me.id))
    .map((d) => `${d.id}:${d.targetId ?? ''}`)
    .join(',');
  const lastVib = useRef('');
  useEffect(() => {
    if (myDrinkKey && myDrinkKey !== lastVib.current) {
      lastVib.current = myDrinkKey;
      vibrate([120, 60, 120]);
    }
  }, [myDrinkKey]);
  if (!forMe.length) return null;
  const others = pub.players.filter((x) => x.id !== me.id);
  const memberStr = teams && me.members?.length ? ` (${me.members.join(', ')})` : '';
  return (
    <div className="pdrink-wrap" data-testid="telefoon-drank">
      {forMe.map((d) => {
        const sipTxt = `${d.sips} ${d.sips === 1 ? 'slok' : 'slokken'}`;
        if (d.kind === 'give' && d.playerId === me.id) {
          if (d.targetId) {
            const tgt = pub.players.find((x) => x.id === d.targetId);
            return (
              <div key={d.id} className="pdrink done">
                <b>✓ {sipTxt} uitgedeeld aan {tgt?.name ?? '?'} 🍺</b>
              </div>
            );
          }
          return (
            <div key={d.id} className="pdrink give">
              <div className="pdrink-h">👉 Deel {sipTxt} uit!</div>
              <div className="pdrink-s">{d.reason} · tik wie er moet drinken:</div>
              {send && (
                <div className="pgive-btns">
                  {others.map((o) => (
                    <button
                      key={o.id}
                      className="pgive-btn"
                      onClick={() => send('giveSips', { drinkId: d.id, targetId: o.id })}
                      data-testid={`geef-slok-${o.name}`}
                    >
                      <Avatar p={o} all={pub.players} style={{ width: 28, height: 28, fontSize: 14 }} />
                      <span>{o.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        }
        const from = d.kind === 'give' && d.playerId ? pub.players.find((x) => x.id === d.playerId)?.name : null;
        return (
          <div key={d.id} className={`pdrink ${d.kind === 'all' ? 'all' : 'take'}`}>
            <div className="pdrink-h">
              🍺 {teams ? `Heel je team: ${sipTxt}!` : `Neem ${sipTxt}!`}
            </div>
            <div className="pdrink-s">
              {from ? `Uitgedeeld door ${from}` : d.reason}
              {memberStr}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------- resultaat ----------------

function Result({
  pub,
  me,
  active,
  send,
}: {
  pub: PublicState;
  me: { id: string; color: string; cards: Card[]; tokens: number; members?: string[] };
  active: PublicPlayer;
  send?: Send;
}) {
  const r = pub.reveal!;
  const card: Card = { songId: r.song.id, year: r.song.year, title: r.song.title, artist: r.song.artist };
  const mine = active.id === me.id;
  const mySteal = r.steals.find((x) => x.playerId === me.id);
  const myGuess = r.guesses.find((x) => x.playerId === me.id);
  const thief = pub.players.find((x) => x.id === r.stolenBy);
  const cand = pub.players.find((x) => x.id === r.candidate);
  const [l, rr] = r.between;
  const where = l === null ? `vóór ${rr}` : rr === null ? `na ${l}` : l === rr ? `naast ${l}` : `tussen ${l} en ${rr}`;
  useEffect(() => {
    if ((mine && r.correct) || mySteal?.outcome === 'won') vibrate([80, 60, 80, 60, 80]);
  }, [mine, r.correct, mySteal?.outcome]);

  let head: ReactNode;
  let sub = '';
  let foot = '';
  const activeOk = r.placeCorrect && (r.yearCorrect ?? true);
  if (r.pending) {
    // Pro/Expert: het oordeel van de host beslist zo.
    const meCand = r.candidate === me.id;
    head = (
      <>
        <div style={{ fontSize: 52, color: activeOk || meCand ? 'var(--mint)' : 'var(--rood)' }}>{activeOk || meCand ? '✓' : '✕'}</div>
        <div style={{ fontSize: 40, fontWeight: 900, color: activeOk || meCand ? 'var(--mint)' : 'var(--rood)', lineHeight: 1 }}>
          {mine ? (activeOk ? 'Goed gelegd!' : 'MIS!') : meCand ? 'Goed gestolen!' : `${active.name}: ${activeOk ? 'goed gelegd' : 'MIS!'}`}
        </div>
      </>
    );
    sub = `Het was ${r.song.year}${r.level === 'expert' && r.yearGuess !== null && mine ? ` (jij koos ${r.yearGuess})` : ''}.`;
    foot = mine || meCand ? `Nu nog titel + artiest: ${hostName(pub)} beoordeelt.` : cand && !activeOk ? `${cand.name} stal op een goede plek. Zo het oordeel over titel + artiest.` : `Zo beoordeelt ${hostName(pub)} titel + artiest.`;
  } else if (mySteal?.outcome === 'won') {
    head = (
      <>
        <div style={{ fontSize: 52 }}>🎉</div>
        <div style={{ fontSize: 44, fontWeight: 900, color: me.color, lineHeight: 1.05 }}>Jij stal ’m!</div>
      </>
    );
    sub = r.level === 'original' ? '+1 kaart · je token is ingeleverd' : '+1 kaart · je token krijg je terug';
    foot = `Nu ${me.cards.length} van ${pub.settings.goal} · nog ${me.tokens} ${me.tokens === 1 ? 'token' : 'tokens'}`;
  } else if (mySteal) {
    const refund = mySteal.outcome === 'refund';
    head = (
      <>
        <div style={{ fontSize: 52, color: refund ? 'var(--amber)' : 'var(--rood)' }}>{refund ? '↩︎' : '✕'}</div>
        <div style={{ fontSize: 40, fontWeight: 900, color: refund ? 'var(--amber)' : 'var(--rood)', lineHeight: 1 }}>{refund ? 'Token terug' : 'Token kwijt'}</div>
      </>
    );
    sub = refund
      ? `Je zat goed, maar ${thief?.name ?? 'iemand'} was eerder.`
      : r.correct
        ? `${active.name} zat goed, dus je steal telt niet.`
        : `${r.song.year} hoorde ${where}.`;
    foot = `Je hebt nog ${me.tokens} ${me.tokens === 1 ? 'token' : 'tokens'}.`;
  } else if (r.correct) {
    head = (
      <>
        <div style={{ fontSize: 52, color: 'var(--mint)' }}>✓</div>
        <div style={{ fontSize: mine ? 52 : 40, fontWeight: 900, color: 'var(--mint)', lineHeight: 1 }}>{mine ? 'GOED!' : `${active.name}: GOED!`}</div>
      </>
    );
    sub = `+1 kaart · nu ${r.cardsAfter} van ${pub.settings.goal}`;
    foot = mine
      ? r.claim && r.level === 'original'
        ? `Zo beoordeelt ${hostName(pub)} je titel + artiest…`
        : `Je hebt nu ${r.cardsAfter} kaarten.`
      : `Jij hebt ${me.cards.length} van ${pub.settings.goal} kaarten.`;
  } else {
    const yearMiss = r.level === 'expert' && r.placeCorrect && r.yearCorrect === false;
    head = (
      <>
        <div style={{ fontSize: 52, color: 'var(--rood)' }}>✕</div>
        <div style={{ fontSize: mine ? 52 : 40, fontWeight: 900, color: 'var(--rood)', lineHeight: 1 }}>
          {mine ? (yearMiss ? 'JAAR MIS!' : 'MIS!') : `${active.name}: MIS!`}
        </div>
      </>
    );
    sub = yearMiss ? `Plek goed, maar het was ${r.song.year} (niet ${r.yearGuess}).` : `${r.song.year} hoorde ${where}`;
    foot = mine
      ? `${thief ? `${thief.name} stal hem. ` : 'De kaart gaat weg. '}Je hebt nog ${me.cards.length} kaarten en ${me.tokens} ${me.tokens === 1 ? 'token' : 'tokens'}.`
      : thief
        ? `${thief.name} stal hem!`
        : `Jij hebt ${me.cards.length} van ${pub.settings.goal} kaarten.`;
  }
  const tid = r.pending ? 'resultaat-wacht' : mySteal ? `resultaat-steal-${mySteal.outcome}` : r.correct ? 'resultaat-goed' : 'resultaat-mis';
  if (pub.cardPause)
    return (
      <div className={`pcp ${pub.waitProceed ? 'tight' : ''}`} data-testid={tid}>
        <div className="cphead">{head}</div>
        <div className="ph2">{sub}</div>
        <PBigCard c={card} cls={r.correct || thief ? 'good' : 'bad'} />
        <PhoneDrinkBanner pub={pub} me={me} send={send} />
        <div className="ph2">
          {/* Wie zelf stal, ziet bovenaan zijn eigen steal; hier hoe het met de beurt afliep. */}
          {mySteal && !r.correct && `${active.name} zat mis${thief && thief.id !== me.id ? ` · ${thief.name} stal hem` : ''}. `}
          {foot}
        </div>
        {myGuess && (
          <div className={`guessres ${myGuess.correct ? 'ok' : ''}`} data-testid={myGuess.correct ? 'gok-goed' : 'gok-mis'}>
            {myGuess.correct ? 'Jij zat goed 👂' : 'Je gok zat ernaast'}
          </div>
        )}
      </div>
    );
  const okCls = r.correct || mySteal?.outcome === 'won' ? 'good' : !r.pending && !thief ? 'bad' : '';
  return (
    <div className="full" style={{ justifyContent: 'flex-start', paddingTop: 40 }} data-testid={tid}>
      {head}
      <div className="ph2" style={{ marginTop: 8 }}>
        {sub}
      </div>
      <div style={{ width: '100%', marginTop: 28 }}>
        <PCard c={card} cls={okCls} />
      </div>
      <div className="ph2" style={{ marginTop: 22 }}>
        {foot}
      </div>
      <PhoneDrinkBanner pub={pub} me={me} send={send} />
      {myGuess && (
        <div className={`guessres ${myGuess.correct ? 'ok' : ''}`} data-testid={myGuess.correct ? 'gok-goed' : 'gok-mis'}>
          {myGuess.correct ? 'Jij zat goed 👂' : 'Je gok zat ernaast'}
        </div>
      )}
    </div>
  );
}

// ---------------- stelen ----------------

function StealView({ pub, me, active, offset, send, busy, common }: { pub: PublicState; me: PublicPlayer; active: PublicPlayer; offset: number; send: Send; busy: Busy; common: Common }) {
  const t = pub.turn!;
  const lv = pub.settings.level;
  const left = useCountdown(pub.deadline, offset) ?? 0;
  const total = 10 * pub.settings.tempo;
  const [sel, setSel] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const years = active.cards.map((c) => c.year);
  const myStealSlot = t.steals.find((x) => x.playerId === me.id)?.slot ?? null;
  const passed = t.passed.includes(me.id);
  const eligible = t.stealEligible.includes(me.id);
  const canAct = eligible && myStealSlot === null && !passed && me.tokens >= 1;
  useEffect(() => {
    if (canAct) vibrate(300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const takenBy = (g: number) => t.steals.find((x) => x.slot === g);
  // Gekozen gat net bezet door een ander? Dan selectie loslaten.
  useEffect(() => {
    if (sel !== null) {
      const tk = takenBy(sel);
      if (tk && tk.playerId !== me.id) setSel(null);
    }
  });
  const rows: ReactNode[] = [];
  for (let g = 0; g <= active.cards.length; g++) {
    const tk = takenBy(g);
    const own = t.slot === g;
    let cls = 'v';
    let label = `vrij · ${rangeLabel(years, g)}`;
    let tappable = canAct;
    if (tk) {
      const who = pub.players.find((x) => x.id === tk.playerId);
      cls = tk.playerId === me.id ? 'sel' : 'taken';
      label = tk.playerId === me.id ? `✓ jij steelt hier: ${rangeLabel(years, g)}` : `bezet door ${who?.name ?? '?'}`;
      tappable = false;
    } else if (own && lv === 'original') {
      cls = 'own';
      label = `🔒 ${active.name} legde hier`;
      tappable = false;
    } else if (sel === g) {
      cls = 'sel';
      label = `✓ jij: ${rangeLabel(years, g)}${own ? ` (zelfde plek als ${active.name})` : ''}`;
    } else if (own) {
      cls = 'v ownv';
      label = `${active.name} legde hier · ook stelen mag`;
    } else if (!canAct) {
      cls = '';
      label = rangeLabel(years, g);
    }
    rows.push(
      <div
        key={`g${g}`}
        className={`pgap ${cls} ${tappable ? '' : 'locked'}`}
        role={tappable ? 'button' : undefined}
        data-testid={tappable ? `steal-gap-${g}` : undefined}
        onClick={tappable ? () => setSel(g) : undefined}
      >
        <span>{label}</span>
      </div>,
    );
    if (g < active.cards.length) rows.push(<PCard key={active.cards[g].songId} c={active.cards[g]} />);
  }
  let title = 'STEEL? Kies de goede plek';
  let line: ReactNode = (
    <>
      {active.name} zette vast · nog <b className="num" style={{ color: 'var(--creme)' }}>{left} s</b> · kost 1 token
      {lv !== 'original' && ' · zeg titel + artiest hardop'}
    </>
  );
  if (myStealSlot !== null) {
    title = 'Je steelt ✓';
    line = `Jouw plek: ${rangeLabel(years, myStealSlot)}. Nu duimen…`;
  } else if (passed) {
    title = 'Je past';
    line = 'Wachten op de onthulling…';
  } else if (me.tokens < 1) {
    title = `${active.name} zette vast`;
    line = lv === 'original' ? '0 tokens · verdien er een op je beurt (titel + artiest goed)' : '0 tokens · stelen kan nu niet';
  } else if (!eligible) {
    title = `${active.name} zette vast`;
    line = 'Wachten op de onthulling…';
  }
  const needYear = lv === 'expert';
  const ready = sel !== null && (!needYear || year !== null);
  return (
    <Shell
      {...common}
      frame={canAct ? 'var(--violet)' : undefined}
      act={
        canAct ? (
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {needYear && sel !== null && <YearWheel value={year} onChange={setYear} />}
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="pbtn sec" onClick={() => send('pass')} disabled={busy.pass} data-testid="pas">
                Pas
              </button>
              <button
                className={`pbtn ${ready && !busy.steal ? 'v' : 'dis'}`}
                disabled={!ready || busy.steal}
                onClick={() => sel !== null && send('steal', needYear ? { slot: sel, year } : { slot: sel })}
                data-testid="steel"
              >
                {busy.steal ? 'Bezig…' : needYear && sel !== null && year === null ? 'Kies een jaar' : 'STEEL hier · 1 token'}
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      <div data-phase="stealing" data-testid={canAct ? 'steelweergave' : 'steel-wacht'}>
        <div className="ph1" style={{ color: canAct ? '#c9bcff' : undefined }}>
          {title}
        </div>
        <div className="ph2">{line}</div>
        <div className="pbar">
          <i style={{ width: `${Math.min(100, (left / Math.max(1, total)) * 100)}%`, transition: 'width .25s linear' }} />
        </div>
        <div className="ptl">{rows}</div>
      </div>
    </Shell>
  );
}

// ---------------- doorgaan na de slokken (alleen de host) ----------------

const hostName = (pub: PublicState) => pub.players.find((x) => x.id === pub.hostId)?.name ?? 'de host';
const sipWord = (n: number) => `${n} ${n === 1 ? 'slok' : 'slokken'}`;

/** Host: overzicht van alle slokken op dit scherm. */
function DrinkOverview({ pub }: { pub: PublicState }) {
  const list = (pub.drinks ?? []).filter((d) => d.kind !== 'bak');
  const nameOf = (id: string | null | undefined) => pub.players.find((x) => x.id === id)?.name ?? '?';
  if (!list.length) return null;
  return (
    <div className="pdover" data-testid="slokken-overzicht">
      {list.map((d) => (
        <div key={d.id} className={`pdover-r ${d.kind}`}>
          {d.kind === 'all'
            ? `🍻 Iedereen: ${sipWord(d.sips)}`
            : d.kind === 'give'
              ? d.targetId
                ? `🍺 ${nameOf(d.targetId)}: ${sipWord(d.sips)} (van ${nameOf(d.playerId)})`
                : `👉 ${nameOf(d.playerId)} deelt ${sipWord(d.sips)} uit`
              : `🍺 ${nameOf(d.playerId)}: ${sipWord(d.sips)}`}
          <span>{d.reason}</span>
        </div>
      ))}
    </div>
  );
}

/** Onderbalk tijdens de pauze van 10 s (geen slokken): alleen de host kan eerder doorgaan. */
function CardPauseAct({ pub, isHost, send, busy, offset }: { pub: PublicState; isHost: boolean; send: Send; busy: Busy; offset: number }) {
  const left = useCountdown(pub.deadline, offset);
  const txt = left === null ? 'Zo verder' : `Verder over ${left} s`;
  if (!isHost)
    return (
      <div className="cpwait num" data-testid="aftelling">
        {txt}
      </div>
    );
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="cpwait num" data-testid="aftelling">
        {txt}
      </div>
      <button className="pbtn" style={{ flex: '0 0 64px', fontSize: 22 }} onClick={() => send('proceed')} disabled={busy.proceed} data-testid="doorgaan">
        Doorgaan ▶
      </button>
    </div>
  );
}

/** Onderbalk als het scherm op "Doorgaan" wacht: host krijgt de knop (en open uitdeelknoppen), de rest een wachtregel. */
function ProceedAct({ pub, meId, isHost, send, busy }: { pub: PublicState; meId: string; isHost: boolean; send: Send; busy: Busy }) {
  const openGives = pub.settings.drinking ? (pub.drinks ?? []).filter((d) => d.kind === 'give' && !d.targetId) : [];
  const blocked = openGives.length > 0;
  const nameOf = (id: string | null | undefined) => pub.players.find((x) => x.id === id)?.name ?? '?';

  if (!isHost) {
    let waitText = `Wachten tot ${hostName(pub)} doorgaat…`;
    if (blocked) {
      if (openGives.some((d) => d.playerId === meId)) {
        waitText = pub.settings.teams ? 'Het spel wacht op jullie' : 'Het spel wacht op jou';
      } else {
        const givers = [...new Set(openGives.map((d) => nameOf(d.playerId)))].join(' en ');
        waitText = `Wachten tot ${givers} uitdeelt…`;
      }
    }
    return (
      <button className="pbtn dis" disabled data-testid="wacht-doorgaan">
        {waitText}
      </button>
    );
  }

  // Is de host zelf de uitdeler, dan ziet hij alleen zijn eigen uitdeelblok bovenin, niet ook "Hardop gezegd?".
  const hostOpenGives = openGives.filter((d) => d.playerId !== meId);
  return (
    <div className={pub.cardPause ? 'cpact' : ''} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
      {hostOpenGives.length > 0 ? (
        hostOpenGives.map((d) => {
          const targets = pub.players.filter((x) => x.id !== d.playerId);
          return (
            <div key={d.id} className="openg" data-testid="host-uitdelen">
              <b>
                👉 {nameOf(d.playerId)} deelt {sipWord(d.sips)} uit
              </b>
              <div className="pdrink-s">Hardop gezegd? Tik jij de naam aan.</div>
              <div className="pgive-btns">
                {targets.map((o) => (
                  <button
                    key={o.id}
                    className="pgive-btn"
                    onClick={() => send('giveSips', { drinkId: d.id, targetId: o.id })}
                    data-testid={`host-geef-${o.name}`}
                  >
                    <Avatar p={o} all={pub.players} style={{ width: 28, height: 28, fontSize: 14 }} />
                    <span>{o.name}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })
      ) : (
        <>
          {!blocked && (
            <div className="ph2" style={{ marginTop: 0, textAlign: 'center' }}>
              Iedereen klaar met drinken? Jij bepaalt wanneer het verder gaat.
            </div>
          )}
          <DrinkOverview pub={pub} />
        </>
      )}
      <button
        className={`pbtn ${blocked ? 'dis' : ''}`}
        style={{ flex: '0 0 64px', fontSize: 22 }}
        onClick={() => send('proceed')}
        disabled={blocked || busy.proceed}
        data-testid="doorgaan"
      >
        {blocked ? 'Eerst nog uitdelen' : 'Doorgaan ▶'}
      </button>
    </div>
  );
}

// ---------------- titel + artiest: oordeel van de host ----------------

function ObjectionPhone(props: { pub: PublicState; me: PublicPlayer; send: Send; busy: Busy; common: Common; isHost: boolean; offset: number }) {
  const { body, act } = useObjection(props);
  return (
    <Shell {...props.common} act={act ?? undefined}>
      <div data-phase="objection">{body}</div>
    </Shell>
  );
}

/** Uitslag van het oordeel, met het grote kaartje (elke telefoon, ook toeschouwers). */
function JudgeResult({ pub, me, send }: { pub: PublicState; me: { id: string; members?: string[] }; send?: Send }) {
  const o = pub.objection!;
  const r = pub.reveal!;
  const res = o.result!;
  const nameOf = (id: string | null) => (id === me.id ? 'jij' : (pub.players.find((x) => x.id === id)?.name ?? '?'));
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const keep = o.mode === 'keep';
  const got = r.correct ? r.playerId : r.stolenBy;
  const ok = keep ? got !== null : res.ok;
  const mine = o.playerId === me.id;
  let txt: string;
  if (keep) txt = got ? (got === me.id ? 'De kaart is voor jou!' : `${nameOf(got)} krijgt de kaart`) : 'De kaart gaat weg.';
  else if (mine) txt = res.ok ? (res.awarded ? '+1 token voor jou!' : 'Goed, maar je zit al op 5 tokens (max).') : 'Geen token deze keer.';
  else txt = res.ok ? `${nameOf(o.playerId)} ${res.awarded ? 'krijgt +1 token' : 'zat al op 5 tokens'}` : `Titel + artiest fout: geen token voor ${nameOf(o.playerId)}`;
  const placed = r.correct || (r.placeCorrect && (r.yearCorrect ?? true) && !r.flipped);
  const yearMiss = r.level === 'expert' && r.placeCorrect && r.yearCorrect === false;
  const steal = r.steals.find((x) => x.playerId === me.id);
  return (
    <div className={`pcp ${pub.waitProceed ? 'tight' : ''}`} data-testid="oordeel-uitslag">
      <div className="cphead" style={{ color: ok ? 'var(--mint)' : 'var(--rood)' }}>
        <div>{ok ? '✓' : '✕'}</div>
        <div style={{ fontWeight: 900 }}>{ok ? 'Goedgekeurd' : 'Afgekeurd'}</div>
      </div>
      <div className="ph2">{txt}</div>
      <PBigCard c={{ songId: r.song.id, year: r.song.year, title: r.song.title, artist: r.song.artist }} cls={got ? 'good' : 'bad'} />
      <PhoneDrinkBanner pub={pub} me={me} send={send} />
      <div className="ph2" data-testid="plaatsing">
        {cap(nameOf(r.playerId))} {placed ? 'legde de kaart goed ✓' : yearMiss ? 'had de plek goed, maar het jaar mis ✕' : 'zat mis ✕'}
        {!keep && r.stolenBy ? ` · gestolen door ${nameOf(r.stolenBy)}` : ''}
        {steal ? ` · jouw steal: ${steal.outcome === 'won' ? 'gelukt ✓' : steal.outcome === 'refund' ? 'token terug' : 'token kwijt ✕'}` : ''}
      </div>
    </div>
  );
}

function useObjection({ pub, me, send, busy, isHost, offset }: { pub: PublicState; me: PublicPlayer; send: Send; busy: Busy; isHost: boolean; offset: number }) {
  const o = pub.objection!;
  const r = pub.reveal!;
  const p = pub.players.find((x) => x.id === o.playerId)!;
  const ex = o.extra ? pub.players.find((x) => x.id === o.extra!.playerId) : null;
  const card: Card = { songId: r.song.id, year: r.song.year, title: r.song.title, artist: r.song.artist };
  const keep = o.mode === 'keep';
  const host = hostName(pub);
  const rows = [
    { id: o.playerId, name: p.name, verdict: o.verdict, target: undefined as string | undefined },
    ...(o.extra && ex ? [{ id: ex.id, name: ex.name, verdict: o.extra.verdict, target: ex.id }] : []),
  ];
  const who = rows.map((x) => (x.id === me.id ? 'jij' : x.name)).join(' en ');
  if (o.result) {
    return {
      body: <JudgeResult pub={pub} me={me} send={send} />,
      act: pub.waitProceed ? (
        <ProceedAct pub={pub} meId={me.id} isHost={isHost} send={send} busy={busy} />
      ) : (
        <CardPauseAct pub={pub} isHost={isHost} send={send} busy={busy} offset={offset} />
      ),
    };
  }
  if (!isHost) {
    return {
      body: (
        <div data-testid="oordeel-wacht">
          <div className="ph1">Wachten tot {host} titel + artiest beoordeelt…</div>
          <div className="ph2">
            {rows.some((x) => x.id === me.id) ? `${host} kijkt of jij titel + artiest goed had.` : `Had ${who} titel + artiest goed? ${host} beslist.`}
            {keep ? ' Dat beslist over de kaart.' : ' Goed = +1 token.'}
          </div>
          <div style={{ marginTop: 14 }}>
            <PCard c={card} />
          </div>
          <PhoneDrinkBanner pub={pub} me={me} send={send} />
        </div>
      ),
      act: null,
    };
  }
  // Host: echte titel + artiest, Goed/Fout per rij, daarna Bevestigen.
  const ready = rows.every((x) => x.verdict !== null);
  return {
    body: (
      <div data-testid="oordeel">
        <div className="ph1">Had {who} titel + artiest goed?</div>
        <div className="ph2">Het was:</div>
        <div style={{ marginTop: 10 }}>
          <PCard c={card} />
        </div>
        <div className="ph2" style={{ marginTop: 10 }}>
          Hoofdartiest + herkenbare titel is goed. Kies en tik op <b style={{ color: 'var(--creme)' }}>Bevestigen</b>.
          {keep ? ' Dit beslist over de kaart.' : ' Goed = +1 token.'}
        </div>
        <div className="judge-rows">
          {rows.map((row) => (
            <div key={row.id} className="judge-row">
              {rows.length > 1 && <span className="judge-name">{row.id === me.id ? 'Jij' : row.name}</span>}
              <button
                className={`pbtn judge ${row.verdict === true ? 'on-ok' : 'sec'}`}
                onClick={() => send('judge', { ok: true, target: row.target })}
                aria-pressed={row.verdict === true}
                data-testid={rows.length > 1 ? `goed-${row.name}` : 'goed'}
              >
                ✓ Goed
              </button>
              <button
                className={`pbtn judge ${row.verdict === false ? 'on-no' : 'sec'}`}
                onClick={() => send('judge', { ok: false, target: row.target })}
                aria-pressed={row.verdict === false}
                data-testid={rows.length > 1 ? `fout-${row.name}` : 'fout'}
              >
                ✕ Fout
              </button>
            </div>
          ))}
        </div>
      </div>
    ),
    act: (
      <button
        className={`pbtn ${ready ? '' : 'dis'}`}
        style={{ fontSize: 22 }}
        disabled={!ready || busy.confirmJudge}
        onClick={() => send('confirmJudge')}
        data-testid="bevestigen"
      >
        {ready ? 'Bevestigen' : rows.length > 1 ? 'Kies Goed of Fout per rij' : 'Kies Goed of Fout'}
      </button>
    ),
  };
}

// ---------------- vellen ----------------

function Sheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <>
      <div onClick={onClose} style={{ position: 'absolute', inset: 0, background: 'rgba(10,8,22,.55)', zIndex: 30 }} />
      <div className="sheet" style={{ zIndex: 31, maxHeight: '85%', overflowY: 'auto' }}>
        <div className="grab" />
        {children}
        <button className="pbtn sec" style={{ width: '100%', marginTop: 14, flex: '0 0 auto' }} onClick={onClose} data-testid="sluiten">
          Sluiten
        </button>
      </div>
    </>
  );
}

function TokenSheet({ me, level, onClose }: { me: PublicPlayer; level: Level; onClose: () => void }) {
  const items: [string, string, string][] = [
    ['⏭', 'Overslaan', '1 token · eigen beurt, vóór vastzetten'],
    ['🟣', 'Stelen', level === 'original' ? '1 token · in het steelvenster van een ander' : '1 token · gelukt = token terug'],
    ['🪙', 'Kaart kopen', '3 tokens · alleen bij jouw beurtstart'],
    level === 'original' ? ['🎤', 'Verdienen', 'titel + artiest hardop goed = +1'] : ['🎤', 'Titel + artiest', `${LEVEL_NAMES[level]}: verplicht om een kaart te houden`],
  ];
  return (
    <Sheet onClose={onClose}>
      <div className="ph1">Jouw tokens: {me.tokens} van max 5</div>
      <div className="list">
        {items.map(([i, a, b]) => (
          <div key={a} className="li" style={{ minHeight: 64 }}>
            <span style={{ fontSize: 24 }}>{i}</span>
            <div>
              <div>{a}</div>
              <div style={{ fontSize: 15, color: 'var(--gedempt)', fontWeight: 600 }}>{b}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="ph2" style={{ marginTop: 16 }}>
        Mijn tijdlijn: {me.cards.map((c) => c.year).join(' · ') || 'nog leeg'}
      </div>
    </Sheet>
  );
}

function HostSheet({ pub, me, send, onClose }: { pub: PublicState; me: PublicPlayer; send: Send; onClose: () => void }) {
  const [remove, setRemove] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const active = pub.players.find((x) => x.id === pub.turn?.playerId);
  const inGame = !['lobby', 'explain', 'winner'].includes(pub.phase);
  const canSkipTurn = ['turnStart', 'placing', 'stealing'].includes(pub.phase) && active;
  const item = (label: string, onClick: () => void, enabled = true, testid?: string) => (
    <button
      key={label}
      className="li"
      style={{ height: 56, width: '100%', opacity: enabled ? 1 : 0.4, textAlign: 'left' }}
      disabled={!enabled}
      onClick={onClick}
      data-testid={testid}
    >
      {label}
    </button>
  );
  if (remove) {
    return (
      <Sheet onClose={onClose}>
        <div className="ph1">Speler verwijderen</div>
        <div className="ph2">Zijn of haar kaarten verdwijnen uit het spel.</div>
        <div className="list">
          {[...pub.players.filter((x) => x.id !== me.id), ...pub.spectators.map((x) => ({ ...x, cards: [], tokens: 0 }))].map((x) =>
            confirm === x.id ? (
              <div key={x.id} style={{ display: 'flex', gap: 8 }}>
                <button
                  className="pbtn r"
                  style={{ flex: 1, height: 56 }}
                  onClick={() => {
                    send('removePlayer', { target: x.id });
                    onClose();
                  }}
                >
                  Ja, {x.name} eruit
                </button>
                <button className="pbtn sec" style={{ flex: '0 0 30%', height: 56 }} onClick={() => setConfirm(null)}>
                  Nee
                </button>
              </div>
            ) : (
              item(`👤 ${x.name}${pub.spectators.some((sp) => sp.id === x.id) ? ' (kijkt mee)' : ''}`, () => setConfirm(x.id))
            ),
          )}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet onClose={onClose}>
      <div className="ph1">Hostmenu</div>
      <div className="ph2">Alleen zichtbaar voor jou (host).</div>
      <div className="list" data-testid="hostmenu">
        {inGame &&
          item(
            pub.paused ? '▶ Verder spelen' : '⏸ Pauze',
            () => {
              send('pause');
              onClose();
            },
            true,
            'pauze',
          )}
        {inGame &&
          item(
            `⏭ Beurt van ${active?.name ?? '…'} overslaan`,
            () => {
              send('skipTurn');
              onClose();
            },
            Boolean(canSkipTurn),
            'beurt-overslaan',
          )}
        {inGame &&
          item(
            '↩︎ Uitslag omdraaien',
            () => {
              send('flipVerdict');
              onClose();
            },
            pub.canFlipVerdict,
            'omdraaien',
          )}
        {inGame &&
          pub.canFlipClaim &&
          item(
            '↩︎ Titel + artiest omdraaien',
            () => {
              send('flipClaim');
              onClose();
            },
            true,
            'claim-omdraaien',
          )}
        {inGame &&
          item(
            '🔁 Nummer opnieuw starten',
            () => {
              send('restartSong');
              onClose();
            },
            pub.phase === 'placing',
          )}
        {item('👤 Speler verwijderen…', () => setRemove(true), pub.players.length > 1 || pub.spectators.length > 0)}
        {inGame &&
          (confirm === 'stop' ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className="pbtn r"
                style={{ flex: 1, height: 56 }}
                onClick={() => {
                  send('stopGame');
                  onClose();
                }}
              >
                Ja, stoppen
              </button>
              <button className="pbtn sec" style={{ flex: '0 0 30%', height: 56 }} onClick={() => setConfirm(null)}>
                Nee
              </button>
            </div>
          ) : (
            item('⏹ Spel stoppen', () => setConfirm('stop'))
          ))}
      </div>
    </Sheet>
  );
}

/** Host: "Is dit Sanne?" bij "Ik speelde al" (CONCEPT 2.9). */
function ReclaimBanner({ pub, send }: { pub: PublicState; send: Send }) {
  const r = pub.reclaims[0];
  const who = r && pub.players.find((p) => p.id === r.target);
  if (!r || !who) return null;
  return (
    <div className="reclaimp" data-testid="host-reclaim">
      <div>
        <b>Is dit {who.name}?</b>
        <span>Nieuwe telefoon wil verder als {who.name}.</span>
      </div>
      <button className="pbtn" style={{ height: 48, flex: '0 0 64px' }} onClick={() => send('confirmReclaim', { requester: r.id, ok: true })} data-testid="reclaim-ja">
        Ja
      </button>
      <button className="pbtn sec" style={{ height: 48, flex: '0 0 64px' }} onClick={() => send('confirmReclaim', { requester: r.id, ok: false })}>
        Nee
      </button>
    </div>
  );
}

// ---------------- tussenstand, winnaar ----------------

function turnsUntil(pub: PublicState, meIdx: number): number {
  const n = pub.players.length;
  return (meIdx - pub.turnIndex + n) % n;
}

function StandingsPhone({ pub, me, send, hideTitle }: { pub: PublicState; me: { id: string; members?: string[] }; send?: Send; hideTitle?: boolean }) {
  const rows = [...pub.players].sort((a, b) => b.cards.length - a.cards.length || b.tokens - a.tokens);
  const pos = rows.findIndex((p) => p.id === me.id) + 1;
  const next = pub.players[pub.turnIndex];
  const meIdx = pub.players.findIndex((p) => p.id === me.id);
  const until = meIdx >= 0 ? turnsUntil(pub, meIdx) : 0;
  return (
    <>
      {!hideTitle && <div className="ph1">Tussenstand</div>}
      <div className="ph2">
        {pos > 0 ? `Jij staat ${pos}e. ` : ''}Volgende beurt: {next?.id === me.id ? 'jij!' : next?.name}.
        {until > 0 ? ` Jij bent over ${until} ${until === 1 ? 'beurt' : 'beurten'}.` : ''}
      </div>
      {!hideTitle && <PhoneDrinkBanner pub={pub} me={me} send={send} />}
      <div className="list">
        {rows.slice(0, 6).map((p, i) => (
          <div key={p.id} className="li" style={p.id === me.id ? { boxShadow: '0 0 0 2px var(--amber)' } : undefined}>
            {i + 1}. <Avatar p={p} all={pub.players} />
            {p.name}
            <span className="r num">
              {p.cards.length}/{pub.settings.goal}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Hele slokkenlijst van het potje; de eigen speler of het eigen team is gemarkeerd. */
function SipList({ pub, meId }: { pub: PublicState; meId: string }) {
  const teams = pub.settings.teams;
  return (
    <div className="psips" data-testid="slokkenlijst">
      <h3>
        🍺 Slokken dit potje
        {teams && <small>zoveel nam ieder teamlid</small>}
      </h3>
      {sipRows(pub).map(({ player: p, sips, bak }) => (
        <div key={p.id} className={`psip ${p.id === meId ? 'me' : ''}`} data-testid={p.id === meId ? 'slokken-ik' : undefined}>
          <Avatar p={p} all={pub.players} />
          <div className="who">
            <b>
              {p.name}
              {p.id === meId && <em> · {teams ? 'jullie' : 'jij'}</em>}
            </b>
            {teams && p.members?.length ? <small>{p.members.join(', ')}</small> : null}
          </div>
          <span className="num">
            {sips}
            {bak && ' + bak'}
          </span>
        </div>
      ))}
    </div>
  );
}

function WinnerPhone({ pub, me, send, isHost }: { pub: PublicState; me: { id: string; cards: Card[]; members?: string[] }; send: Send; isHost: boolean }) {
  const w = pub.players.find((p) => p.id === pub.winnerId)!;
  const mine = w.id === me.id;
  const rows = [...pub.players].sort((a, b) => b.cards.length - a.cards.length || b.tokens - a.tokens);
  const pos = rows.findIndex((p) => p.id === me.id) + 1;
  const prizes = pub.awards.filter((a) => a.playerId === me.id);
  const prizeTxt = prizes.map((a) => `${a.icon} ${a.title}`).join(', ');
  const bakIds = pub.settings.drinking ? (pub.drinks ?? []).filter((d) => d.kind === 'bak').map((d) => d.playerId) : [];
  const isBak = bakIds.includes(me.id);
  const bakNames = bakIds
    .map((id) => pub.players.find((x) => x.id === id)?.name)
    .filter(Boolean)
    .join(' & ');
  const teams = pub.settings.teams;
  const drinking = pub.settings.drinking; // dan staat de slokkenlijst eronder en is de kop kleiner
  useEffect(() => {
    if (mine) vibrate([100, 80, 100, 80, 100]);
    else if (isBak) vibrate([220, 90, 220, 90, 320]);
  }, [mine, isBak]);
  const hostBtns = isHost ? (
    <div className={drinking ? 'winbtns row' : 'winbtns'}>
      <button
        className="pbtn"
        style={mine ? { background: 'var(--inkt)', color: 'var(--amber)', flex: '0 0 64px' } : { flex: '0 0 64px' }}
        onClick={() => send('rematch')}
        data-testid="nog-een-potje"
      >
        Nog een potje
      </button>
      <button
        className="pbtn sec"
        style={mine ? { flex: '0 0 56px', background: 'rgba(0,0,0,.12)', color: 'var(--inkt)' } : { flex: '0 0 56px' }}
        onClick={() => send('lobby')}
        data-testid="terug-lobby"
      >
        Terug naar lobby
      </button>
    </div>
  ) : null;
  return (
    <div
      className={`phone app ${drinking ? 'winsips' : ''}`}
      data-testid={mine ? 'winnaar-ik' : isBak ? 'verliezer-bak' : 'winnaar-ander'}
      style={
        mine
          ? { background: 'radial-gradient(500px 500px at 50% 35%,#ffcd73,var(--amber) 55%,#b56a0f)', color: 'var(--inkt)' }
          : isBak
            ? { background: 'radial-gradient(500px 500px at 50% 35%,#ff6b7a,#b81d33 65%,#3b0915)', color: '#fff' }
            : undefined
      }
    >
      <div className="full" style={drinking ? undefined : { paddingBottom: isHost ? 170 : 30 }}>
        {mine ? (
          <>
            <div className="wemo" style={{ fontSize: 110, lineHeight: 1 }}>👑</div>
            <div style={{ fontSize: 46, fontWeight: 900, lineHeight: 1.05, marginTop: 10 }} className="disp wbig">
              {teams ? 'Jullie zijn de' : 'Jij bent de'}
              <br />
              Tune Master!
            </div>
            <div style={{ fontSize: 19, fontWeight: 700, marginTop: 14 }}>
              {me.cards.length} kaarten
              {prizeTxt ? (
                <>
                  <br />
                  Prijs: {prizeTxt}
                </>
              ) : null}
              {bakNames ? (
                <>
                  <br />
                  🍺 Bak trekken: {bakNames}
                </>
              ) : null}
            </div>
          </>
        ) : isBak ? (
          <>
            <div className="wemo" style={{ fontSize: 110, lineHeight: 1 }}>🍺</div>
            <div style={{ fontSize: 48, fontWeight: 900, lineHeight: 1.05, marginTop: 10 }} className="disp wbig">
              {teams ? 'HEEL HET TEAM' : 'BAK'}
              <br />
              {teams ? 'TREKT EEN BAK!' : 'TREKKEN!'}
            </div>
            <div style={{ fontSize: 20, fontWeight: 700, marginTop: 14, opacity: 0.95 }}>
              {teams && me.members?.length ? `${me.members.join(' · ')} — ` : ''}
              Laatste plek met {me.cards.length} {me.cards.length === 1 ? 'kaart' : 'kaarten'} · glas atten!
            </div>
            <div style={{ fontSize: 17, fontWeight: 600, marginTop: 10, opacity: 0.85 }}>
              👑 {w.name} won het potje
            </div>
          </>
        ) : (
          <>
            <div className="wemo" style={{ fontSize: 70, lineHeight: 1 }}>👑</div>
            <div className="wbig" style={{ fontSize: 40, fontWeight: 900, color: w.color, marginTop: 10 }}>{w.name} wint!</div>
            <div className="ph2" style={{ marginTop: 12, fontSize: 19 }}>
              {pos > 0 ? `Jij werd ${pos}e met ${me.cards.length} kaarten.` : 'Bedankt voor het meekijken!'}
              {prizeTxt ? ` Prijs: ${prizeTxt}.` : ''}
            </div>
            {bakNames && (
              <div className="pbak">🍺 Bak trekken: {bakNames}!</div>
            )}
          </>
        )}
        {drinking ? (
          <SipList pub={pub} meId={me.id} />
        ) : (
          <div style={{ fontSize: 16, fontWeight: 600, marginTop: 24, opacity: 0.75 }}>Kijk naar de tv</div>
        )}
      </div>
      {hostBtns && (
        <div className="pact" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'none', flexDirection: 'column' }}>
          {hostBtns}
        </div>
      )}
    </div>
  );
}

// ---------------- toeschouwer ----------------

function SpectatorApp({ pub, sp, send, toast, net, back }: { pub: PublicState; sp: PublicSpectator; send: Send; toast: string | null; net: boolean; back: boolean }) {
  const active = pub.players.find((x) => x.id === pub.turn?.playerId) ?? null;
  const me = { id: sp.id, name: sp.name, color: sp.color, cards: [] as Card[], tokens: 0, online: true };
  const common: Common = { net, back, toast };
  if (pub.phase === 'winner') return <WinnerPhone pub={pub} me={me} send={send} isHost={false} />;
  if ((pub.phase === 'turnStart' || pub.phase === 'placing') && active && !pub.turn?.locked)
    return <OthersTurn pub={pub} me={me} active={active} send={send} common={common} spectator />;
  let body: ReactNode;
  if (pub.phase === 'reveal' && pub.reveal && active) body = <Result pub={pub} me={me} active={active} />;
  else if (pub.phase === 'objection' && pub.objection?.result && pub.reveal) body = <JudgeResult pub={pub} me={me} />;
  else if (pub.phase === 'standings') body = <StandingsPhone pub={pub} me={me} />;
  else
    body = (
      <>
        <div className="ph1">{active ? `${active.name} is aan de beurt` : 'Kijk mee op de tv'}</div>
        <div className="ph2">{pub.phase === 'stealing' ? 'De anderen mogen nu stelen…' : 'Zo verder.'}</div>
      </>
    );
  return (
    <Shell {...common} act={pub.settings.reactions ? <ReactBar onReact={(e) => send('react', { emoji: e })} /> : undefined}>
      <div data-testid="toeschouwer" data-phase={pub.phase}>
        <div className="specbadge">👀 Je kijkt mee, {sp.name}</div>
        {body}
      </div>
    </Shell>
  );
}

// ---------------- startkaarten: wie begint ----------------

function WhoStarts({ pub, me, offset }: { pub: PublicState; me: PublicPlayer; offset: number }) {
  const starter = pub.players.find((x) => x.id === pub.dealInfo?.playerId);
  const mine = starter?.id === me.id;
  useCountdown(pub.deadline, offset); // elke 250 ms opnieuw tekenen
  if (!pub.dealInfo?.random) return <>{mine ? 'Jij hebt de oudste kaart: jij begint!' : `${starter?.name} heeft de oudste kaart en begint.`}</>;
  // De uitslag pas tonen als de loting op de tv klaar is.
  const drawing = pub.deadline !== null && drawProgress(pub.deadline - (Date.now() + offset), pub.players.length, pub.settings.tempo) < 1;
  return <span data-testid="wie-begint">{drawing ? 'De tv loot wie begint…' : mine ? 'De loting koos jou: jij begint!' : `De loting koos ${starter?.name}: die begint.`}</span>;
}

// ---------------- hoofdcomponent ----------------

export default function PhoneApp() {
  const ph = usePhone();
  const { pub, session } = ph;
  const me = useMemo(() => pub?.players.find((p) => p.id === session?.playerId) ?? null, [pub, session]);
  const sp = useMemo(() => pub?.spectators.find((p) => p.id === session?.playerId) ?? null, [pub, session]);
  const [sheet, setSheet] = useState<'tokens' | 'host' | null>(null);
  useWakeLock(Boolean(me || sp));

  if (netMode() === 'supabase' && !supabaseConfigured())
    return (
      <Shell>
        <div className="ph1" style={{ marginTop: 30 }}>
          Even geduld
        </div>
        <div className="ph2">Deze versie van de site mist nog een instelling, waardoor telefoons de tv niet kunnen bereiken. Zeg het tegen de host.</div>
      </Shell>
    );
  if (!session) return <CodeEntry initial={ph.initialCode} onJoin={ph.joinByCode} />;
  if (sp && pub) return <SpectatorApp pub={pub} sp={sp} send={ph.send} toast={ph.toast} net={ph.conn === 'lost'} back={ph.back} />;
  if (!me) return <NameColor pub={pub} send={ph.send} busy={Boolean(ph.busy.join)} toast={ph.toast} myId={session.playerId} />;

  const p = pub!;
  const isHost = p.hostId === me.id;
  const active = p.players.find((x) => x.id === p.turn?.playerId) ?? null;
  const mine = active?.id === me.id;
  const net = ph.conn === 'lost';
  const sheetEl =
    sheet === 'tokens' ? (
      <TokenSheet me={me} level={p.settings.level} onClose={() => setSheet(null)} />
    ) : sheet === 'host' && isHost ? (
      <HostSheet pub={p} me={me} send={ph.send} onClose={() => setSheet(null)} />
    ) : null;
  const common: Common = {
    me,
    all: p.players,
    goal: p.settings.goal,
    net,
    back: ph.back,
    toast: ph.toast,
    onTop: () => setSheet('tokens'),
    onGear: isHost ? () => setSheet('host') : undefined,
    sheet: sheetEl,
    banner: isHost ? <ReclaimBanner pub={p} send={ph.send} /> : undefined,
  };
  const reacts = p.settings.reactions ? <ReactBar onReact={(e) => ph.send('react', { emoji: e })} /> : null;

  if (p.phase === 'winner') return <WinnerPhone pub={p} me={me} send={ph.send} isHost={isHost} />;
  if (p.paused)
    return (
      <Shell {...common}>
        <div data-phase="paused">
          <div className="ph1">{p.pausedBy === 'system' ? 'Even wachten 🔌' : 'Pauze ☕'}</div>
          <div className="ph2">
            {p.pausedBy === 'system'
              ? 'De muziek op de tv hapert. De tv lost het op; er gaat niets verloren.'
              : isHost
                ? 'Ga verder via ⚙︎ rechtsboven.'
                : 'De host gaat zo verder.'}
          </div>
          <StandingsPhone pub={p} me={me} hideTitle />
        </div>
      </Shell>
    );
  if (p.phase === 'turnStart' && mine && !net && !sheet && !p.turn?.waiting)
    return <TurnStartMine pub={p} me={me} offset={ph.offset} send={ph.send} busy={ph.busy} />;

  let body: ReactNode = null;
  let act: ReactNode = null;
  switch (p.phase) {
    case 'lobby':
      return <Waiting pub={p} me={me} send={ph.send} busy={ph.busy} isHost={isHost} common={common} />;
    case 'explain': {
      const ex = explainPhone({ pub: p, me, send: ph.send, busy: ph.busy, isHost });
      body = ex.body;
      act = ex.act;
      break;
    }
    case 'deal': {
      body = (
        <>
          <div className="ph1">Je startkaart</div>
          <div className="ph2">
            Deze ligt open in je tijdlijn. <WhoStarts pub={p} me={me} offset={ph.offset} />
          </div>
          <div style={{ marginTop: 18 }}>{me.cards[0] && <PCard c={me.cards[0]} cls="good" />}</div>
          <div className="ph2" style={{ marginTop: 18 }}>
            Je hebt {me.tokens} tokens. Tik bovenaan op je naam voor uitleg.
          </div>
        </>
      );
      break;
    }
    case 'turnStart':
    case 'placing':
    case 'stealing': {
      if (mine && p.phase === 'placing' && !p.turn?.locked) {
        return <PlacingMine pub={p} me={me} offset={ph.offset} send={ph.send} busy={ph.busy} common={common} />;
      } else if (mine && p.phase !== 'turnStart') {
        const years = me.cards.map((c) => c.year);
        const slot = p.turn?.slot ?? null;
        const [l, r] = slot === null ? [null, null] : gapNeighbours(years, slot);
        const steals = p.turn?.steals ?? [];
        body = (
          <div data-testid="vastgezet">
            <div className="ph1">Vastgezet ✓</div>
            <div className="ph2">
              {slot === null ? 'Geen plek gekozen.' : l === null ? `Vóór ${r}.` : r === null ? `Na ${l}.` : `Tussen ${l} en ${r}.`}
              {p.turn?.yearGuess ? ` Jaar: ${p.turn.yearGuess}.` : ''} Nu duimen…
              {p.phase === 'stealing' ? ' de anderen mogen 10 s stelen.' : ''}
            </div>
            <PhoneTimeline
              cards={me.cards}
              slot={slot}
              ownLabel="Jouw keuze"
              marks={Object.fromEntries(steals.filter((st) => st.slot !== slot).map((st) => [st.slot, `🟣 ${p.players.find((x) => x.id === st.playerId)?.name ?? '?'} steelt hier`]))}
            />
          </div>
        );
        act = <button className="pbtn dis">Wachten op de onthulling…</button>;
      } else if (mine) {
        // Eigen beurtstart terwijl het hostmenu open is of de verbinding hapert.
        body = (
          <div data-testid="jij-bent-klein">
            <div className="ph1">Jij bent aan de beurt!</div>
            <div className="ph2">Sluit het menu om te starten.</div>
          </div>
        );
      } else if (active && p.phase === 'stealing') {
        return <StealView pub={p} me={me} active={active} offset={ph.offset} send={ph.send} busy={ph.busy} common={common} />;
      } else if (active) {
        return <OthersTurn pub={p} me={me} active={active} send={ph.send} common={common} />;
      }
      break;
    }
    case 'reveal':
      if (p.reveal && active) body = <Result pub={p} me={me} active={active} send={ph.send} />;
      if (p.waitProceed) act = <ProceedAct pub={p} meId={me.id} isHost={isHost} send={ph.send} busy={ph.busy} />;
      else if (p.cardPause) act = <CardPauseAct pub={p} isHost={isHost} send={ph.send} busy={ph.busy} offset={ph.offset} />;
      break;
    case 'objection':
      if (p.objection && p.reveal) return <ObjectionPhone pub={p} me={me} send={ph.send} busy={ph.busy} common={common} isHost={isHost} offset={ph.offset} />;
      break;
    case 'standings':
      body = <StandingsPhone pub={p} me={me} send={ph.send} />;
      act = p.waitProceed ? <ProceedAct pub={p} meId={me.id} isHost={isHost} send={ph.send} busy={ph.busy} /> : reacts;
      break;
  }

  return (
    <Shell {...common} act={act}>
      <div data-phase={p.phase}>{body}</div>
    </Shell>
  );
}

import { useEffect, useState } from 'react';
import type { CardRecord, FairnessInfo } from '../../game/gameTypes';
import { HISTORY_SIZE, useGameState } from '../../hooks/useGameState';
import { formatMoney } from '../../utils/money';

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The card's seed: sent with the card, or the game's last revealed seed if that is the one the card used. */
function seedOf(card: CardRecord, info: FairnessInfo | null): string | null {
  if (card.proof.serverSeed) return card.proof.serverSeed;
  const previous = info?.previous;
  return previous && previous.serverSeedHash.toLowerCase() === card.proof.serverSeedHash.toLowerCase() ? previous.serverSeed : null;
}

/** Hashes each revealed seed in the browser: seed → whether it matches. Empty where crypto.subtle is missing (plain http). */
function useHashChecks(cards: CardRecord[], info: FairnessInfo | null): Map<string, boolean> {
  const [checks, setChecks] = useState(() => new Map<string, boolean>());
  useEffect(() => {
    if (!globalThis.crypto?.subtle) return;
    let alive = true;
    const pending = cards
      .map((card) => ({ seed: seedOf(card, info), hash: card.proof.serverSeedHash.toLowerCase() }))
      .filter((c): c is { seed: string; hash: string } => c.seed !== null);
    void Promise.all(pending.map(async ({ seed, hash }) => [seed, (await sha256Hex(seed)) === hash] as const)).then((results) => {
      if (alive) setChecks(new Map(results));
    });
    return () => {
      alive = false;
    };
  }, [cards, info]);
  return checks;
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div className="fair__value">
      <span className="fair__label">{label}</span>
      <code>{value}</code>
    </div>
  );
}

function Check({ ok, children }: { ok: boolean; children: string }) {
  return <p className={`fair__check fair__check--${ok ? 'ok' : 'bad'}`}>{`${ok ? '✓' : '✗'} ${children}`}</p>;
}

function CardProofDetails({ card, info, open, checks }: { card: CardRecord; info: FairnessInfo | null; open: boolean; checks: Map<string, boolean> }) {
  const { proof } = card;
  const seed = seedOf(card, info);
  const matches = seed ? checks.get(seed) : undefined;
  const time = new Date(card.finishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <details className="fair__card" open={open}>
      <summary>
        <span className="fair__time">{time}</span>
        <span>Bet {formatMoney(card.bet, card.currency)}</span>
        <span className="fair__win">{card.totalWin > 0 ? `Won ${formatMoney(card.totalWin, card.currency)}` : 'No win'}</span>
        <span className="fair__mark" data-ok={matches === undefined ? undefined : matches} aria-hidden="true">
          {matches === undefined ? '…' : matches ? '✓' : '✗'}
        </span>
      </summary>
      <Value label="Server seed hash" value={proof.serverSeedHash} />
      <Value label="Server seed (revealed)" value={seed ?? 'Not revealed yet'} />
      {proof.clientSeed && <Value label="Client seed" value={proof.clientSeed} />}
      <Value label="Nonce" value={String(proof.nonce)} />
      {matches !== undefined && (
        <Check ok={matches}>
          {matches ? 'The SHA-256 of the seed matches its hash.' : 'The SHA-256 of the seed does not match its hash.'}
        </Check>
      )}
      {proof.announcedHash &&
        (proof.announcedHash.toLowerCase() === proof.serverSeedHash.toLowerCase() ? (
          <Check ok>This hash was published before you bought the card.</Check>
        ) : (
          <p className="fair__note">
            Another player’s card was drawn between, so this card’s hash wasn’t the one published before you bought it.
          </p>
        ))}
    </details>
  );
}

/** The Provably fair tab: the next card's seed hash, and each finished card's seed with a SHA-256 check. */
export function FairnessPanel() {
  const { store, actions } = useGameState();
  const [info, setInfo] = useState<FairnessInfo | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'demo' | 'failed'>('loading');
  const cards = store.history;
  const checks = useHashChecks(cards, info);

  // Read again after every card, so the next card's hash is always current.
  useEffect(() => {
    let alive = true;
    actions.loadFairness().then(
      (fairness) => {
        if (!alive) return;
        setInfo(fairness);
        setStatus(fairness ? 'ready' : 'demo');
      },
      () => alive && setStatus('failed'),
    );
    return () => {
      alive = false;
    };
  }, [actions, cards.length]);

  return (
    <div className="fair">
      <p className="paytable__intro">
        Before you buy a card, the game server publishes the SHA-256 hash of a secret server seed. Your card is drawn from
        that seed, a client seed and a nonce, so the hash fixes the result before you bet: any other seed would have a
        different hash. Straight after the card, its seed is revealed so you can check it, and the next card gets a new one.
      </p>

      {status === 'demo' ? (
        <p className="fair__empty">This demo draws its cards in your browser, so there are no server seeds to check.</p>
      ) : (
        <>
          <h3 className="fair__heading">Next card</h3>
          {info ? (
            <Value label="Server seed hash" value={info.nextServerSeedHash} />
          ) : (
            <p className="fair__empty">{status === 'failed' ? 'Couldn’t reach the game server.' : 'Loading…'}</p>
          )}

          <h3 className="fair__heading">Your cards</h3>
          {cards.length === 0 ? (
            <p className="fair__empty">Finish a card and its seed appears here, ready to check.</p>
          ) : (
            cards.map((card, i) => <CardProofDetails key={card.roundId} card={card} info={info} open={i === 0} checks={checks} />)
          )}

          <p className="paytable__small">
            To check a card yourself, put its server seed into any SHA-256 tool as text and compare the result with its hash.
            The last {HISTORY_SIZE} cards of this visit are listed.
          </p>
        </>
      )}
    </div>
  );
}

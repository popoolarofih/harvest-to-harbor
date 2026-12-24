'use client';
import { useState } from 'react';
import { HELP_LITRES, money } from '../../game/simulation';
import { lendHand, useFriends } from '../../stores/friends';
import { useGameStore } from '../../stores/gameStore';
import { endVisit } from '../../stores/session';
import { Face } from './icons';

/** Everything on screen while walking round a friend's farm. */
export default function VisitHud() {
  const friend = useGameStore(s => s.visiting?.friend), { busy, sent } = useFriends(), [error, setError] = useState<string | null>(null);
  if (!friend) return null;
  const helped = sent.includes(`help:${friend.uid}`);
  const help = async () => { await lendHand(); setError(useFriends.getState().error); };
  return (
    <div className="hud visit">
      <section className="visit-bar" aria-label={`Visiting ${friend.farm}`}>
        <Face name={`look-${friend.avatar}-${friend.skin}`} size={48} />
        <div><b>{friend.farm}</b><small>{friend.name}, day {friend.day}. Worth {money(friend.value)}.</small>{error && <small role="alert">{error}</small>}</div>
        <div className="btns"><button className="buy quiet" onClick={() => void help()} disabled={!!busy || helped}>{helped ? 'You helped today' : 'Fill their tank'}{!helped && <small>{HELP_LITRES} L of water</small>}</button><button className="buy" onClick={() => endVisit()}>Go home</button></div>
      </section>
      <p className="visit-hint">Tap the ground to walk. You can look at everything here, and nothing you do changes it.</p>
    </div>
  );
}

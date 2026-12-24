'use client';
import { Check, Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { farmCard, farmMessage } from '../../game/farmCard';
import { CARD_H, CARD_W, PHOTO_H, drawFarmCard } from '../../lib/drawFarmCard';
import { SITE_URL } from '../../lib/site';
import { useGameStore } from '../../stores/gameStore';
import { photographFarm } from '../world/photo';

export const useShareFarm = create<{ open: boolean }>(() => ({ open: false }));
export const openShareFarm = () => useShareFarm.setState({ open: true });
const close = () => useShareFarm.setState({ open: false });

export function ShareFarm() {
  return useShareFarm(s => s.open) ? <ShareSheet /> : null;
}

/** A picture of the player's own farm, made on their device, ready to send. */
function ShareSheet() {
  const [card] = useState(() => farmCard(useGameStore.getState()));
  const [made, setMade] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false), [copied, setCopied] = useState(false);
  const message = farmMessage(card);
  useEffect(() => {
    let gone = false, url = '';
    drawFarmCard(card, photographFarm(CARD_W, PHOTO_H)).then(blob => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      setMade({ file: new File([blob], 'my-ginger-farm.jpg', { type: 'image/jpeg' }), url });
    }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; if (url) URL.revokeObjectURL(url); };
  }, [card]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);
  // Phones hand the picture straight to WhatsApp, Instagram and the rest. Most computers can only save it.
  const canSend = useMemo(() => !!made && !!navigator.canShare?.({ files: [made.file] }), [made]);
  // Closing the phone's own share sheet isn't an error.
  const send = () => { if (made) navigator.share({ files: [made.file], text: `${message} ${SITE_URL}` }).catch(() => {}); };
  const copy = () => navigator.clipboard?.writeText(`${message} ${SITE_URL}`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }, () => {});
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal share-farm" role="dialog" aria-modal="true" aria-label="Share my farm" onClick={e => e.stopPropagation()}>
        <div className="between"><h2>Share my farm</h2><button className="round-btn" onClick={close} aria-label="Close"><X size={17} aria-hidden /></button></div>
        <div className="share-body">
          <div className="share-picture" aria-busy={!made && !failed}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {made ? <img src={made.url} alt={`${card.farm}, day ${card.day}: ${card.figures.map(f => `${f.value} ${f.label}`).join(', ')}`} width={CARD_W} height={CARD_H} />
              : <span>{failed ? 'The picture could not be made on this device. You can still send the link.' : 'Taking a picture of your farm'}</span>}
          </div>
          <div className="share-actions">
            {canSend && <button className="buy" onClick={send}><span><Share2 size={17} aria-hidden /> Share picture</span></button>}
            {made && <a className={`buy ${canSend ? 'quiet' : ''}`} href={made.url} download={made.file.name}><span><Download size={17} aria-hidden /> Save picture</span></a>}
            <a className="buy quiet" href={`https://wa.me/?text=${encodeURIComponent(`${message} ${SITE_URL}`)}`} target="_blank" rel="noopener noreferrer"><span><MessageCircle size={17} aria-hidden /> Send link on WhatsApp</span></a>
            <button className="buy quiet" onClick={copy}><span>{copied ? <Check size={17} aria-hidden /> : <Copy size={17} aria-hidden />} {copied ? 'Copied' : 'Copy message'}</span></button>
            <small className="muted">The picture is made on your device and shows the farm and farmer names you chose. It goes only where you send it.</small>
          </div>
        </div>
      </div>
    </div>
  );
}

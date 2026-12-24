'use client';
import { useEffect, useState } from 'react';
import { money } from '../../game/simulation';
import type { SaveFile } from '../../game/save';
import { readSave } from '../../stores/persistence';
import { connectCloud, deleteCloudData, resolveConflict, signIn, signOutCloud, sync, useCloud } from '../../stores/cloud';
import { cloudConfigured } from '../../lib/firebase';
import { ConfirmDialog, savedLabel } from './Menus';

/** Turn cloud saves on or off. Only rendered when the game has a Firebase project behind it. */
export function CloudSave() {
  const { state, user, syncedAt, error } = useCloud();
  const [ready, setReady] = useState(false), [deleting, setDeleting] = useState(false);
  useEffect(() => { void connectCloud().then(() => setReady(true)); }, []);
  if (!user) return (
    <div className="cloud-box">
      <p className="small">Sign in to keep a copy of your farm online and carry on from any phone or computer. The game works the same without it.</p>
      <button className="action primary" onClick={signIn} disabled={!ready}><strong>{ready ? 'Sign in with Google' : 'Getting ready…'}</strong></button>
      {error && <p className="alert small" role="alert">{error}</p>}
    </div>
  );
  return (
    <div className="cloud-box">
      <p className="small" role="status"><b>{state === 'synced' ? `Copied to the cloud. ${savedLabel(syncedAt)}.` : state === 'conflict' ? 'Waiting for you to choose a farm.' : state === 'error' ? 'Not copied yet.' : 'Copying your farm…'}</b><br />Signed in as {user.email ?? 'a Google account'}.</p>
      {error && <p className="alert small" role="alert">{error}</p>}
      <div className="action-grid">
        <button className="action" onClick={() => void sync()} disabled={state === 'syncing' || state === 'loading'}><strong>Copy now</strong></button>
        <button className="action" onClick={() => void signOutCloud()}><strong>Sign out</strong></button>
      </div>
      <button className="link" onClick={() => setDeleting(true)}>Delete my cloud save and account</button>
      {deleting && <ConfirmDialog title="Delete your cloud save?" confirm="Delete cloud save" danger onCancel={() => setDeleting(false)} onConfirm={() => { setDeleting(false); void deleteCloudData(); }}>
        <p>The online copy, your friends, your ranking and your sign-in record are removed for good. The farm in this browser stays. Things you bought are tied to this account, so they can&apos;t be brought back to another farm afterwards.</p>
      </ConfirmDialog>}
    </div>
  );
}

/** The way in for sections that need an account, with a sentence on why. */
export function SignIn({ why }: { why: string }) {
  const { user, state, error } = useCloud(), [ready, setReady] = useState(false);
  useEffect(() => { void connectCloud().then(() => setReady(true)); }, []);
  if (user) return null;
  if (!cloudConfigured) return <p className="muted">Signing in is not switched on for this copy of the game.</p>;
  return <div className="sign-in"><p>{why}</p>
    <button className="buy" onClick={signIn} disabled={!ready || state === 'loading'}>{ready ? 'Sign in with Google' : 'Getting ready…'}</button>
    {error && <p className="alert small" role="alert">{error}</p>}</div>;
}

const Farm = ({ title, save, onPick, pick }: { title: string; save: SaveFile; onPick: () => void; pick: string }) => (
  <div className="tile"><b>{title}</b><p className="small">{save.game.profile.farmName}</p><p className="small">Day {save.game.day}, level {save.game.level}, {money(save.game.cash)}</p><small className="muted">{savedLabel(save.savedAt)}</small><button onClick={onPick}>{pick}</button></div>
);

/** Both copies moved on since they last matched, so the player picks. Nothing is replaced until they do. */
export function CloudConflict() {
  const conflict = useCloud(s => s.conflict);
  if (!conflict) return null;
  const local = readSave();
  return (
    <div className="modal-backdrop confirm-backdrop">
      <div className="modal confirm" role="alertdialog" aria-modal="true" aria-label="Choose a farm">
        <h2>Which farm do you want to keep?</h2>
        <p>This device and the cloud have different farms. The one you don&apos;t pick is replaced.</p>
        <div className="cloud-versions">
          {local.kind === 'ok' && <Farm title="On this device" save={local.save} pick="Keep this one" onPick={() => void resolveConflict('device')} />}
          <Farm title="In the cloud" save={conflict.save} pick="Use the cloud farm" onPick={() => void resolveConflict('cloud')} />
        </div>
      </div>
    </div>
  );
}

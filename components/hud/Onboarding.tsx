'use client';
import type { MouseEvent } from 'react';
import { Vector3 } from 'three';
import { NPCS } from '../../game/simulation';
import { TUTORIAL, currentStep } from '../../game/tutorial';
import { useGameStore } from '../../stores/gameStore';
import { finishIntro } from '../../stores/session';
import { plotPosition } from '../world/layout';
import { setCameraMode, walkTo } from '../world/playerState';
import { Face } from './icons';

/** One card between the title and the farm. Everything else is learned by doing it. */
export function Welcome() {
  return (
    <div className="screen intro" role="dialog" aria-modal="true" aria-label="Welcome to your farm">
      <div className="intro-card welcome">
        <div className="speaker"><Face name="baba" size={72} /><div><b>{NPCS.baba.name}</b><small>{NPCS.baba.role}</small></div></div>
        <h2>Your first bed is ready to dig</h2>
        <p>Welcome, my friend. These two hectares were your uncle&apos;s, and now they are yours. Dig his last ginger, sell it, and plant your own. One day your ginger will sail to London.</p>
        <div className="intro-choice">
          <button className="action primary big" onClick={() => finishIntro(true)} autoFocus><strong>Start farming</strong></button>
          <button className="link" onClick={() => finishIntro(false)}>Skip the lessons, I know how to play</button>
        </div>
      </div>
    </div>
  );
}

/** Walks the farmer to what the lesson is about and opens it, so nobody has to hunt for it. */
function LessonButton() {
  const s = useGameStore(), step = currentStep(s.tutorial), target = step?.world?.(s.plots);
  if (!target || s.site || s.place === 'port') return null;
  if (target.kind === 'station') return <button className="btn lesson-go" onClick={e => { e.stopPropagation(); s.openPanel('storage'); }}>Open Storage</button>;
  const go = (e: MouseEvent) => {
    e.stopPropagation(); // the folded card opens when tapped; this button is its own thing
    const bed = s.plots[target.id], [x, , z] = plotPosition(bed.x, bed.z);
    setCameraMode('follow');
    walkTo(new Vector3(x, 0, z), { kind: 'plot', id: target.id });
  };
  return <button className="btn lesson-go" onClick={go}>Take me there</button>;
}

/** One tutorial instruction at a time, shown as the active objective under the top bar. */
export function TutorialCard() {
  const tutorial = useGameStore(s => s.tutorial);
  const skipStep = useGameStore(s => s.skipTutorialStep), skip = useGameStore(s => s.skipTutorial);
  const step = currentStep(tutorial);
  if (!step) return null;
  return (
    <div className="mission tutorial" data-testid="tutorial-card" aria-live="polite">
      <span className="mission-step">Lesson {tutorial.step + 1} of {TUTORIAL.length}</span>
      <b>{step.title}</b>
      <p><span className="hint-mouse">{step.mouse}</span><span className="hint-touch">{step.touch}</span></p>
      <LessonButton />
      <div className="tut-actions">
        <button className="link" onClick={skipStep}>Skip step</button>
        <button className="link" onClick={skip}>End lessons</button>
      </div>
    </div>
  );
}

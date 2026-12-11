'use client';

import Link from 'next/link';
import { FiCheck } from 'react-icons/fi';
import portalStyles from '../../../portal.module.css';
import styles from './DeviceSetupChecklist.module.css';

/**
 * Setup checklist shown at the top of the device page until every step is done.
 * Each step has a state (done / next / todo) and the "next" step carries the one
 * action the user should take now, so nothing important hides behind settings.
 *
 * steps: [{ key, title, doneText, todoText, done, action?: { label, onClick?, href? },
 *           secondaryAction?: { label, onClick } }]
 */
export default function DeviceSetupChecklist({ steps }) {
  const visibleSteps = Array.isArray(steps) ? steps.filter(Boolean) : [];
  if (visibleSteps.length === 0) return null;

  const doneCount = visibleSteps.filter((step) => step.done).length;
  if (doneCount === visibleSteps.length) return null;

  const nextStep = visibleSteps.find((step) => !step.done) || null;

  return (
    <section className={styles.card} aria-labelledby="device-setup-title">
      <div className={styles.head}>
        <h2 id="device-setup-title" className={styles.title}>
          Setup · {doneCount} of {visibleSteps.length} done
        </h2>
        <span className={styles.sub}>This disappears once everything is set.</span>
      </div>

      <ol className={styles.steps}>
        {visibleSteps.map((step) => {
          const state = step.done ? 'done' : step === nextStep ? 'next' : 'todo';
          return (
            <li
              key={step.key}
              className={`${styles.step} ${state === 'next' ? styles.stepNext : ''}`}
              aria-current={state === 'next' ? 'step' : undefined}
            >
              <span className={`${styles.stepState} ${styles[`stepState_${state}`]}`}>
                {state === 'done' ? <><FiCheck size={12} aria-hidden="true" /> Done</> : state === 'next' ? 'Next step' : 'To do'}
              </span>
              <span className={styles.stepTitle}>{step.title}</span>
              <span className={styles.stepText}>{step.done ? step.doneText : step.todoText}</span>
            </li>
          );
        })}
      </ol>

      {nextStep?.action ? (
        <div className={styles.callout}>
          <div className={styles.calloutCopy}>
            <span className={styles.calloutTitle}>{nextStep.calloutTitle || nextStep.title}</span>
            {nextStep.calloutText ? <span className={styles.calloutText}>{nextStep.calloutText}</span> : null}
          </div>
          <div className={styles.calloutActions}>
            {nextStep.action.href ? (
              <Link href={nextStep.action.href} className={portalStyles.primaryButton}>
                {nextStep.action.label}
              </Link>
            ) : (
              <button
                type="button"
                className={portalStyles.primaryButton}
                onClick={nextStep.action.onClick}
                disabled={nextStep.action.disabled}
              >
                {nextStep.action.label}
              </button>
            )}
            {nextStep.secondaryAction ? (
              <button type="button" className={portalStyles.ghostButton} onClick={nextStep.secondaryAction.onClick}>
                {nextStep.secondaryAction.label}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

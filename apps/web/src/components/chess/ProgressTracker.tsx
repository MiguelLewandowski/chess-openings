'use client';

import { useEffect, useRef } from 'react';
import { useGameStore } from '@/store/GameStore';
import { completeExerciseAction } from '@/app/actions/progress.actions';
import { pathTo } from '@/lib/lesson-steps';
import {
    COMPLETION_TIMEOUT_MS,
    browserSessionStorage,
    clearPendingReport,
    isStaleDeploymentError,
    retryStep,
    savePendingReport,
    withTimeout,
} from '@/lib/pending-completion';

// Sends the run's report and moves the store through saving → saved | failed. The report is
// kept in sessionStorage until the server confirms it, so a reload sends it again.
export async function recordPracticeRun(exerciseId: string) {
    // The same id on every send of this run (resend, reload): the server records it once.
    const attemptId = useGameStore.getState().claimAttemptId();
    useGameStore.getState().startSavingCompletion();
    const { mistakes, pieceHints, revealedMoves, bestCombo, missed, helped, seconds, exerciseMoves, currentNodeId } = useGameStore.getState();
    const path = pathTo(exerciseMoves, currentNodeId);
    const report = { mistakes, pieceHints, revealedMoves, bestCombo, missed, helped, path, ...(seconds !== null && { seconds }) };
    const storage = browserSessionStorage();
    savePendingReport(storage, { exerciseId, ...report, attemptId });

    // Kept apart from the timeout: an answer that arrives after it still counts.
    const request = completeExerciseAction(exerciseId, report, attemptId);
    const stillThisRun = () => useGameStore.getState().exerciseId === exerciseId;

    request.then(
        (result) => {
            if (!result || !stillThisRun()) return;
            clearPendingReport(storage, exerciseId);
            useGameStore.getState().setCompletion(result);
        },
        () => undefined,
    );

    try {
        const result = await withTimeout(request, COMPLETION_TIMEOUT_MS);
        // null: no session on the server. Nothing was recorded; the reload sends to the login.
        if (!result && stillThisRun()) useGameStore.getState().failCompletion('error');
    } catch (error) {
        if (stillThisRun() && useGameStore.getState().completionStatus !== 'saved') {
            useGameStore.getState().failCompletion(isStaleDeploymentError(error) ? 'stale' : 'error');
        }
    }
}

// "Try again" on the result screen: one plain resend, or a reload when the page is from an
// older deploy (its Server Action is gone) or the resend failed too.
export function retryRecording() {
    const { exerciseId, completionFailure } = useGameStore.getState();
    if (!exerciseId || !completionFailure) return;
    if (retryStep(completionFailure) === 'reload') {
        window.location.reload();
        return;
    }
    void recordPracticeRun(exerciseId);
}

// Records a finished practice run. It only reports what happened (mistakes and hints): the
// SM-2 quality and the XP are the domain's call, and the answer comes back for the result
// screen. Watching the demonstration records nothing.
export default function ProgressTracker() {
    const status = useGameStore(state => state.status);
    const step = useGameStore(state => state.step);
    const exerciseId = useGameStore(state => state.exerciseId);
    const hasTracked = useRef(false);

    useEffect(() => {
        // Reset tracker when a new exercise starts
        if (status !== 'completed') {
            hasTracked.current = false;
            return;
        }

        if (step !== 'recall' || !exerciseId || hasTracked.current) return;
        // The end of a run already recorded, back on screen after a reload.
        if (useGameStore.getState().completionStatus === 'saved') return;
        hasTracked.current = true;
        void recordPracticeRun(exerciseId);
    }, [status, step, exerciseId]);

    return null;
}

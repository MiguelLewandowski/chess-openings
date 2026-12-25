'use client'

import dynamic from 'next/dynamic'

// The server draws the page as always; only its script is apart, so that a lesson with a line, on
// the same address, does not download the challenges it does not have.
export const ChallengeLesson = dynamic(() => import('./ChallengeLesson').then((file) => file.ChallengeLesson))
